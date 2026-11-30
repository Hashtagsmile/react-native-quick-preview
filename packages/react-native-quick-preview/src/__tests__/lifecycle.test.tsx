// Lifecycle callbacks with animations that report completion, the way
// Reanimated's own jest mock does (synchronously). The other suites use a mock
// that never calls back, which hid ordering bugs.
import React from 'react'
import { Text, View } from 'react-native'
import { act, render, screen } from '@testing-library/react-native'

let mockFinish = true
jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- jest.mock factories are hoisted above imports, so require is required here
  const { View, ScrollView, Text: RNText } = require('react-native')
  const timing = (v: unknown, _cfg?: unknown, cb?: (finished: boolean) => void) => {
    if (mockFinish) cb?.(true)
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

describe('callback order', () => {
  it('opens before it reports the end of the open, for both variants', () => {
    for (const variant of ['popover', 'sheet'] as const) {
      const log: string[] = []
      const { unmount } = render(
        <QuickPreviewRoot onRequestClose={() => {}} options={{ variant, ...recorder(variant, log) }}>
          <Text>x</Text>
        </QuickPreviewRoot>
      )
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
  function backdropTap() {
    const flat: G[] = []
    const walk = (g: G) => (g.gestures ? g.gestures.forEach(walk) : flat.push(g))
    mockGestures.forEach(walk)
    // The backdrop's tap is the one without a duration limit.
    return flat.find(g => g.handlers.onEnd && !('maxDurationMs' in g.config) && !('activateAfterLongPress' in g.config) && !('enabled' in g.config && g.config.enabled === false))
  }

  // On Android, gesture-handler looked past the backdrop to the app's gestures.
  it('is a gesture-handler target that closes only when it may', () => {
    const onClose = jest.fn()
    const { unmount } = render(
      <QuickPreviewRoot onRequestClose={onClose} options={{ dismissOnBackdropPress: false }}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    act(() => backdropTap()!.handlers.onEnd?.({}, true))
    expect(onClose).not.toHaveBeenCalled()
    unmount()
    mockGestures.length = 0
    render(
      <QuickPreviewRoot onRequestClose={onClose}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    act(() => backdropTap()!.handlers.onEnd?.({}, true))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Close preview')).toBeTruthy()
  })
})
