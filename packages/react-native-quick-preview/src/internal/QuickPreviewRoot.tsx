import React from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'
import type { QuickPreviewOptions } from '../types'
import { Backdrop } from './components/Backdrop'
import { SheetContainer } from './components/SheetContainer'
import { PopoverContainer } from './components/PopoverContainer'
import { usePalette } from './theme'
import { menuDrag, NO_MENU } from './menuDrag'

// The exit animation normally reports completion itself; this only guarantees
// the preview unmounts if that callback never arrives (unusual hosts, tests).
const EXIT_FALLBACK_MS = 400

// Close reports of roots that unmounted without an exit animation, deferred a
// tick (see the mount effect). A root that opens runs the others first, so a
// replaced preview still reports its close before the new one reports its open.
type PendingReport = { timer: ReturnType<typeof setTimeout>; run: () => void }
const pendingCloseReports = new Set<PendingReport>()

export function QuickPreviewRoot({
  options,
  onRequestClose,
  closing = false,
  onClosed,
  children,
}: {
  options?: QuickPreviewOptions
  onRequestClose: () => void
  /** True once close() was called: play the exit animation, then call onClosed. */
  closing?: boolean
  /** Called once the exit animation has finished. */
  onClosed?: () => void
  children: React.ReactNode
}) {
  // Read insets from context directly so a missing <SafeAreaProvider> degrades
  // to zero insets instead of throwing. useSafeAreaInsets() would crash the host
  // app when no provider is mounted; the peek only needs insets to clear the
  // notch / home indicator, so zero is a safe fallback (provider still recommended).
  const insets = React.useContext(SafeAreaInsetsContext)
  const top = insets?.top ?? 0
  const bottom = insets?.bottom ?? 0
  const variant = options?.variant ?? 'popover'
  const dismissOnBackdropPress = options?.dismissOnBackdropPress ?? true
  const palette = usePalette(options?.colorScheme)

  const opacity = useSharedValue(0)

  const cbs = React.useRef({
    onOpenStart: options?.onOpenStart,
    onOpenEnd: options?.onOpenEnd,
    onCloseStart: options?.onCloseStart,
    onCloseEnd: options?.onCloseEnd,
  })
  React.useEffect(() => {
    cbs.current = {
      onOpenStart: options?.onOpenStart,
      onOpenEnd: options?.onOpenEnd,
      onCloseStart: options?.onCloseStart,
      onCloseEnd: options?.onCloseEnd,
    }
  }, [options?.onOpenStart, options?.onOpenEnd, options?.onCloseStart, options?.onCloseEnd])

  const closeStartedRef = React.useRef(false)
  const closedRef = React.useRef(false)
  const openStartedRef = React.useRef(false)
  const openEndPendingRef = React.useRef(false)
  const openEndedRef = React.useRef(false)
  const onClosedRef = React.useRef(onClosed)
  onClosedRef.current = onClosed

  // Called by the container when its entrance has finished, which is when the
  // preview is visibly open. Not after a close has begun, and only once. An
  // entrance can report before this root's own mount effect has run (child
  // effects run first, and animation mocks finish synchronously): it waits for
  // onOpenStart then.
  const fireOpenEnd = React.useCallback(() => {
    if (openEndedRef.current || closeStartedRef.current) return
    if (!openStartedRef.current) {
      openEndPendingRef.current = true
      return
    }
    openEndedRef.current = true
    cbs.current.onOpenEnd?.()
  }, [])

  const finishClose = React.useCallback(() => {
    if (closedRef.current) return
    closedRef.current = true
    cbs.current.onCloseEnd?.()
    onClosedRef.current?.()
  }, [])

  // StrictMode (development only) unmounts and remounts every effect once. The
  // unmount report is deferred a tick so that remount can cancel it, instead of
  // reporting a close and a second open that never happened.
  const unmountReportRef = React.useRef<PendingReport | null>(null)

  React.useEffect(() => {
    const own = unmountReportRef.current
    if (own) {
      // StrictMode's remount: the unmount never happened.
      clearTimeout(own.timer)
      pendingCloseReports.delete(own)
      unmountReportRef.current = null
    } else {
      // A preview this one replaced reports its close first.
      for (const other of [...pendingCloseReports]) {
        clearTimeout(other.timer)
        other.run()
      }
      // A root shown again after a reported close (React's <Activity>) is a
      // new open with its own close to report.
      closeStartedRef.current = false
      closedRef.current = false
      openEndedRef.current = false
      cbs.current.onOpenStart?.()
      openStartedRef.current = true
      if (openEndPendingRef.current) fireOpenEnd()
    }
    opacity.value = withTiming(1, { duration: 180 })
    return () => {
      // Unmounted without an exit animation (provider unmounted, headless
      // component hidden): still report the close.
      const report: PendingReport = {
        timer: setTimeout(() => report.run(), 0),
        run: () => {
          pendingCloseReports.delete(report)
          unmountReportRef.current = null
          // Reported once: an animation callback that still arrives from the
          // unmounted containers finds the root closed.
          const started = closeStartedRef.current
          const closed = closedRef.current
          closeStartedRef.current = true
          closedRef.current = true
          if (!started) cbs.current.onCloseStart?.()
          if (!closed) cbs.current.onCloseEnd?.()
        },
      }
      pendingCloseReports.add(report)
      unmountReportRef.current = report
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only: one open and one close report per mount
  }, [])

  // A layout effect, so onCloseStart comes before the containers' exit
  // animations start (their effects run after this one): an exit that reports
  // completion at once still reports it after the start.
  React.useLayoutEffect(() => {
    if (!closing || closeStartedRef.current) return
    closeStartedRef.current = true
    cbs.current.onCloseStart?.()
    const t = setTimeout(finishClose, EXIT_FALLBACK_MS)
    return () => clearTimeout(t)
  }, [closing, finishClose])

  // A preview without a menu still takes the press-and-slide slot while it is
  // open, so a slide from its peek can't reach a menu under it.
  const hasMenu = !!options?.actions && options.actions.length > 0
  React.useEffect(() => (hasMenu ? undefined : menuDrag.set(NO_MENU)), [hasMenu])

  const containerStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))

  return (
    <View
      style={StyleSheet.absoluteFill}
      // While closing, let touches reach the app straight away.
      pointerEvents={closing ? 'none' : 'box-none'}
      accessibilityViewIsModal={!closing}
      // VoiceOver's escape gesture (two-finger Z) closes it, as Android's back
      // button does, even when the backdrop doesn't: a modal needs a way out.
      onAccessibilityEscape={closing ? undefined : onRequestClose}
    >
      <Animated.View style={[StyleSheet.absoluteFill, containerStyle]} pointerEvents="box-none">
        <Backdrop
          onPress={dismissOnBackdropPress ? onRequestClose : undefined}
          dismissOnBackdropPress={dismissOnBackdropPress}
          color={options?.backdropColor ?? palette.backdrop}
          renderBackdrop={options?.renderBackdrop}
          closing={closing}
        />
        {variant === 'sheet' ? (
          <SheetContainer
            palette={palette}
            insets={{ top, bottom }}
            options={options}
            onRequestClose={onRequestClose}
            closing={closing}
            onEntered={fireOpenEnd}
            onExited={finishClose}
          >
            {children}
          </SheetContainer>
        ) : (
          <PopoverContainer
            palette={palette}
            insets={{ top, bottom }}
            options={options}
            onRequestClose={onRequestClose}
            closing={closing}
            onEntered={fireOpenEnd}
            onExited={finishClose}
          >
            {children}
          </PopoverContainer>
        )}
      </Animated.View>
    </View>
  )
}
