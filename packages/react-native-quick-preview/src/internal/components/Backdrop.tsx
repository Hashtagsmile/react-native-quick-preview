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

  // The backdrop takes every touch outside the preview, so the app behind it
  // can't be used while it's dimmed; dismissOnBackdropPress only decides
  // whether a tap closes. It is React Native's Pressable, not a gesture-handler
  // tap: that one swallowed the next touch after closing on iOS with
  // gesture-handler 3, gave up on a press held over 500 ms, was out of reach of
  // web screen readers and did nothing inside a <Modal> without its own
  // gesture-handler root.
  //
  // The tap target carries a background colour. On Android, gesture-handler
  // stops looking for a gesture at a view without one only if that view has a
  // background; past a bare one it would still run a gesture-handler gesture of
  // the app under the dim.
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="auto">
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: renderBackdrop ? 'transparent' : color }]}
        onPress={interactive ? onPress : undefined}
        // A screen-reader "Close preview" button when the backdrop closes.
        accessible={interactive}
        accessibilityRole={interactive ? 'button' : undefined}
        accessibilityLabel={interactive ? 'Close preview' : undefined}
      />
      {renderBackdrop ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {renderBackdrop()}
        </View>
      ) : null}
    </Animated.View>
  )
}
