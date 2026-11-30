import React from 'react'
import { View, StyleSheet, useWindowDimensions } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, runOnJS } from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import type { QuickPreviewOptions } from '../../types'
import { resolveSizeStyle } from '../resolveSize'
import type { Palette } from '../theme'
import { ActionMenu } from './ActionMenu'

// Space kept free between the status bar and the top of a full-height sheet,
// so it still reads as a sheet and its grabber stays clear of the notch.
const TOP_GAP = 12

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
  const { height: windowHeight } = useWindowDimensions()
  const translateY = useSharedValue(1000)
  const dismissOnPanDown = options?.dismissOnPanDown ?? true

  // Created here, on the JS thread. runOnJS only takes a function from the JS
  // thread: one declared inside a worklet (a gesture callback) lives on the UI
  // thread, and handing it to runOnJS crashes the app natively.
  const entered = () => onEntered?.()

  React.useEffect(() => {
    // Smooth slide up, no spring bounce.
    translateY.value = withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished) runOnJS(entered)()
    })
  }, [translateY])

  // Exit: slide down from wherever the sheet is (including mid-swipe).
  React.useEffect(() => {
    if (!closing) return
    const done = () => onExited?.()
    translateY.value = withTiming(windowHeight, { duration: 220, easing: Easing.in(Easing.cubic) }, (finished) => {
      if (finished) runOnJS(done)()
    })
  }, [closing])

  // With dismissOnPanDown off there is no swipe at all: a disabled pan never
  // reaches onEnd, where a fast flick would otherwise still close the sheet.
  const pan = Gesture.Pan()
    .enabled(dismissOnPanDown)
    .onUpdate((e) => {
      translateY.value = Math.max(0, e.translationY)
    })
    .onEnd((e) => {
      const shouldClose = e.velocityY > 1000 || translateY.value > 140
      if (shouldClose) {
        // The exit animation continues the slide from the finger's position.
        runOnJS(onRequestClose)()
      } else {
        // A drag during the slide-in cancels it; settling back is then the end
        // of the entrance (the root ignores a second report).
        translateY.value = withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }, (finished) => {
          if (finished) runOnJS(entered)()
        })
      }
    })

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }))

  // Never taller than the screen below the status bar, whatever the content or
  // `size` asks for. Without a cap, tall content pushed the top of the sheet
  // off screen and a ScrollView inside had no bounded height to scroll in.
  const sizeStyle = resolveSizeStyle(options?.size)
  const maxHeight = Math.min(sizeStyle.maxHeight ?? Infinity, windowHeight - insets.top - TOP_GAP)

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          styles.sheet,
          { backgroundColor: palette.container, paddingBottom: Math.max(insets.bottom, 12) },
          sizeStyle,
          { maxHeight },
          options?.containerStyle,
          style,
        ]}
        accessibilityRole={options?.accessibilityRole}
        accessibilityLabel={options?.accessibilityLabel ?? 'Quick preview'}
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
  )
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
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
