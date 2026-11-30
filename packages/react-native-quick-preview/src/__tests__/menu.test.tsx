// Menu sections, and press-and-slide selection.
import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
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

const mockGestures: unknown[] = []
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children, gesture }: { children: React.ReactNode; gesture: unknown }) => {
    mockGestures.push(gesture)
    return children
  },
}))

import { QuickPreviewRoot } from '../internal/QuickPreviewRoot'
import { toGroups } from '../internal/components/ActionMenu'
import { menuDrag, rowAt } from '../internal/menuDrag'
import { PreviewProvider } from '../context'
import { QuickPreview } from '../QuickPreviewAPI'
import { QuickPreviewPressable } from '../addons/QuickPreviewPressable'
import type { QuickPreviewMenuItem } from '../types'

const noop = () => {}

describe('sections', () => {
  it('groups consecutive plain actions, keeps groups, drops empty ones', () => {
    const a = { title: 'A', onPress: noop }
    const b = { title: 'B', onPress: noop }
    const c = { title: 'C', onPress: noop }
    expect(toGroups([a, b, { title: 'More', actions: [c] }, { actions: [] }, a])).toEqual([
      { actions: [a, b] },
      { title: 'More', actions: [c] },
      { actions: [a] },
    ])
  })

  it('renders section titles as headers and every row stays pressable', () => {
    const onClose = jest.fn()
    const share = jest.fn()
    const hide = jest.fn()
    render(
      <QuickPreviewRoot
        onRequestClose={onClose}
        options={{
          actions: [
            { title: 'Share', onPress: share },
            { title: 'Manage', actions: [{ title: 'Hide', destructive: true, onPress: hide }] },
          ],
        }}
      >
        <Text>card</Text>
      </QuickPreviewRoot>
    )
    expect(screen.getByRole('header', { name: 'Manage' })).toBeTruthy()
    fireEvent.press(screen.getByLabelText('Hide'))
    expect(hide).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.press(screen.getByLabelText('Share'))
    expect(share).toHaveBeenCalledTimes(1)
  })
})

describe('rowAt', () => {
  const rects = [
    { x: 0, y: 100, width: 200, height: 44 },
    undefined,
    { x: 0, y: 200, width: 200, height: 44 },
  ]
  it('finds the row under the point, skipping unmeasured rows', () => {
    expect(rowAt(rects, 10, 120)).toBe(0)
    expect(rowAt(rects, 10, 220)).toBe(2)
    expect(rowAt(rects, 10, 170)).toBe(-1)
    expect(rowAt(rects, 300, 120)).toBe(-1)
  })
})

describe('press and slide', () => {
  // Rows are measured in window coordinates. The test host can't lay out, so
  // each row wrapper reports a rect by the label of the row inside it.
  const ROWS: Record<string, number> = { Share: 100, Hide: 150, Locked: 200 }
  let measure: jest.SpyInstance
  beforeEach(() => {
    mockGestures.length = 0
    measure = jest
      .spyOn(View.prototype as unknown as { measureInWindow: (cb: (...n: number[]) => void) => void }, 'measureInWindow')
      .mockImplementation(function (this: { props: { children?: { props?: { accessibilityLabel?: string } } } }, cb) {
        const y = ROWS[this.props.children?.props?.accessibilityLabel ?? '']
        if (y != null) cb(0, y, 200, 44)
      })
  })
  afterEach(() => measure.mockRestore())

  function openMenu(actions: QuickPreviewMenuItem[]) {
    const onClose = jest.fn()
    render(
      <QuickPreviewRoot onRequestClose={onClose} options={{ actions }}>
        <Text>card</Text>
      </QuickPreviewRoot>
    )
    return onClose
  }

  it('highlights the row under the finger and runs it on release', () => {
    const share = jest.fn()
    const hide = jest.fn()
    const onClose = openMenu([
      { title: 'Share', onPress: share },
      { title: 'Hide', onPress: hide },
    ])
    act(() => menuDrag.hover(50, 160))
    const bg = StyleSheet.flatten(screen.getByLabelText('Hide').props.style).backgroundColor
    expect(bg).toBeTruthy()
    act(() => menuDrag.release(50, 160))
    expect(hide).toHaveBeenCalledTimes(1)
    expect(share).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does nothing on release over a disabled row or outside the menu', () => {
    const locked = jest.fn()
    const onClose = openMenu([{ title: 'Locked', disabled: true, onPress: locked }])
    act(() => menuDrag.release(50, 210))
    act(() => menuDrag.release(50, 600))
    expect(locked).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('is a no-op with no menu open', () => {
    expect(() => menuDrag.release(50, 160)).not.toThrow()
  })

  it("never picks a row when the finger lifts where it was (the peek may open under it)", () => {
    const share = jest.fn()
    render(
      <PreviewProvider>
        <QuickPreviewPressable
          accessibilityLabel="Item"
          renderPreview={() => <Text>peek</Text>}
          actions={[{ title: 'Share', onPress: share }]}
        >
          <Text>item</Text>
        </QuickPreviewPressable>
      </PreviewProvider>
    )
    act(() => QuickPreview.present(<Text>peek</Text>, { actions: [{ title: 'Share', onPress: share }] }))
    type Pan = { config: Record<string, unknown>; handlers: Record<string, (e?: object) => void> }
    const flat: Pan[] = []
    const walk = (g: Pan & { gestures?: Pan[] }) => (g.gestures ? g.gestures.forEach(walk) : flat.push(g))
    mockGestures.forEach(g => walk(g as Pan))
    const pan = flat.find(g => 'activateAfterLongPress' in g.config)!
    expect(pan.config.activateAfterLongPress).toBe(350)

    // Still over the row, but the finger barely moved: lifting chooses nothing.
    act(() => {
      pan.handlers.onStart?.()
      pan.handlers.onUpdate?.({ translationX: 2, translationY: 3, absoluteX: 50, absoluteY: 110 })
      pan.handlers.onEnd?.({ absoluteX: 50, absoluteY: 110 })
    })
    expect(share).not.toHaveBeenCalled()

    // A real slide onto the row and a release on it chooses it.
    act(() => {
      pan.handlers.onStart?.()
      pan.handlers.onUpdate?.({ translationX: 0, translationY: 40, absoluteX: 50, absoluteY: 110 })
      pan.handlers.onEnd?.({ absoluteX: 50, absoluteY: 110 })
    })
    expect(share).toHaveBeenCalledTimes(1)
  })
})
