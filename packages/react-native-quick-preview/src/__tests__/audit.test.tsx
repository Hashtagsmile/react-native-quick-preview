// What an audit of 2.2.0 found, pinned so it stays fixed: the peek opened in
// whichever provider was mounted last, the sheet's swipe took every drag, the
// screen-reader text was English only, a narrowed sheet hugged the left edge,
// and the sheet spent its slide-in off screen.
import React from 'react'
import { AccessibilityInfo, Dimensions, StyleSheet, Text, View } from 'react-native'
import { act, fireEvent, render, screen, within } from '@testing-library/react-native'
import type { ReactTestInstance } from 'react-test-renderer'

// Shared values that keep their identity across renders, as Reanimated's do,
// and record every write: the sheet's slide is read from what was written.
// Animations finish at once and return a marker of where they were going.
type Shared = { value: unknown; writes: unknown[] }
const mockShared: Shared[] = []
jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- jest.mock factories are hoisted above imports, so require is required here
  const { View: RNView, ScrollView, Text: RNText } = require('react-native')
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- as above
  const R = require('react')
  const timing = (to: unknown, cfg?: { duration?: number }, cb?: (finished: boolean) => void) => {
    cb?.(true)
    return { to, duration: cfg?.duration }
  }
  return {
    __esModule: true,
    default: { View: RNView, ScrollView, Text: RNText, createAnimatedComponent: (c: unknown) => c },
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useSharedValue: (initial: unknown) =>
      R.useState(() => {
        let current = initial
        const sv = {
          writes: [] as unknown[],
          get value() {
            return current
          },
          set value(v: unknown) {
            current = v
            sv.writes.push(v)
          },
        }
        mockShared.push(sv)
        return sv
      })[0],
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

// Record every gesture handed to a GestureDetector, so a test can read the
// configuration the library built, and whether it built it again.
type G = { config: Record<string, unknown>; gestures?: G[] }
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
import { QuickPreviewPressable } from '../addons/QuickPreviewPressable'
import { SheetContainer } from '../internal/components/SheetContainer'
import { DEFAULT_LABELS } from '../internal/labels'
import type { Palette } from '../internal/theme'

const PALETTE: Palette = {
  container: '#FFFFFF',
  menu: '#FFFFFF',
  separator: 'rgba(60,60,67,0.18)',
  groupSeparator: 'rgba(0,0,0,0.08)',
  text: '#000000',
  secondaryText: 'rgba(60,60,67,0.6)',
  destructive: '#FF3B30',
  grabber: 'rgba(0,0,0,0.2)',
  backdrop: 'rgba(0,0,0,0.5)',
}

const SWEDISH = {
  preview: 'Förhandsvisning',
  opened: (name: string) => `${name} öppnad`,
  closed: 'Förhandsvisning stängd',
  closePreview: 'Stäng förhandsvisning',
  showPreview: 'Visa förhandsvisning',
}

// iOS (the jest default) names the preview action after its label.
const a11y = (name: string) => ({ nativeEvent: { actionName: name } })

function item(props: Partial<React.ComponentProps<typeof QuickPreviewPressable>> = {}) {
  return (
    <QuickPreviewPressable accessibilityLabel="Item" renderPreview={() => <Text>peek</Text>} {...props}>
      <Text>item</Text>
    </QuickPreviewPressable>
  )
}

function openItem(label = 'Item', action = DEFAULT_LABELS.showPreview) {
  act(() => fireEvent(screen.getByLabelText(label), 'accessibilityAction', a11y(action)))
  // The item's measurement never answers in jest: the peek opens after its fallback.
  act(() => jest.advanceTimersByTime(150))
}

beforeEach(() => {
  jest.useFakeTimers()
  mockShared.length = 0
  mockGestures.length = 0
})

afterEach(() => {
  act(() => QuickPreview.close())
  act(() => jest.runOnlyPendingTimers())
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('QuickPreviewPressable opens in the provider it is under', () => {
  // The static handle goes to the provider mounted last. A second provider
  // (a tab's, or one beside the app's) took every peek, opening it out of view.
  it('uses the nearest provider, not the one mounted last', () => {
    render(
      <>
        <View testID="A">
          <PreviewProvider>{item()}</PreviewProvider>
        </View>
        <View testID="B">
          <PreviewProvider>
            <View />
          </PreviewProvider>
        </View>
      </>
    )
    openItem()
    expect(within(screen.getByTestId('A')).getByText('peek')).toBeTruthy()
    expect(within(screen.getByTestId('B')).queryByText('peek')).toBeNull()
  })

  it('takes the nearest provider’s defaults with it', () => {
    render(
      <>
        <PreviewProvider defaultOptions={{ variant: 'sheet' }}>{item()}</PreviewProvider>
        <PreviewProvider defaultOptions={{ variant: 'popover' }}>
          <View />
        </PreviewProvider>
      </>
    )
    openItem()
    // The second "Item" is the preview, named after the item.
    const preview = screen.getAllByLabelText('Item').pop()!
    expect(StyleSheet.flatten(preview.props.style).borderTopLeftRadius).toBe(16) // a sheet
  })

  it('still opens through the static handle with no provider above it', () => {
    render(
      <>
        <View testID="provider">
          <PreviewProvider>
            <View />
          </PreviewProvider>
        </View>
        {item()}
      </>
    )
    openItem()
    expect(within(screen.getByTestId('provider')).getByText('peek')).toBeTruthy()
  })

  it('closes its own preview when the peek is tapped', () => {
    const onPreviewPress = jest.fn()
    render(
      <>
        <PreviewProvider>{item({ onPreviewPress })}</PreviewProvider>
        <PreviewProvider>
          <View />
        </PreviewProvider>
      </>
    )
    openItem()
    fireEvent.press(screen.getByText('peek'))
    act(() => jest.runOnlyPendingTimers())
    expect(onPreviewPress).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('peek')).toBeNull()
  })

  // Rebuilt on every render, every item in a long list reattached its
  // handlers each time the list re-rendered.
  it('builds its gestures once, not on every render', () => {
    const { rerender } = render(<PreviewProvider>{item()}</PreviewProvider>)
    rerender(<PreviewProvider>{item()}</PreviewProvider>)
    expect(mockGestures).toHaveLength(2)
    expect(mockGestures[1]).toBe(mockGestures[0])
  })
})

describe('screen-reader labels', () => {
  it('are English by default', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
    render(<PreviewProvider>{item()}</PreviewProvider>)
    expect(screen.getByLabelText('Item').props.accessibilityActions).toEqual([
      { name: 'Show preview', label: 'Show preview' },
    ])
    openItem()
    expect(announce).toHaveBeenLastCalledWith('Item opened')
    expect(screen.getByLabelText('Close preview')).toBeTruthy()
    act(() => QuickPreview.close())
    expect(announce).toHaveBeenLastCalledWith('Quick preview closed')
  })

  it('translate the announcements, the backdrop, the container and the action', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
    render(<PreviewProvider labels={SWEDISH}>{item({ accessibilityLabel: 'Sko' })}</PreviewProvider>)
    const trigger = screen.getByLabelText('Sko')
    expect(trigger.props.accessibilityActions).toEqual([
      { name: 'Visa förhandsvisning', label: 'Visa förhandsvisning' },
    ])
    openItem('Sko', 'Visa förhandsvisning')
    expect(announce).toHaveBeenLastCalledWith('Sko öppnad')
    expect(screen.getByLabelText('Stäng förhandsvisning')).toBeTruthy()
    act(() => QuickPreview.close())
    expect(announce).toHaveBeenLastCalledWith('Förhandsvisning stängd')
  })

  it('name a preview without a label of its own', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
    render(
      <PreviewProvider labels={SWEDISH}>
        <View />
      </PreviewProvider>
    )
    act(() => QuickPreview.present(<Text>card</Text>))
    expect(announce).toHaveBeenLastCalledWith('Förhandsvisning öppnad')
    expect(screen.getByLabelText('Förhandsvisning')).toBeTruthy() // the container
  })

  it('come from the enclosing provider unless a nested one sets its own', () => {
    render(
      <PreviewProvider labels={SWEDISH}>
        <PreviewProvider labels={{ closePreview: 'Stäng' }}>{item()}</PreviewProvider>
      </PreviewProvider>
    )
    openItem('Item', 'Visa förhandsvisning') // inherited
    expect(screen.getByLabelText('Stäng')).toBeTruthy() // its own
  })

  it('keep the inherited text for a label set to undefined', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
    render(
      <PreviewProvider labels={{ opened: undefined, closePreview: undefined }}>
        <View />
      </PreviewProvider>
    )
    act(() => QuickPreview.present(<Text>card</Text>))
    expect(announce).toHaveBeenLastCalledWith('Quick preview opened')
    expect(screen.getByLabelText('Close preview')).toBeTruthy()
  })

  it('let an item’s accessibilityPreviewLabel win over the provider’s', () => {
    render(
      <PreviewProvider labels={SWEDISH}>{item({ accessibilityPreviewLabel: 'Titta' })}</PreviewProvider>
    )
    expect(screen.getByLabelText('Item').props.accessibilityActions).toEqual([{ name: 'Titta', label: 'Titta' }])
  })
})

describe('the sheet', () => {
  const windowHeight = Dimensions.get('window').height
  const OFFSCREEN = 300 + 32 // a 300 pt sheet plus the margin that hides its shadow

  function sheet(props: Partial<React.ComponentProps<typeof SheetContainer>> = {}) {
    return (
      <SheetContainer palette={PALETTE} insets={{ top: 0, bottom: 0 }} onRequestClose={() => {}} {...props}>
        <Text>card</Text>
      </SheetContainer>
    )
  }
  const translateY = () => mockShared[0]
  const layOut = (height = 300) =>
    fireEvent(screen.getByLabelText('Quick preview'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
    })

  // With no offsets, any 10 pt move in any direction started the swipe: a
  // horizontal list in the sheet lost its touch, and an upward drag was taken.
  it('swipes only on a downward drag, and gives sideways drags to the content', () => {
    render(sheet())
    const pan = mockGestures[0]
    expect(pan.config.activeOffsetYEnd).toBe(10)
    expect(pan.config.activeOffsetYStart).toBeUndefined() // no upward activation
    expect(pan.config.failOffsetXStart).toBe(-10)
    expect(pan.config.failOffsetXEnd).toBe(10)
  })

  it('builds its swipe once, not on every render', () => {
    const { rerender } = render(sheet())
    rerender(sheet())
    expect(mockGestures[1]).toBe(mockGestures[0])
  })

  // Pinned left/right with a maxWidth, the sheet stuck to the left edge.
  it('is centred when size.maxWidth narrows it, and lets taps beside it through', () => {
    render(sheet({ options: { size: { maxWidth: 340 } } }))
    const el = screen.getByLabelText('Quick preview')
    expect(StyleSheet.flatten(el.props.style)).toMatchObject({ maxWidth: 340, flexGrow: 1 })
    let host: ReactTestInstance | null = el.parent
    while (host && typeof host.type !== 'string') host = host.parent
    expect(host?.props.pointerEvents).toBe('box-none')
    expect(StyleSheet.flatten(host?.props.style)).toMatchObject({
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      flexDirection: 'row',
      justifyContent: 'center',
    })
  })

  // It slid 1000 pt whatever its size: a short sheet spent the first third of
  // its slide-in off screen, a tall one showed its top before it moved.
  it('waits off screen for its height, then slides in from just below the edge', () => {
    const onEntered = jest.fn()
    render(sheet({ onEntered }))
    expect(translateY().value).toBe(windowHeight)
    expect(translateY().writes).toEqual([])
    layOut(300)
    expect(translateY().writes).toEqual([OFFSCREEN, { to: 0, duration: 300 }])
    expect(onEntered).toHaveBeenCalledTimes(1)
    act(() => jest.runOnlyPendingTimers()) // the fallback doesn't start it again
    expect(translateY().writes).toHaveLength(2)
    expect(onEntered).toHaveBeenCalledTimes(1)
  })

  it('slides in from the bottom of the window if its height never arrives', () => {
    const onEntered = jest.fn()
    render(sheet({ onEntered }))
    act(() => jest.advanceTimersByTime(120))
    expect(translateY().writes).toEqual([windowHeight, { to: 0, duration: 300 }])
    expect(onEntered).toHaveBeenCalledTimes(1)
  })

  it('slides out until it is just out of sight', () => {
    const onExited = jest.fn()
    const { rerender } = render(sheet({ onExited }))
    layOut(300)
    rerender(sheet({ onExited, closing: true }))
    expect(translateY().writes.pop()).toEqual({ to: OFFSCREEN, duration: 220 })
    expect(onExited).toHaveBeenCalledTimes(1)
  })

  it('stays hidden when closed before it came in', () => {
    const { rerender } = render(sheet())
    rerender(sheet({ closing: true }))
    expect(translateY().writes).toEqual([{ to: windowHeight, duration: 220 }]) // never upwards
    layOut(300)
    act(() => jest.runOnlyPendingTimers())
    expect(translateY().writes).toHaveLength(1) // and no entrance after it
  })
})
