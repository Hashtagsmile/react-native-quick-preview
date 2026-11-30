import React from 'react'
import { StyleSheet, View } from 'react-native'
import type { AccessibilityActionEvent } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'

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
  // can't be used while it's dimmed (the root is also modal for screen
  // readers); dismissOnBackdropPress only decides whether a tap closes. The
  // tap is a gesture-handler gesture, always enabled: on Android,
  // gesture-handler looks past a view that has no gesture of its own and would
  // still run the app's gestures under the dim.
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((_e, success) => {
      if (success && interactive) onPress?.()
    })

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'activate') onPress?.()
  }

  return (
    <GestureDetector gesture={tap}>
      <Animated.View
        style={[StyleSheet.absoluteFill, style]}
        pointerEvents="auto"
        // A screen-reader "Close preview" button when the backdrop closes.
        accessible={interactive}
        accessibilityRole={interactive ? 'button' : undefined}
        accessibilityLabel={interactive ? 'Close preview' : undefined}
        accessibilityActions={interactive ? [{ name: 'activate' }] : undefined}
        onAccessibilityAction={interactive ? onAccessibilityAction : undefined}
        onAccessibilityTap={interactive ? onPress : undefined}
      >
        {renderBackdrop ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {renderBackdrop()}
          </View>
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} pointerEvents="none" />
        )}
      </Animated.View>
    </GestureDetector>
  )
}
