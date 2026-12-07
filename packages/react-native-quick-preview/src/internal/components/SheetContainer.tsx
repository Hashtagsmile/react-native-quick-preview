import React from 'react'
import { View, StyleSheet, useWindowDimensions } from 'react-native'
import type { LayoutChangeEvent } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, runOnJS } from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import type { QuickPreviewOptions } from '../../types'
import { resolveSizeStyle } from '../resolveSize'
import type { Palette } from '../theme'
import { useLabels } from '../labels'
import { ActionMenu } from './ActionMenu'

// Space kept free between the status bar and the top of a full-height sheet,
// so it still reads as a sheet and its grabber stays clear of the notch.
const TOP_GAP = 12

// If the sheet's height never arrives (unusual hosts, tests), slide it in from
// the bottom of the window after this long rather than leave it hidden.
const MEASURE_FALLBACK_MS = 120

// How far below the screen's edge a hidden sheet sits, so its shadow
// (elevation, or a boxShadow in containerStyle) is out of sight too.
const OFFSCREEN_MARGIN = 32

// The swipe starts only once the finger has moved this far down, and gives way
// once it has moved this far sideways: an upward drag or a horizontal list
// inside the sheet keeps its touch.
const PAN_ACTIVE_OFFSET_Y = 10
const PAN_FAIL_OFFSET_X = 10

export function SheetContainer({
  children,
  options,
  palette,
  insets,
  onRequestClose,
  closing = false,
  onEntered,
  onExited,
}: {
  children: React.ReactNode
  options?: QuickPreviewOptions
  palette: Palette
  insets: { top: number; bottom: number }
  onRequestClose: () => void
  closing?: boolean
  /** Called once the slide-in has finished. */
  onEntered?: () => void
  onExited?: () => void
}) {
  const labels = useLabels()
  const { height: windowHeight } = useWindowDimensions()
  // Hidden until the sheet knows its own height. Moved down by the window's
  // height, a sheet no taller than the window is below it, whatever its size.
  const translateY = useSharedValue(windowHeight)
  const dismissOnPanDown = options?.dismissOnPanDown ?? true

  const startedRef = React.useRef(false)
  const heightRef = React.useRef<number | null>(null)
  const fallbackRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const onEnteredRef = React.useRef(onEntered)
  onEnteredRef.current = onEntered
  const onRequestCloseRef = React.useRef(onRequestClose)
  onRequestCloseRef.current = onRequestClose

  // Created here, on the JS thread. runOnJS only takes a function from the JS
  // thread: one declared inside a worklet (a gesture callback) lives on the UI
  // thread, and handing it to runOnJS crashes the app natively.
  const entered = React.useCallback(() => onEnteredRef.current?.(), [])
  const requestClose = React.useCallback(() => onRequestCloseRef.current(), [])

  // Smooth slide up, no spring bounce. It starts just below the screen, so the
  // whole 300 ms is spent where the sheet can be seen.
  const slideIn = React.useCallback(
    (from: number) => {
      if (startedRef.current) return
      startedRef.current = true
      clearTimeout(fallbackRef.current)
      translateY.value = from
      translateY.value = withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) }, finished => {
        if (finished) runOnJS(entered)()
      })
    },
    [translateY, entered]
  )

  React.useEffect(() => {
    fallbackRef.current = setTimeout(() => {
      const height = heightRef.current
      slideIn(height ? height + OFFSCREEN_MARGIN : windowHeight)
    }, MEASURE_FALLBACK_MS)
    return () => {
      clearTimeout(fallbackRef.current)
      // StrictMode (development only) remounts once and cancels the running
      // animation on the way: let the remount start the entrance again.
      startedRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only: the entrance runs once per presentation
  }, [])

  const onLayout = React.useCallback(
    (e: LayoutChangeEvent) => {
      const { height } = e.nativeEvent.layout
      heightRef.current = height
      if (height > 0) slideIn(height + OFFSCREEN_MARGIN)
    },
    [slideIn]
  )

  // Exit: slide down from wherever the sheet is (including mid-swipe) until it
  // is just out of sight, so the exit reports done when it stops being seen.
  React.useEffect(() => {
    if (!closing) return
    // A close that arrives before the entrance started must stay closed: the
    // pending entrance would otherwise overwrite the exit.
    const wasStarted = startedRef.current
    startedRef.current = true
    clearTimeout(fallbackRef.current)
    const height = heightRef.current
    // Never upwards: a sheet that never came in is already at windowHeight.
    const to = wasStarted && height ? height + OFFSCREEN_MARGIN : windowHeight
    const done = () => onExited?.()
    translateY.value = withTiming(to, { duration: 220, easing: Easing.in(Easing.cubic) }, finished => {
      if (finished) runOnJS(done)()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when closing turns true
  }, [closing])

  // Built once per configuration, as gesture-handler recommends. With
  // dismissOnPanDown off there is no swipe at all: a disabled pan never reaches
  // onEnd, where a fast flick would otherwise still close the sheet.
  const pan = React.useMemo(
    () =>
      Gesture.Pan()
        .enabled(dismissOnPanDown)
        .activeOffsetY(PAN_ACTIVE_OFFSET_Y)
        .failOffsetX([-PAN_FAIL_OFFSET_X, PAN_FAIL_OFFSET_X])
        .onUpdate(e => {
          translateY.value = Math.max(0, e.translationY)
        })
        .onEnd(e => {
          const shouldClose = e.velocityY > 1000 || translateY.value > 140
          if (shouldClose) {
            // The exit animation continues the slide from the finger's position.
            runOnJS(requestClose)()
          } else {
            // A drag during the slide-in cancels it; settling back is then the
            // end of the entrance (the root ignores a second report).
            translateY.value = withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }, finished => {
              if (finished) runOnJS(entered)()
            })
          }
        }),
    [dismissOnPanDown, translateY, requestClose, entered]
  )

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }))

  // Never taller than the screen below the status bar, whatever the content or
  // `size` asks for. Without a cap, tall content pushed the top of the sheet
  // off screen and a ScrollView inside had no bounded height to scroll in.
  const sizeStyle = resolveSizeStyle(options?.size)
  const maxHeight = Math.min(sizeStyle.maxHeight ?? Infinity, windowHeight - insets.top - TOP_GAP)

  // The host spans the bottom edge and centres the sheet in it: the sheet
  // fills the width, up to a `size.maxWidth`. The host lets touches through,
  // so a tap beside a narrowed sheet reaches the backdrop.
  return (
    <View style={styles.host} pointerEvents="box-none">
      <GestureDetector gesture={pan}>
        <Animated.View
          onLayout={onLayout}
          style={[
            styles.sheet,
            { backgroundColor: palette.container, paddingBottom: Math.max(insets.bottom, 12) },
            sizeStyle,
            { maxHeight },
            options?.containerStyle,
            style,
          ]}
          accessibilityRole={options?.accessibilityRole}
          accessibilityLabel={options?.accessibilityLabel ?? labels.preview}
        >
          <View style={[styles.grabber, { backgroundColor: palette.grabber }]} />
          {/* The content gives way when the sheet hits its cap, so the menu below
              always stays on screen instead of being clipped off the bottom. */}
          <View style={styles.content}>{children}</View>
          {options?.actions && options.actions.length > 0 ? (
            <ActionMenu
              actions={options.actions}
              palette={palette}
              onRequestClose={onRequestClose}
              variant="sheet"
            />
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  sheet: {
    // Grows to the host's width, stops at a maxWidth, and the space left over
    // goes to both sides (justifyContent above).
    flexGrow: 1,
    flexShrink: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 8,
    overflow: 'hidden',
    elevation: 3,
  },
  content: { flexGrow: 1, flexShrink: 1, overflow: 'hidden' },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 8,
  },
})
