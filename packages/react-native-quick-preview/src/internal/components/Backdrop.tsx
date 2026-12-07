import React from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useLabels } from '../labels'

// The tap target's background: alpha 1/255, invisible under the dim. On
// Android, gesture-handler stops looking for a gesture at a view without one
// only if that view has a background, and a fully transparent colour gives it
// none. Without one, a tap on the dim (or on a custom backdrop, or with a
// transparent backdropColor) also ran the gesture-handler gesture of the app
// underneath.
const TOUCH_TARGET = 'rgba(0,0,0,0.004)'

export function Backdrop({
  onPress,
  dismissOnBackdropPress = true,
  color,
  renderBackdrop,
  closing = false,
}: {
  onPress?: () => void
  dismissOnBackdropPress?: boolean
  color: string
  renderBackdrop?: () => React.ReactNode
  closing?: boolean
}) {
  const labels = useLabels()
  const opacity = useSharedValue(0)
  React.useEffect(() => {
    opacity.value = withTiming(1, { duration: 160 })
    return () => { opacity.value = 0 }
  }, [opacity])

  React.useEffect(() => {
    if (closing) opacity.value = withTiming(0, { duration: 180 })
  }, [closing, opacity])

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }))
  const interactive = dismissOnBackdropPress && !!onPress

  // The backdrop takes every touch outside the preview, so the app behind it
  // can't be used while it's dimmed; dismissOnBackdropPress only decides
  // whether a tap closes. It is React Native's Pressable, not a gesture-handler
  // tap: that one swallowed the next touch after closing on iOS with
  // gesture-handler 3, gave up on a press held over 500 ms, was out of reach of
  // web screen readers and did nothing inside a <Modal> without its own
  // gesture-handler root. The dim and a custom backdrop are drawn over it and
  // take no touches.
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="auto">
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: TOUCH_TARGET }]}
        onPress={interactive ? onPress : undefined}
        // A screen-reader "Close preview" button when the backdrop closes.
        accessible={interactive}
        accessibilityRole={interactive ? 'button' : undefined}
        accessibilityLabel={interactive ? labels.closePreview : undefined}
      />
      {renderBackdrop ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {renderBackdrop()}
        </View>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} pointerEvents="none" />
      )}
    </Animated.View>
  )
}
