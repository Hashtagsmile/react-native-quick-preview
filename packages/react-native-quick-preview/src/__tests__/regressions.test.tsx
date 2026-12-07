// Behavior that a device run of 2.1.3 found broken, pinned so it stays fixed.
// Each case names what a user would have seen.
import React from 'react'
import { BackHandler, Platform, StyleSheet, Text, View } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'

jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- jest.mock factories are hoisted above imports, so require is required here
  const { View, ScrollView, Text: RNText } = require('react-native')
  return {
    __esModule: true,
    default: { View, ScrollView, Text: RNText, createAnimatedComponent: (c: unknown) => c },
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useSharedValue: (v: unknown) => ({ value: v }),
    withTiming: (v: unknown) => v,
    withSpring: (v: unknown) => v,
    withDelay: (_ms: number, v: unknown) => v,
    Easing: new Proxy({}, { get: () => (x: unknown) => x }),
    runOnJS:
      (fn: (...args: unknown[]) => unknown) =>
      (...args: unknown[]) =>
        fn(...args),
  }
})

// Record every gesture handed to a GestureDetector, so a test can read the
// configuration the library built.
const mockGestures: Array<{ config?: Record<string, unknown>; gestures?: unknown[] }> = []
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children, gesture }: { children: React.ReactNode; gesture: never }) => {
    mockGestures.push(gesture)
    return children
  },
}))

import { PreviewProvider } from '../context'
import { QuickPreview } from '../QuickPreviewAPI'
import { QuickPreview as QuickPreviewComponent } from '../headless/QuickPreview'
import { QuickPreviewPressable } from '../addons/QuickPreviewPressable'
import { QuickPreviewRoot } from '../internal/QuickPreviewRoot'

// RN runs back listeners newest first and stops at the first that returns true.
// Typed loosely: RN 0.88 passes the listener an event, older versions don't.
type BackListener = (...args: never[]) => boolean | null | undefined
let backListeners: BackListener[] = []
function pressBack() {
  for (let i = backListeners.length - 1; i >= 0; i--) if (backListeners[i]()) return true
  return false
}

beforeEach(() => {
  mockGestures.length = 0
  backListeners = []
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, fn) => {
    backListeners.push(fn)
    return { remove: () => (backListeners = backListeners.filter(l => l !== fn)) }
  })
})

afterEach(() => {
  act(() => QuickPreview.close())
  jest.restoreAllMocks()
})

// Every single gesture handed to a detector, with composed ones flattened.
type MockGesture = { config: Record<string, unknown>; gestures?: MockGesture[] }
function allGestures(): MockGesture[] {
  const out: MockGesture[] = []
  const walk = (g: MockGesture) => (g.gestures ? g.gestures.forEach(walk) : out.push(g))
  mockGestures.forEach(g => walk(g as MockGesture))
  return out
}

const a11y = (name: string) => ({ nativeEvent: { actionName: name } })
const styleOf = (label: string) => StyleSheet.flatten(screen.getByLabelText(label).props.style)

// gesture-handler's Pressable counts a press only when the touch lands inside
// the size its native button reported through onLayout. On Android (Expo Go
// SDK 54, gesture-handler 2.28) that button never gets a layout event, so the
// size stays 0x0 and every press is dropped: no menu row and no peek-and-pop
// tap did anything. Jest can't reproduce the missing native event, so this
// pins the cause: nothing tappable the library renders is that button.
const ghButtons = () => screen.UNSAFE_root.findAll(n => (n.type as unknown) === 'RNGestureHandlerButton')

describe('taps on Android', () => {
  it("menu rows don't use gesture-handler's button", () => {
    render(
      <QuickPreviewRoot onRequestClose={() => {}} options={{ actions: [{ title: 'Share', onPress: () => {} }] }}>
        <Text>card</Text>
      </QuickPreviewRoot>
    )
    expect(screen.getByLabelText('Share')).toBeTruthy()
    expect(ghButtons()).toHaveLength(0)
  })

  it("the peek-and-pop wrapper doesn't either", () => {
    render(
      <PreviewProvider>
        <QuickPreviewPressable
          accessibilityLabel="Item"
          animateFromItem={false}
          renderPreview={() => <Text>peek</Text>}
          onPreviewPress={() => {}}
        >
          <Text>item</Text>
        </QuickPreviewPressable>
      </PreviewProvider>
    )
    act(() => fireEvent(screen.getByLabelText('Item'), 'accessibilityAction', a11y('Show preview')))
    expect(screen.getByText('peek')).toBeTruthy()
    expect(ghButtons()).toHaveLength(0)
  })
})

describe('action menu roles', () => {
  const SECTIONED = [{ title: 'Share', onPress: () => {} }, { title: 'Manage', actions: [{ title: 'Delete', onPress: () => {} }] }]

  it.each(['ios', 'android'] as const)('rows are menuitems in a menu on %s, titles are headings', os => {
    jest.replaceProperty(Platform, 'OS', os)
    render(
      <QuickPreviewRoot onRequestClose={() => {}} options={{ actions: SECTIONED }}>
        <Text>card</Text>
      </QuickPreviewRoot>
    )
    expect(screen.getByLabelText('Share').props.accessibilityRole).toBe('menuitem')
    expect(screen.UNSAFE_queryAllByProps({ accessibilityRole: 'menu' }).length).toBeGreaterThan(0)
    expect(screen.getByText('Manage').props.accessibilityRole).toBe('header')
  })

  // A web "menu" promises arrow-key navigation the rows don't have, and a
  // heading inside it became an <h1>, which a menu may not contain.
  it('makes rows buttons on the web, with named groups and no menu role', () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    render(
      <QuickPreviewRoot onRequestClose={() => {}} options={{ actions: SECTIONED }}>
        <Text>card</Text>
      </QuickPreviewRoot>
    )
    expect(screen.getByLabelText('Share').props.accessibilityRole).toBe('button')
    expect(screen.UNSAFE_queryAllByProps({ accessibilityRole: 'menu' })).toHaveLength(0)
    expect(screen.getByText('Manage').props.accessibilityRole).toBeUndefined()
    expect(screen.UNSAFE_getByProps({ role: 'group', 'aria-label': 'Manage' })).toBeTruthy()
  })
})

describe('QuickPreviewPressable', () => {
  function item(props: Partial<React.ComponentProps<typeof QuickPreviewPressable>> = {}) {
    return (
      <QuickPreviewPressable accessibilityLabel="Item" renderPreview={() => <Text>peek</Text>} {...props}>
        <Text>item</Text>
      </QuickPreviewPressable>
    )
  }

  // VoiceOver read the action as "longpress": iOS uses the action's name.
  it('names the preview action after its label on iOS', () => {
    render(<PreviewProvider>{item({ accessibilityPreviewLabel: 'Peek' })}</PreviewProvider>)
    expect(screen.getByLabelText('Item').props.accessibilityActions).toContainEqual({ name: 'Peek', label: 'Peek' })
  })

  it("keeps Android's standard long-press action, with the label", () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    jest.useFakeTimers()
    render(<PreviewProvider>{item()}</PreviewProvider>)
    const el = screen.getByLabelText('Item')
    expect(el.props.accessibilityActions).toContainEqual({ name: 'longpress', label: 'Show preview' })
    act(() => fireEvent(el, 'accessibilityAction', a11y('longpress')))
    act(() => jest.advanceTimersByTime(150))
    expect(screen.getByText('peek')).toBeTruthy()
    jest.useRealTimers()
  })

  // A release between 220 ms and the long-press delay fired nothing.
  it('treats any release before the long press as a tap', () => {
    render(<PreviewProvider>{item({ delay: 800 })}</PreviewProvider>)
    const tap = allGestures().find(g => 'maxDurationMs' in g.config)
    expect(tap?.config.maxDurationMs).toBe(800)
  })

  // A provider-wide dismissOnBackdropPress: false left a peek with no way out
  // on iOS: the backdrop is the way to close a peek.
  it('can always be closed from the backdrop, whatever the provider defaults', () => {
    jest.useFakeTimers()
    render(<PreviewProvider defaultOptions={{ dismissOnBackdropPress: false }}>{item()}</PreviewProvider>)
    act(() => fireEvent(screen.getByLabelText('Item'), 'accessibilityAction', a11y('Show preview')))
    act(() => jest.advanceTimersByTime(150))
    expect(screen.getByLabelText('Close preview')).toBeTruthy()
    jest.useRealTimers()
  })

  // A provider default of variant 'sheet' was overridden with 'popover'.
  it('follows PreviewProvider defaultOptions', () => {
    jest.useFakeTimers()
    render(<PreviewProvider defaultOptions={{ variant: 'sheet' }}>{item()}</PreviewProvider>)
    act(() => fireEvent(screen.getByLabelText('Item'), 'accessibilityAction', a11y('Show preview')))
    act(() => jest.advanceTimersByTime(150))
    // The preview is named after the item; the second "Item" is the sheet.
    const sheet = screen.getAllByLabelText('Item').pop()!
    expect(StyleSheet.flatten(sheet.props.style).borderTopLeftRadius).toBe(16) // only the sheet rounds just its top
    jest.useRealTimers()
  })
})

describe('QuickPreviewComponent (headless)', () => {
  // A dark app default still gave the headless preview a white card.
  it('uses PreviewProvider defaultOptions', () => {
    render(
      <PreviewProvider defaultOptions={{ colorScheme: 'dark' }}>
        <QuickPreviewComponent visible onClose={() => {}}>
          <Text>hi</Text>
        </QuickPreviewComponent>
      </PreviewProvider>
    )
    expect(styleOf('Quick preview').backgroundColor).toBe('#1C1C1E')
  })

  // Android back went to the screen under the open preview instead.
  it('asks to close on Android back', () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    const onClose = jest.fn()
    render(
      <PreviewProvider>
        <QuickPreviewComponent visible onClose={onClose}>
          <Text>hi</Text>
        </QuickPreviewComponent>
      </PreviewProvider>
    )
    expect(pressBack()).toBe(true)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('Android back with present()', () => {
  // A navigator that subscribed after the provider mounted won, and back
  // popped the screen under the open preview.
  it('closes the preview even when another listener subscribed after the provider', () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    const navigatorBack = jest.fn(() => true)
    render(
      <PreviewProvider>
        <View />
      </PreviewProvider>
    )
    BackHandler.addEventListener('hardwareBackPress', navigatorBack)
    act(() => QuickPreview.present(<Text>peek</Text>))
    act(() => {
      pressBack()
    })
    expect(QuickPreview.isOpen()).toBe(false)
    expect(navigatorBack).not.toHaveBeenCalled()
  })

  it('leaves back alone when nothing is open', () => {
    render(
      <PreviewProvider>
        <View />
      </PreviewProvider>
    )
    expect(pressBack()).toBe(false)
  })
})

describe('screen readers on Android', () => {
  // TalkBack could move focus to the app behind the open preview.
  it('hides the app behind an open preview, and only while it is open', () => {
    jest.useFakeTimers()
    render(
      <PreviewProvider>
        <View testID="app" />
      </PreviewProvider>
    )
    const wrapper = () => {
      let p = screen.getByTestId('app', { includeHiddenElements: true }).parent
      while (p && typeof p.type !== 'string') p = p.parent
      return p!
    }
    expect(wrapper().props.importantForAccessibility).toBe('auto')
    expect(wrapper().props.collapsable).toBe(false)
    act(() => QuickPreview.present(<Text>peek</Text>))
    expect(wrapper().props.importantForAccessibility).toBe('no-hide-descendants')
    act(() => QuickPreview.close())
    act(() => jest.advanceTimersByTime(500))
    expect(wrapper().props.importantForAccessibility).toBe('auto')
    jest.useRealTimers()
  })
})

describe('present()', () => {
  // isOpen() said true with nothing on screen, and the next back press was
  // swallowed.
  it('with nothing to show closes instead of opening', () => {
    render(
      <PreviewProvider>
        <View />
      </PreviewProvider>
    )
    act(() => QuickPreview.present(<Text>peek</Text>))
    act(() => QuickPreview.present(null))
    expect(QuickPreview.isOpen()).toBe(false)
    expect(pressBack()).toBe(false)
  })
})

describe('static handle with two providers', () => {
  // Unmounting an inner provider left QuickPreview pointing at nothing.
  it('falls back to the outer provider when the inner one unmounts', () => {
    function App({ inner }: { inner: boolean }) {
      return (
        <PreviewProvider>
          <View>{inner ? <PreviewProvider><View /></PreviewProvider> : null}</View>
        </PreviewProvider>
      )
    }
    const { rerender } = render(<App inner />)
    rerender(<App inner={false} />)
    act(() => QuickPreview.present(<Text>still works</Text>))
    expect(screen.getByText('still works')).toBeTruthy()
  })
})

describe('backdrop', () => {
  // With dismissOnBackdropPress false, taps went through the dim to the app.
  it('still takes the touches when it does not close the preview', () => {
    render(
      <QuickPreviewRoot onRequestClose={() => {}} options={{ dismissOnBackdropPress: false }}>
        <Text>card</Text>
      </QuickPreviewRoot>
    )
    expect(screen.queryByLabelText('Close preview')).toBeNull()
    const card = screen.getByLabelText('Quick preview')
    let root = card.parent
    while (root?.parent) root = root.parent
    const blocking = root!.findAll(n => typeof n.type === 'string' && n.props.pointerEvents === 'auto')
    expect(blocking.length).toBeGreaterThan(0)
  })
})

describe('sheet', () => {
  // A fast flick closed a sheet that had swipe-to-close turned off.
  it('has no swipe at all with dismissOnPanDown false', () => {
    render(
      <QuickPreviewRoot onRequestClose={() => {}} options={{ variant: 'sheet', dismissOnPanDown: false }}>
        <Text>card</Text>
      </QuickPreviewRoot>
    )
    const pan = mockGestures.find(g => g.config && 'enabled' in g.config)
    expect(pan?.config?.enabled).toBe(false)
  })

  // Tall content pushed the top of the sheet off the screen.
  it('is never taller than the screen, and a smaller size still wins', () => {
    const { rerender } = render(
      <QuickPreviewRoot onRequestClose={() => {}} options={{ variant: 'sheet' }}>
        <Text>card</Text>
      </QuickPreviewRoot>
    )
    const capped = styleOf('Quick preview').maxHeight
    expect(typeof capped).toBe('number')
    expect(capped).toBeGreaterThan(0)
    rerender(
      <QuickPreviewRoot onRequestClose={() => {}} options={{ variant: 'sheet', size: 300 }}>
        <Text>card</Text>
      </QuickPreviewRoot>
    )
    expect(styleOf('Quick preview').maxHeight).toBe(300)
  })
})

describe('lifecycle under StrictMode', () => {
  // Development builds reported a close and a second open on every open.
  it('fires onOpenStart once and no close callbacks', () => {
    jest.useFakeTimers()
    const cbs = { onOpenStart: jest.fn(), onCloseStart: jest.fn(), onCloseEnd: jest.fn() }
    render(
      <React.StrictMode>
        <PreviewProvider>
          <View />
        </PreviewProvider>
      </React.StrictMode>
    )
    act(() => QuickPreview.present(<Text>peek</Text>, cbs))
    act(() => jest.advanceTimersByTime(50))
    expect(cbs.onOpenStart).toHaveBeenCalledTimes(1)
    expect(cbs.onCloseStart).not.toHaveBeenCalled()
    expect(cbs.onCloseEnd).not.toHaveBeenCalled()
    act(() => QuickPreview.close())
    act(() => jest.advanceTimersByTime(500))
    expect(cbs.onCloseStart).toHaveBeenCalledTimes(1)
    expect(cbs.onCloseEnd).toHaveBeenCalledTimes(1)
    jest.useRealTimers()
  })
})
