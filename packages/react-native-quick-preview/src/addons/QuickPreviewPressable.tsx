import React from 'react'
import { AccessibilityInfo, Platform, Pressable } from 'react-native'
import type { AccessibilityActionEvent, StyleProp, ViewStyle } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { QuickPreview } from '../QuickPreviewAPI'
import { QuickPreviewContext, QuickPreviewDefaultsContext } from '../context'
import { useLabels } from '../internal/labels'
import { menuDrag } from '../internal/menuDrag'
import type { QuickPreviewMenuItem, QuickPreviewOptions } from '../types'
import type { ViewInstance } from '../internal/viewInstance'

// How far the finger must travel after the peek opens before a release counts
// as choosing a row: lifting in place never picks a row that happens to have
// appeared under the finger.
const SLIDE_SLOP = 10

// How far the finger may drift before the long press gives up. Android uses its
// touch slop (8 dp) for its own long presses, and so does gesture-handler's
// pan there: with the long press's default 10 dp, a drift between the two
// opened the peek with press-and-slide already failed.
const longPressMaxDist = () => (Platform.OS === 'android' ? 8 : 10)

export type QuickPreviewPressableProps = {
  children: React.ReactNode
  /** Called for a normal tap (e.g., navigate) */
  onPress?: () => void
  /** Return the preview node to present */
  renderPreview: () => React.ReactNode
  /**
   * Called when the open preview itself is tapped ("peek and pop"). The
   * preview closes first, then this runs. Usually the same as `onPress`:
   * `onPreviewPress={openProduct}`. Without it, tapping the preview does
   * nothing (it stays until dismissed).
   */
  onPreviewPress?: () => void
  /** Options forwarded to QuickPreview.present */
  previewOptions?: Partial<QuickPreviewOptions>
  /**
   * Context-menu actions shown with the preview. Shorthand for
   * `previewOptions.actions`. As in the native menu, the finger that opened the
   * peek can slide onto a row and lift to choose it.
   */
  actions?: QuickPreviewMenuItem[]
  /**
   * Grow the preview out of this item (native peek feel) instead of fading in
   * at the center. Applies to the popover variant. Default true
   */
  animateFromItem?: boolean
  /** Long-press delay (ms). Default 350 */
  delay?: number
  /** Press-down scale. Default 0.98 */
  scale?: number
  /**
   * Called on the JS thread when the long press activates, right before the
   * preview opens. Wire up haptics here, e.g.:
   *   onLongPressStart={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)}
   * The library deliberately does not import expo-haptics itself: an optional
   * require would break Metro bundling for apps that don't have it installed.
   */
  onLongPressStart?: () => void
  /** Disable all interactions */
  disabled?: boolean
  /** Style applied to the animated wrapper (the thing that scales) */
  style?: StyleProp<ViewStyle>
  /**
   * Accessibility. The item is exposed as a button; screen-reader users get an
   * "activate" action (same as a tap) and a "Show preview" action, since a
   * long-press is hard to perform with VoiceOver / TalkBack.
   */
  accessible?: boolean
  accessibilityLabel?: string
  /**
   * Label of the screen-reader action that opens the preview. Default: the
   * provider's `labels.showPreview` ("Show preview").
   */
  accessibilityPreviewLabel?: string
  testID?: string
}

export function QuickPreviewPressable({
  children,
  onPress,
  renderPreview,
  onPreviewPress,
  previewOptions,
  actions,
  animateFromItem = true,
  delay = 350,
  scale = 0.98,
  onLongPressStart,
  disabled = false,
  style,
  accessible,
  accessibilityLabel,
  accessibilityPreviewLabel,
  testID,
}: QuickPreviewPressableProps) {
  const s = useSharedValue(1)
  const ref = React.useRef<ViewInstance>(null)
  const defaults = React.useContext(QuickPreviewDefaultsContext)
  // The provider this item is under: the peek opens in its layer, with its
  // defaults. That is the app's root provider, or the one a native modal
  // wraps its content in. Only without any provider above does it fall back
  // to the static handle (which warns in development).
  const controller = React.useContext(QuickPreviewContext) ?? QuickPreview
  const labels = useLabels()
  const previewLabel = accessibilityPreviewLabel ?? labels.showPreview

  // Hiding the app from the screen reader while the preview is open takes its
  // focus off this item; give it back when the preview has closed.
  const refocus = () => {
    const node = ref.current
    if (!node || Platform.OS === 'web') return
    AccessibilityInfo.isScreenReaderEnabled()
      .then(on => {
        if (on) AccessibilityInfo.sendAccessibilityEvent(node, 'focus')
      })
      .catch(() => {})
  }

  // Runs on the JS thread: renderPreview() creates React elements, which must
  // never happen on the UI thread inside a worklet.
  const buildPreview = () => {
    const content = renderPreview()
    if (!onPreviewPress) return content
    // React Native's Pressable: gesture-handler's drops every press on Android
    // (see ActionMenu).
    return (
      <Pressable
        onPress={() => {
          controller.close()
          onPreviewPress()
        }}
        accessibilityRole="button"
      >
        {content}
      </Pressable>
    )
  }

  const openPreview = () => {
    onLongPressStart?.()
    // A peek always closes on a tap outside it, even when PreviewProvider
    // defaultOptions turn that off for other previews: it may have no other way
    // out on iOS. previewOptions can still change it. The variant is left to
    // defaultOptions.
    // previewOptions replace the provider's defaults key by key, so the close
    // callback that would have run is theirs if they set one.
    const onCloseEnd = previewOptions?.onCloseEnd ?? defaults?.onCloseEnd
    const present = (origin?: QuickPreviewOptions['origin']) =>
      controller.present(buildPreview(), {
        dismissOnBackdropPress: true,
        // The preview is named after the item ("Trail Runner opened").
        ...(accessibilityLabel ? { accessibilityLabel } : null),
        ...(actions ? { actions } : null),
        ...(origin ? { origin } : null),
        ...previewOptions,
        onCloseEnd: () => {
          onCloseEnd?.()
          refocus()
        },
      })
    const node = ref.current
    if (!animateFromItem || !node?.measureInWindow) {
      present()
      return
    }
    // Measure the item so the popover can grow out of it. If the host never
    // answers, open anyway (centered) rather than not at all.
    let presented = false
    const once = (origin?: QuickPreviewOptions['origin']) => {
      if (presented) return
      presented = true
      clearTimeout(fallback)
      present(origin)
    }
    const fallback = setTimeout(() => once(), 100)
    node.measureInWindow((x, y, width, height) => {
      once(width && height ? { x, y, width, height } : undefined)
    })
  }

  // The gestures are built once per configuration, as gesture-handler
  // recommends: rebuilding them on every render of every item in a long list
  // reattaches their handlers each time. Their callbacks reach the latest
  // props through this ref.
  const latest = React.useRef({ openPreview, onPress })
  latest.current = { openPreview, onPress }

  // Press-and-slide state. The long press can't follow the finger:
  // gesture-handler cancels it once the finger moves 10 pt, even after it
  // fired. The slide pan starts only when the long press does (and fails if
  // the finger moves first, so lists still scroll), then reports where the
  // finger is. `startX`/`startY` are where the slide started: the slop is
  // measured from there, since on iOS the pan's translation still counts the
  // drift during the long press.
  const slid = useSharedValue(false)
  const startX = useSharedValue(0)
  const startY = useSharedValue(0)

  const gesture = React.useMemo(() => {
    // Created on the JS thread, so runOnJS can take them (see SheetContainer).
    const open = () => latest.current.openPreview()
    const press = () => latest.current.onPress?.()
    const hover = (x: number, y: number) => menuDrag.hover(x, y)
    const release = (x: number, y: number) => menuDrag.release(x, y)
    const cancelSlide = () => menuDrag.cancel()

    const longPress = Gesture.LongPress()
      .enabled(!disabled)
      .minDuration(delay)
      .maxDistance(longPressMaxDist())
      .onTouchesDown(() => {
        s.value = withTiming(scale, { duration: 90 })
      })
      .onFinalize(() => {
        s.value = withTiming(1, { duration: 120 })
      })
      .onStart(() => {
        runOnJS(open)()
      })

    // A release before the long press fires is a tap, however long it was held.
    // A shorter maxDuration left a gap in which a release did nothing at all.
    const tap = Gesture.Tap()
      .enabled(!disabled)
      .maxDuration(delay)
      .onTouchesDown(() => {
        s.value = withTiming(scale, { duration: 90 })
      })
      .onFinalize(() => {
        s.value = withTiming(1, { duration: 120 })
      })
      .onEnd(() => {
        runOnJS(press)()
      })

    const slide = Gesture.Pan()
      .enabled(!disabled)
      .activateAfterLongPress(delay)
      .onStart(e => {
        slid.value = false
        startX.value = e.absoluteX
        startY.value = e.absoluteY
      })
      .onUpdate(e => {
        const moved = Math.hypot(e.absoluteX - startX.value, e.absoluteY - startY.value)
        if (!slid.value && moved < SLIDE_SLOP) return
        slid.value = true
        runOnJS(hover)(e.absoluteX, e.absoluteY)
      })
      // `success` is false when the system cancelled the touch (an alert, the
      // lock button): that chooses nothing, wherever the finger was.
      .onEnd((e, success) => {
        if (slid.value && success) runOnJS(release)(e.absoluteX, e.absoluteY)
        else runOnJS(cancelSlide)()
      })

    return Gesture.Simultaneous(Gesture.Exclusive(longPress, tap), slide)
  }, [disabled, delay, scale, s, slid, startX, startY])

  // iOS on the New Architecture lists every accessibility action as a custom
  // action read out by its name (RCTViewComponentView), so VoiceOver would say
  // "longpress" and "activate". On iOS the preview action is named after its
  // label, and activation is onAccessibilityTap, which is what VoiceOver's
  // double tap calls. Android keeps its standard 'activate' and 'longpress'
  // (long-click) actions, and announces the label.
  const ios = Platform.OS === 'ios'
  const previewActionName = ios ? previewLabel : 'longpress'
  const accessibilityActions = ios
    ? [{ name: previewActionName, label: previewLabel }]
    : [{ name: 'activate' }, { name: previewActionName, label: previewLabel }]

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    if (disabled) return
    if (e.nativeEvent.actionName === 'activate') onPress?.()
    if (e.nativeEvent.actionName === previewActionName) openPreview()
  }

  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: s.value }],
  }))

  // The web has no accessibility actions. There the context menu (right-click,
  // the menu key, Shift+F10) opens the preview, as a long press does, and a
  // disabled item says so. Enter and Space need nothing here: gesture-handler
  // (2.19 and later) turns them into the tap on the web.
  const webProps =
    Platform.OS === 'web'
      ? {
          'aria-disabled': disabled,
          onContextMenu: (e: { preventDefault?: () => void }) => {
            if (disabled) return
            e?.preventDefault?.()
            openPreview()
          },
        }
      : null

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        ref={ref}
        collapsable={false}
        style={[animated, style]}
        accessible={accessible ?? true}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        onAccessibilityTap={ios && !disabled ? onPress : undefined}
        testID={testID}
        {...(webProps as object)}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  )
}
