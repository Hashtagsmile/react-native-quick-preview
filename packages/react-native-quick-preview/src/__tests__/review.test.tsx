// What an adversarial review of the 2.2.0 branch found, each pinned with the
// scenario it named. Device-only parts (gesture-handler's arbitration, real
// screen readers) are checked on simulators; these pin the library's side.
import React from 'react'
import { AccessibilityInfo, BackHandler, Platform, Text, View } from 'react-native'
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
import { useQuickPreview } from '../useQuickPreview'
import { QuickPreview } from '../QuickPreviewAPI'
import { QuickPreview as QuickPreviewComponent } from '../headless/QuickPreview'
import { QuickPreviewPressable } from '../addons/QuickPreviewPressable'
import { QuickPreviewRoot } from '../internal/QuickPreviewRoot'
import { menuDrag } from '../internal/menuDrag'

beforeEach(() => {
  mockGestures.length = 0
})
afterEach(() => {
  act(() => QuickPreview.close())
  jest.restoreAllMocks()
  jest.useRealTimers()
})

const a11y = (name: string) => ({ nativeEvent: { actionName: name } })

function gestures(): G[] {
  const out: G[] = []
  const walk = (g: G) => (g.gestures ? g.gestures.forEach(walk) : out.push(g))
  mockGestures.forEach(walk)
  return out
}
const slidePan = () => gestures().filter(g => 'activateAfterLongPress' in g.config).pop()!
const longPress = () => gestures().filter(g => 'minDurationMs' in g.config).pop()!

function item(props: Partial<React.ComponentProps<typeof QuickPreviewPressable>> = {}) {
  return (
    <QuickPreviewPressable accessibilityLabel="Item" renderPreview={() => <Text>peek</Text>} {...props}>
      <Text>item</Text>
    </QuickPreviewPressable>
  )
}

// Rows report rects by their label, in root (page) coordinates.
const ROWS: Record<string, number> = { Share: 100, Delete: 150 }
function measureRows() {
  type Host = { props: { accessibilityLabel?: string } }
  const proto = View.prototype as unknown as { measure: (cb: (...n: number[]) => void) => void }
  return jest.spyOn(proto, 'measure').mockImplementation(function (this: Host, cb) {
    const y = ROWS[this.props.accessibilityLabel ?? '']
    if (y != null) cb(0, 0, 200, 44, 0, y)
  })
}

describe('press and slide', () => {
  function openWithMenu(onDelete: () => void) {
    measureRows()
    render(<PreviewProvider>{item({ actions: [{ title: 'Delete', onPress: onDelete }] })}</PreviewProvider>)
    act(() => QuickPreview.present(<Text>peek</Text>, { actions: [{ title: 'Delete', onPress: onDelete }] }))
    return slidePan()
  }

  // iOS doesn't reset the pan's translation when it activates after the long
  // press, so the drift while holding counted towards the slide: lifting in
  // place could run the row that opened under the finger.
  it('measures the slide from where the finger was when the slide started', () => {
    const onDelete = jest.fn()
    const pan = openWithMenu(onDelete)
    act(() => {
      pan.handlers.onStart?.({ absoluteX: 50, absoluteY: 160 })
      // 9 pt of drift before activation, 3 pt after: 12 pt of translation.
      pan.handlers.onUpdate?.({ translationX: 12, translationY: 0, absoluteX: 53, absoluteY: 160 })
      pan.handlers.onEnd?.({ absoluteX: 53, absoluteY: 160 }, true)
    })
    expect(onDelete).not.toHaveBeenCalled()
  })

  // A cancelled touch (system alert, lock button) still ran the highlighted row.
  it('chooses nothing when the touch was cancelled', () => {
    const onDelete = jest.fn()
    const pan = openWithMenu(onDelete)
    act(() => {
      pan.handlers.onStart?.({ absoluteX: 50, absoluteY: 100 })
      pan.handlers.onUpdate?.({ translationX: 0, translationY: 60, absoluteX: 50, absoluteY: 160 })
      pan.handlers.onEnd?.({ absoluteX: 50, absoluteY: 160 }, false)
    })
    expect(onDelete).not.toHaveBeenCalled()
  })

  // The sheet slides in for 300 ms; rects from before that hit the wrong row.
  it('measures the rows again on every move', () => {
    const measure = measureRows()
    render(
      <QuickPreviewRoot onRequestClose={() => {}} options={{ variant: 'sheet', actions: [{ title: 'Share', onPress: () => {} }] }}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    const before = measure.mock.calls.length
    act(() => menuDrag.hover(50, 120))
    act(() => menuDrag.hover(50, 121))
    expect(measure.mock.calls.length).toBe(before + 2)
  })

  // A peek without a menu, opened over a headless preview with one: the slide
  // reached the menu underneath and ran its row.
  it('never reaches the menu of another preview under the one it opened', () => {
    measureRows()
    const onDelete = jest.fn()
    render(
      <PreviewProvider>
        <QuickPreviewComponent visible onClose={() => {}} actions={[{ title: 'Delete', onPress: onDelete }]}>
          <Text>headless</Text>
        </QuickPreviewComponent>
      </PreviewProvider>
    )
    act(() => QuickPreview.present(<Text>peek without a menu</Text>))
    act(() => {
      menuDrag.hover(50, 160)
      menuDrag.release(50, 160)
    })
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('keeps the slot of the newest open preview', () => {
    const a = { hover: jest.fn(), release: jest.fn(), cancel: jest.fn() }
    const none = { hover: () => {}, release: () => {}, cancel: () => {} }
    const offA = menuDrag.set(a)
    const offNone = menuDrag.set(none)
    menuDrag.release(1, 1)
    expect(a.release).not.toHaveBeenCalled()
    offNone()
    menuDrag.release(1, 1)
    expect(a.release).toHaveBeenCalledTimes(1)
    offA()
  })
})

describe('long press distance', () => {
  // On Android the slide pan fails at the touch slop (8 dp) while the long
  // press allowed 10: a drift between the two opened a peek you couldn't slide.
  it('gives up where Android does, at 8 dp', () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    render(<PreviewProvider>{item()}</PreviewProvider>)
    expect(longPress().config.maxDist).toBe(8)
  })
})

describe('screen readers', () => {
  // VoiceOver listed a raw "activate" custom action: iOS reads every action
  // by name. Activation is onAccessibilityTap there.
  it('has no raw "activate" action on iOS, and activates through onAccessibilityTap', () => {
    const onPress = jest.fn()
    render(<PreviewProvider>{item({ onPress })}</PreviewProvider>)
    const el = screen.getByLabelText('Item')
    expect(el.props.accessibilityActions).toEqual([{ name: 'Show preview', label: 'Show preview' }])
    fireEvent(el, 'accessibilityTap')
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it("keeps Android's standard activate action", () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    render(<PreviewProvider>{item()}</PreviewProvider>)
    expect(screen.getByLabelText('Item').props.accessibilityActions).toContainEqual({ name: 'activate' })
  })

  // The README promised "Product opened"; it said "Quick preview opened".
  it("announces the item's own label", () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
    jest.useFakeTimers()
    render(<PreviewProvider>{item({ accessibilityLabel: 'Trail Runner', animateFromItem: false })}</PreviewProvider>)
    act(() => fireEvent(screen.getByLabelText('Trail Runner'), 'accessibilityAction', a11y('Show preview')))
    expect(announce).toHaveBeenCalledWith('Trail Runner opened')
  })

  // Hiding the app took TalkBack's focus off the item, and nothing gave it back.
  it('gives the item its screen-reader focus back when the preview has closed', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true)
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {})
    const onCloseEnd = jest.fn()
    jest.useFakeTimers()
    render(<PreviewProvider>{item({ animateFromItem: false, previewOptions: { onCloseEnd } })}</PreviewProvider>)
    act(() => fireEvent(screen.getAllByLabelText('Item')[0], 'accessibilityAction', a11y('Show preview')))
    act(() => QuickPreview.close())
    await act(async () => {
      jest.advanceTimersByTime(500) // the exit animation's fallback
    })
    expect(onCloseEnd).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(expect.anything(), 'focus')
  })

  // A modal with no way out for VoiceOver users when the backdrop is locked.
  it("closes on VoiceOver's escape gesture, whatever the backdrop allows", () => {
    const onClose = jest.fn()
    render(
      <QuickPreviewRoot onRequestClose={onClose} options={{ dismissOnBackdropPress: false }}>
        <Text>x</Text>
      </QuickPreviewRoot>
    )
    fireEvent(screen.UNSAFE_getByProps({ accessibilityViewIsModal: true }), 'accessibilityEscape')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('web', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'web'))

  // react-native-web logs an error for every BackHandler call.
  it("doesn't touch BackHandler", () => {
    const add = jest.spyOn(BackHandler, 'addEventListener')
    render(
      <PreviewProvider>
        <QuickPreviewComponent visible onClose={() => {}}>
          <Text>headless</Text>
        </QuickPreviewComponent>
      </PreviewProvider>
    )
    act(() => QuickPreview.present(<Text>peek</Text>))
    expect(add).not.toHaveBeenCalled()
  })

  // Keyboard users had no way to open the preview, and a disabled item was
  // announced as enabled.
  it('opens the preview on the context menu, and says when disabled', () => {
    const preventDefault = jest.fn()
    jest.useFakeTimers()
    const { rerender } = render(<PreviewProvider>{item({ animateFromItem: false })}</PreviewProvider>)
    fireEvent(screen.getByLabelText('Item'), 'contextMenu', { preventDefault })
    expect(preventDefault).toHaveBeenCalled()
    expect(screen.getByText('peek')).toBeTruthy()
    act(() => QuickPreview.close())
    rerender(<PreviewProvider>{item({ disabled: true })}</PreviewProvider>)
    expect(screen.getAllByLabelText('Item')[0].props['aria-disabled']).toBe(true)
  })
})

describe('nested providers', () => {
  // Mounted in one commit, the inner provider registered first and the outer
  // one took the static calls (e.g. a provider inside a native modal screen).
  it('sends static calls to the innermost provider, whatever the mount order', () => {
    let inner: unknown
    function Grab() {
      inner = useQuickPreview()
      return null
    }
    render(
      <PreviewProvider>
        <PreviewProvider>
          <Grab />
        </PreviewProvider>
      </PreviewProvider>
    )
    expect(QuickPreview.__unsafe_getController()).toBe(inner)
  })
})
