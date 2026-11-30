import React from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
// gesture-handler's Pressable: RN's own touchables don't reliably receive taps
// inside the preview overlay (see README, "Tappable preview content").
import { Pressable } from 'react-native-gesture-handler'
import type { QuickPreviewAction, QuickPreviewMenuItem } from '../../types'
import type { Palette } from '../theme'
import { menuDrag, rowAt, type Rect } from '../menuDrag'

type Group = { title?: string; actions: QuickPreviewAction[] }

/**
 * Turn the `actions` option into sections. Consecutive plain actions form one
 * section; each group is its own section. Empty groups are dropped.
 */
export function toGroups(items: QuickPreviewMenuItem[]): Group[] {
  const groups: Group[] = []
  let loose: QuickPreviewAction[] | null = null
  for (const item of items) {
    if ('actions' in item) {
      loose = null
      if (item.actions.length > 0) groups.push({ title: item.title, actions: item.actions })
    } else {
      if (!loose) groups.push({ actions: (loose = []) })
      loose.push(item)
    }
  }
  return groups
}

// A rect measured longer ago than this is measured again before a hit test:
// the menu still moves while it fades in.
const MEASURE_TTL_MS = 120

/**
 * The context-menu rows rendered with a preview. Pressing a row closes the
 * preview first, then runs the action — so an action that navigates doesn't
 * race the dismissal. Rows can be grouped into sections, and a finger that
 * long-pressed the item can slide onto a row and lift to choose it.
 */
export function ActionMenu({
  actions,
  palette,
  onRequestClose,
  variant,
}: {
  actions: QuickPreviewMenuItem[]
  palette: Palette
  onRequestClose: () => void
  variant: 'popover' | 'sheet'
}) {
  // On web, gesture-handler starts a press on a click only when the element's
  // DOM role is 'button' (its NativeViewGestureHandler reads the attribute),
  // and its Pressable sets that role itself. 'menuitem' would replace it and
  // leave every row unclickable, so web keeps the button role.
  const itemRole = Platform.OS === 'web' ? 'button' : 'menuitem'
  const groups = toGroups(actions)
  const rows = groups.flatMap(g => g.actions)

  const run = (action: QuickPreviewAction) => {
    if (action.disabled) return
    onRequestClose()
    action.onPress()
  }

  // Press-and-slide: rows measure themselves in window coordinates, the
  // finger's position is hit-tested against them.
  const [highlighted, setHighlighted] = React.useState(-1)
  const rowRefs = React.useRef<Array<View | null>>([])
  const rects = React.useRef<Array<Rect | undefined>>([])
  const measuredAt = React.useRef(0)
  const latest = React.useRef({ rows, run })
  latest.current = { rows, run }

  React.useEffect(() => {
    const measure = () => {
      measuredAt.current = Date.now()
      rowRefs.current.forEach((ref, i) =>
        ref?.measureInWindow((x, y, width, height) => {
          rects.current[i] = { x, y, width, height }
        })
      )
    }
    const hit = (x: number, y: number) => {
      if (Date.now() - measuredAt.current > MEASURE_TTL_MS) measure()
      const i = rowAt(rects.current, x, y)
      return i >= 0 && !latest.current.rows[i]?.disabled ? i : -1
    }
    // Measure up front and once more when the entrance has settled, so even a
    // quick slide finds the rows where they are.
    measure()
    const settled = setTimeout(measure, 400)
    const unregister = menuDrag.set({
      hover: (x, y) => setHighlighted(hit(x, y)),
      release: (x, y) => {
        const i = hit(x, y)
        setHighlighted(-1)
        const action = latest.current.rows[i]
        if (action) latest.current.run(action)
      },
      cancel: () => setHighlighted(-1),
    })
    return () => {
      clearTimeout(settled)
      unregister()
    }
  }, [])

  let index = 0
  return (
    <View
      style={[
        variant === 'popover' ? styles.popoverMenu : styles.sheetMenu,
        { backgroundColor: palette.menu },
        variant === 'sheet' && { borderTopColor: palette.separator },
      ]}
      // A web "menu" must contain menuitems, and its rows are buttons there.
      accessibilityRole={Platform.OS === 'web' ? undefined : 'menu'}
    >
      {groups.map((group, g) => (
        <View key={`group-${g}`}>
          {g > 0 ? <View style={[styles.groupGap, { backgroundColor: palette.groupSeparator }]} /> : null}
          {group.title ? (
            <Text
              style={[styles.groupTitle, { color: palette.secondaryText }]}
              accessibilityRole="header"
              numberOfLines={1}
            >
              {group.title}
            </Text>
          ) : null}
          {group.actions.map((action, j) => {
            const i = index++
            // The wrapper is what gets measured: gesture-handler's Pressable
            // doesn't forward a ref on React 18.
            return (
              <View
                key={`${action.title}-${i}`}
                ref={(r: View | null) => {
                  rowRefs.current[i] = r
                }}
                collapsable={false}
              >
              <Pressable
                disabled={action.disabled}
                onPress={() => run(action)}
                accessibilityRole={itemRole}
                accessibilityLabel={action.title}
                accessibilityState={{ disabled: !!action.disabled }}
                style={({ pressed }) => [
                  styles.row,
                  (j > 0 || group.title) && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator },
                  (pressed || highlighted === i) && { backgroundColor: palette.separator },
                  action.disabled && styles.disabled,
                ]}
              >
                <Text
                  style={[styles.title, { color: action.destructive ? palette.destructive : palette.text }]}
                  numberOfLines={1}
                >
                  {action.title}
                </Text>
                {action.icon ? <View style={styles.icon}>{action.icon}</View> : null}
              </Pressable>
              </View>
            )
          })}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  popoverMenu: {
    marginTop: 10,
    minWidth: 220,
    maxWidth: 300,
    borderRadius: 14,
    overflow: 'hidden',
    elevation: 3,
  },
  sheetMenu: {
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  groupGap: { height: 8 },
  groupTitle: { fontSize: 13, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  title: { fontSize: 16, flexShrink: 1 },
  icon: { marginLeft: 12 },
  disabled: { opacity: 0.4 },
})
