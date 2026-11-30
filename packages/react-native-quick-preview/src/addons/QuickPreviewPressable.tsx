import React from 'react'
import { Platform } from 'react-native'
import type { AccessibilityActionEvent, StyleProp, View, ViewStyle } from 'react-native'
import { Gesture, GestureDetector, Pressable } from 'react-native-gesture-handler'
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { QuickPreview } from '../QuickPreviewAPI'
import { menuDrag } from '../internal/menuDrag'
import type { QuickPreviewMenuItem, QuickPreviewOptions } from '../types'

// How far the finger must travel after the peek opens before a release counts
// as choosing a row: lifting in place never picks a row that happens to have
// appeared under the finger.
const SLIDE_SLOP = 10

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
  /** Label of the screen-reader action that opens the preview. Default "Show preview" */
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
  accessibilityPreviewLabel = 'Show preview',
  testID,
}: QuickPreviewPressableProps) {
  const s = useSharedValue(1)
  const ref = React.useRef<View>(null)

  // Runs on the JS thread: renderPreview() creates React elements, which must
  // never happen on the UI thread inside a worklet.
  const buildPreview = () => {
    const content = renderPreview()
    if (!onPreviewPress) return content
    // gesture-handler's Pressable: RN's own touchables don't reliably receive
    // taps inside the preview overlay.
    return (
      <Pressable
        onPress={() => {
          QuickPreview.close()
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
    const present = (origin?: QuickPreviewOptions['origin']) =>
      QuickPreview.present(buildPreview(), {
        dismissOnBackdropPress: true,
        ...(actions ? { actions } : null),
        ...(origin ? { origin } : null),
        ...previewOptions,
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

  const longPress = Gesture.LongPress()
    .enabled(!disabled)
    .minDuration(delay)
    .onTouchesDown(() => {
      s.value = withTiming(scale, { duration: 90 })
    })
    .onFinalize(() => {
      s.value = withTiming(1, { duration: 120 })
    })
    .onStart(() => {
      runOnJS(openPreview)()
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
      if (onPress) runOnJS(onPress)()
    })

  // Press-and-slide. The long press can't follow the finger: gesture-handler
  // cancels it once the finger moves 10 pt, even after it fired. This pan
  // starts only when the long press does (and fails if the finger moves
  // first, so lists still scroll), then reports where the finger is.
  const slid = useSharedValue(false)
  const hover = (x: number, y: number) => menuDrag.hover(x, y)
  const release = (x: number, y: number) => menuDrag.release(x, y)
  const cancelSlide = () => menuDrag.cancel()
  const slide = Gesture.Pan()
    .enabled(!disabled)
    .activateAfterLongPress(delay)
    .onStart(() => {
      slid.value = false
    })
    .onUpdate(e => {
      if (!slid.value && Math.hypot(e.translationX, e.translationY) < SLIDE_SLOP) return
      slid.value = true
      runOnJS(hover)(e.absoluteX, e.absoluteY)
    })
    .onEnd(e => {
      if (slid.value) runOnJS(release)(e.absoluteX, e.absoluteY)
      else runOnJS(cancelSlide)()
    })

  const gesture = Gesture.Simultaneous(Gesture.Exclusive(longPress, tap), slide)

  // iOS on the New Architecture names a custom accessibility action after its
  // `name` and ignores `label` (RCTViewComponentView), so VoiceOver would say
  // "longpress". On iOS the name is the label itself. Android keeps
  // 'longpress', its standard long-click action, and announces the label.
  const previewActionName = Platform.OS === 'ios' ? accessibilityPreviewLabel : 'longpress'

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    if (disabled) return
    if (e.nativeEvent.actionName === 'activate') onPress?.()
    if (e.nativeEvent.actionName === previewActionName) openPreview()
  }

  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: s.value }],
  }))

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
        accessibilityActions={[
          { name: 'activate' },
          { name: previewActionName, label: accessibilityPreviewLabel },
        ]}
        onAccessibilityAction={onAccessibilityAction}
        testID={testID}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  )
}
