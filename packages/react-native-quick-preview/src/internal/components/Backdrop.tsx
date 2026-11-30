import React from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'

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

  // The backdrop always takes the touches outside the preview, so the app
  // behind it can't be used while it's dimmed (the root is also modal for
  // screen readers). dismissOnBackdropPress only decides whether a tap closes.
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="auto">
      {renderBackdrop ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {renderBackdrop()}
        </View>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} pointerEvents="none" />
      )}
      {interactive ? (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel="Close preview"
        />
      ) : null}
    </Animated.View>
  )
}
