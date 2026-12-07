// Lifecycle callbacks with animations that report completion, the way
// Reanimated's own jest mock does (synchronously). The other suites use a mock
// that never calls back, which hid ordering bugs.
import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'

let mockFinish = true
// Animation callbacks held back (mockFinish false), to deliver late.
const mockPending: Array<(finished: boolean) => void> = []
jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- jest.mock factories are hoisted above imports, so require is required here
  const { View, ScrollView, Text: RNText } = require('react-native')
  const timing = (v: unknown, _cfg?: unknown, cb?: (finished: boolean) => void) => {
    if (mockFinish) cb?.(true)
    else if (cb) mockPending.push(cb)
    return v
  }
  return {
    __esModule: true,
    default: { View, ScrollView, Text: RNText, createAnimatedComponent: (c: unknown) => c },
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useSharedValue: (v: unknown) => ({ value: v }),
    withTiming: timing,
    withSpring: timing,
    withDelay: (_ms: number, v: unknown) => v,
    Easing: new Proxy({}, { get: () => (x: unknown) => x }),
    runOnJS:
      (fn: (...args: unknown[]) => unknown) =>
      (...args: unknown[]) =>
        fn(...args),
  }
})

type G = { config: Record<string, unknown>; handlers: Record<string, (...a: unknown[]) => void>; gestures?: G[] }
const mockGestures: G[] = []
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children, gesture }: { children: React.ReactNode; gesture: G }) => {
    mockGestures.push(gesture)
    return children
  },
}))

import { PreviewProvider } from '../context'
import { QuickPreview } from '../QuickPreviewAPI'
import { QuickPreviewRoot } from '../internal/QuickPreviewRoot'

beforeEach(() => {
  mockFinish = true
  mockPending.length = 0
  mockGestures.length = 0
})
afterEach(() => act(() => QuickPreview.close()))

function recorder(tag: string, log: string[]) {
  return {
    onOpenStart: () => log.push(`${tag} openStart`),
    onOpenEnd: () => log.push(`${tag} openEnd`),
    onCloseStart: () => log.push(`${tag} closeStart`),
    onCloseEnd: () => log.push(`${tag} closeEnd`),
  }
}

// The sheet starts its entrance once it knows its height, as on a device.
function layOut(height = 300) {
  fireEvent(screen.getByLabelText('Quick preview'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
  })
}

describe('callback order', () => {
  it('opens before it reports the end of the open, for both variants', () => {
    for (const variant of ['popover', 'sheet'] as const) {
      const log: string[] = []
      const { unmount } = render(
        <QuickPreviewRoot onRequestClose={() => {}} options={{ variant, ...recorder(variant, log) }}>
          <Text>x</Text>
        </QuickPreviewRoot>
      )
      if (variant === 'sheet') layOut()
      expect(log).toEqual([`${variant} openStart`, `${variant} openEnd`])
      unmount()
    }
  })

  // A replaced preview reported its close only after the new one opened.
  it('reports a replaced preview closed before the new one opens', () => {
    jest.useFakeTimers()
    const log: string[] = []
    render(
      <PreviewProvider>
        <View />
      </PreviewProvider>
    )
    act(() => QuickPreview.present(<Text>A</Text>, recorder('A', log)))
    act(() => QuickPreview.present(<Text>B</Text>, recorder('B', log)))
    expect(log).toEqual(['A openStart', 'A openEnd', 'A closeStart', 'A closeEnd', 'B openStart', 'B openEnd'])
    act(() => jest.runOnlyPendingTimers())
    expect(log.filter(l => l.startsWith('A close'))).toHaveLength(2) // nothing reported twice
    jest.useRealTimers()
  })
})

describe('close order', () => {
  // With animations that finish at once, the exit reported its end before the
  // root reported its start.
  it.each(['popover', 'sheet'] as const)('reports the close start before the end (%s)', variant => {
    const log: string[] = []
    const opts = { variant, ...recorder('P', log) }
    const { rerender } = render(
      <QuickPreviewRoot onRequestClose={() => {}} options={opts}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    if (variant === 'sheet') layOut()
    rerender(
      <QuickPreviewRoot onRequestClose={() => {}} options={opts} closing onClosed={() => {}}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    expect(log).toEqual(['P openStart', 'P openEnd', 'P closeStart', 'P closeEnd'])
  })

  // Unmounted during its exit, the root reported the close; the exit's own
  // callback, arriving later, reported it a second time.
  it('reports the close once when the exit finishes after the unmount', () => {
    jest.useFakeTimers()
    mockFinish = false
    const log: string[] = []
    const opts = recorder('P', log)
    const { rerender, unmount } = render(
      <QuickPreviewRoot onRequestClose={() => {}} options={opts}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    rerender(
      <QuickPreviewRoot onRequestClose={() => {}} options={opts} closing onClosed={() => {}}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    unmount()
    act(() => jest.advanceTimersByTime(0))
    act(() => mockPending.splice(0).forEach(cb => cb(true)))
    expect(log.filter(l => l === 'P closeEnd')).toHaveLength(1)
    expect(log).not.toContain('P openEnd')
    jest.useRealTimers()
  })
})

describe('sheet', () => {
  // Grabbing the sheet during its slide-in cancelled the entrance, and
  // onOpenEnd never came.
  it('reports the open when a drag during the slide-in settles back', () => {
    mockFinish = false // the entrance gets cancelled by the drag
    const log: string[] = []
    render(
      <QuickPreviewRoot onRequestClose={() => {}} options={{ variant: 'sheet', ...recorder('S', log) }}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    expect(log).toEqual(['S openStart'])
    const pan = mockGestures.find(g => 'enabled' in g.config && !('maxDurationMs' in g.config))!
    mockFinish = true
    act(() => {
      pan.handlers.onUpdate?.({ translationY: 60 })
      pan.handlers.onEnd?.({ velocityY: 0 })
    })
    expect(log).toEqual(['S openStart', 'S openEnd'])
  })
})

describe('backdrop', () => {
  // A gesture-handler tap swallowed the next touch after it closed (iOS,
  // gesture-handler 3), gave up after 500 ms, and was out of reach of web
  // screen readers. It is React Native's Pressable, which takes every touch.
  it('closes on a press only when it may, and always takes the touch', () => {
    const onClose = jest.fn()
    const { unmount } = render(
      <QuickPreviewRoot onRequestClose={onClose} options={{ dismissOnBackdropPress: false }}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    expect(screen.queryByLabelText('Close preview')).toBeNull()
    // Still a touch target over the app: a responder with nothing to run.
    const target = screen.UNSAFE_root.findAll(n => typeof n.props.onStartShouldSetResponder === 'function' && n.props.accessible === false)
    expect(target.length).toBeGreaterThan(0)
    unmount()
    render(
      <QuickPreviewRoot onRequestClose={onClose}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    fireEvent.press(screen.getByLabelText('Close preview'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  // On Android, gesture-handler stops looking for a gesture at a view without
  // one only if it has a background. A transparent tap target (a custom
  // backdrop, a transparent backdropColor) let a tap on the dim also run the
  // app's gesture-handler gestures underneath; seen on the emulator.
  it.each([
    ['a colour', { backdropColor: 'rgba(1,2,3,0.4)' }],
    ['a transparent colour', { backdropColor: 'transparent' }],
    ['a custom backdrop', { renderBackdrop: () => <View testID="custom" /> }],
  ])('gives the tap target a background with %s', (_name, options) => {
    render(
      <QuickPreviewRoot onRequestClose={() => {}} options={options}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    const bg = StyleSheet.flatten(screen.getByLabelText('Close preview').props.style).backgroundColor
    expect(bg).toMatch(/^rgba\(0,0,0,0\.0\d+\)$/)
    expect(Number(String(bg).match(/0\.0\d+/)![0]) * 255).toBeGreaterThanOrEqual(1)
  })
})
