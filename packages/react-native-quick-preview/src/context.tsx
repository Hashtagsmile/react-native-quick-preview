import React from 'react'
import { BackHandler, AccessibilityInfo, Platform, StyleSheet, View } from 'react-native'
import type { QuickPreviewOptions, QuickPreviewController, QuickPreviewLabels } from './types'
import type { ViewInstance } from './internal/viewInstance'
import { QuickPreviewRoot } from './internal/QuickPreviewRoot'
import { OverlayContext, useOverlayLayer } from './internal/Overlay'
import { QuickPreview as QuickPreviewStatic } from './QuickPreviewAPI'
import { QuickPreviewLabelsContext, mergeLabels } from './internal/labels'

export const QuickPreviewContext = React.createContext<QuickPreviewController | null>(null)

/** How many providers enclose this point (the innermost is the deepest). */
const ProviderDepthContext = React.createContext(0)

/** The provider's `defaultOptions`, for previews that don't go through present(). */
export const QuickPreviewDefaultsContext = React.createContext<Partial<QuickPreviewOptions> | undefined>(
  undefined
)

/**
 * Hosts the preview layer and registers the controller. Mount this once, near the
 * root of your app, inside a `<GestureHandlerRootView>`. After it's mounted you can
 * present previews via {@link useQuickPreview} or the static `QuickPreview` handle.
 *
 * @example
 * ```tsx
 * <GestureHandlerRootView style={{ flex: 1 }}>
 *   <PreviewProvider>
 *     <YourApp />
 *   </PreviewProvider>
 * </GestureHandlerRootView>
 * ```
 *
 * Pass `defaultOptions` to set app-wide defaults (e.g. `colorScheme: 'system'`);
 * options passed to `present()`, `QuickPreviewPressable` or `QuickPreviewComponent`
 * override them. Pass `labels` to translate what screen readers hear.
 */
export function PreviewProvider({
  children,
  defaultOptions,
  labels,
}: {
  children: React.ReactNode
  /** App-wide defaults merged under every preview's options. */
  defaultOptions?: Partial<QuickPreviewOptions>
  /**
   * Screen-reader text of the library's own parts (announcements, the
   * backdrop's close button, the "Show preview" action). Unset ones come from
   * an enclosing provider, else the English defaults. See {@link QuickPreviewLabels}.
   */
  labels?: Partial<QuickPreviewLabels>
}) {
  const [content, setContent] = React.useState<React.ReactNode | null>(null)
  const [options, setOptions] = React.useState<QuickPreviewOptions | undefined>(undefined)
  const [closing, setClosing] = React.useState(false)
  // Each presentation gets an id: a new present() mounts a fresh root even if
  // the previous one is still animating out, and a stale exit can't clear it.
  const [presentationId, setPresentationId] = React.useState(0)
  const presentationRef = React.useRef(0)
  const openRef = React.useRef(false)
  const depth = React.useContext(ProviderDepthContext) + 1
  const appRef = React.useRef<ViewInstance>(null)
  const defaultsRef = React.useRef(defaultOptions)
  defaultsRef.current = defaultOptions
  const { api: overlayApi, layer: overlayLayer } = useOverlayLayer()
  const parentLabels = React.useContext(QuickPreviewLabelsContext)
  const mergedLabels = React.useMemo(() => mergeLabels(parentLabels, labels), [parentLabels, labels])
  // Read by close() and present() when they announce, so a change of labels
  // doesn't change the controller (and re-register the static handle).
  const labelsRef = React.useRef(mergedLabels)
  labelsRef.current = mergedLabels

  const announce = React.useCallback((msg: string) => {
    // eslint-disable-next-line no-empty
    try { AccessibilityInfo.announceForAccessibility?.(msg) } catch {}
  }, [])

  // close() starts the exit animation; isOpen() is false from this moment.
  const close = React.useCallback(() => {
    if (!openRef.current) return
    openRef.current = false
    setClosing(true)
    announce(labelsRef.current.closed)
  }, [announce])

  // Called by the root once the exit animation has finished.
  const finishClose = React.useCallback((id: number) => {
    if (id !== presentationRef.current || openRef.current) return
    setContent(null)
    setOptions(undefined)
    setClosing(false)
  }, [])

  const present = React.useCallback(
    (node: React.ReactNode, opts?: Partial<QuickPreviewOptions>) => {
      // Nothing to show: close whatever is open, rather than report an open
      // preview that never renders (and would swallow the next back press).
      if (!node) {
        close()
        return
      }
      // Replace, don't merge: options from a previous presentation must not
      // leak into the next one. Merging is what update() is for.
      setOptions(opts)
      openRef.current = true
      presentationRef.current += 1
      setPresentationId(presentationRef.current)
      setClosing(false)
      setContent(() => node)
      const { opened, preview } = labelsRef.current
      const label = opts?.accessibilityLabel ?? defaultsRef.current?.accessibilityLabel
      announce(opened(label ?? preview))
    },
    [announce, close]
  )

  const update = React.useCallback((opts: Partial<QuickPreviewOptions>) => {
    setOptions(prev => ({ ...prev, ...opts }))
  }, [])

  const open = content != null && !closing

  // Android back closes the preview. The listener is added when a preview
  // opens, not when the provider mounts: BackHandler runs the newest listener
  // first, so one added earlier loses to any navigator that subscribed after
  // it, and the back press would pop the screen under an open preview. Android
  // only: react-native-web logs an error for every BackHandler call.
  React.useEffect(() => {
    if (!open || Platform.OS !== 'android') return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close()
      return true
    })
    return () => sub.remove()
  }, [open, presentationId, close])

  const value = React.useMemo<QuickPreviewController>(
    () => ({ present, close, update, isOpen: () => openRef.current }),
    [present, close, update]
  )

  // Register the static API (layout effect = available ASAP). The innermost
  // provider takes the static calls, e.g. one inside a native modal screen.
  React.useLayoutEffect(() => QuickPreviewStatic._register(value, depth), [value, depth])

  const resolvedOptions = defaultOptions ? { ...defaultOptions, ...options } : options
  // While any preview is up (present() or a headless one in the overlay), the
  // app behind it is out of the screen reader's reach. iOS gets this from the
  // preview's accessibilityViewIsModal; Android has to be told on the app.
  const appHidden = open || overlayLayer.length > 0

  // The web has none of the above. There the app behind becomes inert (out of
  // the tab order and the accessibility tree) and focus goes back where it was
  // once nothing covers the app. The focus is read before the app goes inert,
  // which takes it away.
  React.useEffect(() => {
    if (!appHidden || Platform.OS !== 'web' || typeof document === 'undefined') return
    const app = appRef.current as unknown as { inert?: boolean } | null
    const focused = document.activeElement as { focus?: () => void } | null
    if (app) app.inert = true
    return () => {
      if (app) app.inert = false
      focused?.focus?.()
    }
  }, [appHidden])

  // Escape closes a present() preview on the web, as back does on Android.
  React.useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return
    const onKey = (e: { key: string }) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, close])

  return (
    <QuickPreviewContext.Provider value={value}>
      <ProviderDepthContext.Provider value={depth}>
      <QuickPreviewDefaultsContext.Provider value={defaultOptions}>
      <QuickPreviewLabelsContext.Provider value={mergedLabels}>
        <OverlayContext.Provider value={overlayApi}>
          <View style={styles.host} collapsable={false} pointerEvents="box-none">
            {/* collapsable={false}: a view that Android may flatten away gets
                created and dropped as this prop changes, which would re-parent
                the whole app (and lose e.g. a list's scroll position). */}
            <View
              ref={appRef}
              style={styles.host}
              collapsable={false}
              pointerEvents="box-none"
              importantForAccessibility={appHidden ? 'no-hide-descendants' : 'auto'}
            >
              {children}
            </View>
            {overlayLayer}
            {content ? (
              <QuickPreviewRoot
                key={presentationId}
                options={resolvedOptions}
                onRequestClose={close}
                closing={closing}
                onClosed={() => finishClose(presentationId)}
              >
                {content}
              </QuickPreviewRoot>
            ) : null}
          </View>
        </OverlayContext.Provider>
      </QuickPreviewLabelsContext.Provider>
      </QuickPreviewDefaultsContext.Provider>
      </ProviderDepthContext.Provider>
    </QuickPreviewContext.Provider>
  )
}

const styles = StyleSheet.create({
  host: { flex: 1 },
})
