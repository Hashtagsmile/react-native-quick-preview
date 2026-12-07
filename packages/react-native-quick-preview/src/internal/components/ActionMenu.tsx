import React from 'react'
// React Native's own Pressable, not gesture-handler's: on Android that one's
// native button never receives a layout event, so it thinks it is 0x0 and
// drops every press (seen in Expo Go, SDK 54).
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import type { QuickPreviewAction, QuickPreviewMenuItem } from '../../types'
import type { Palette } from '../theme'
import { menuDrag, rowAt, type Rect } from '../menuDrag'
import type { ViewInstance } from '../viewInstance'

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
  const groups = toGroups(actions)
  const rows = groups.flatMap(g => g.actions)
  // On the web the "menu" role promises arrow-key navigation (the WAI-ARIA menu
  // pattern), which these rows don't have. There the rows are buttons, a
  // section is a named group and the container has no role. Native keeps the
  // menu semantics.
  const web = Platform.OS === 'web'

  const run = (action: QuickPreviewAction) => {
    if (action.disabled) return
    onRequestClose()
    action.onPress()
  }

  // Press-and-slide: rows measure themselves, the finger's position is
  // hit-tested against them.
  const [highlighted, setHighlighted] = React.useState(-1)
  const rowRefs = React.useRef<Array<ViewInstance | null>>([])
  const rects = React.useRef<Array<Rect | undefined>>([])
  const latest = React.useRef({ rows, run })
  latest.current = { rows, run }

  React.useEffect(() => {
    // measure()'s page coordinates are relative to the app's root view, as is
    // the finger's absolute position from gesture-handler. Not measureInWindow:
    // on Android it leaves out the status bar of an app that draws under it
    // (edge-to-edge), and every row read 24 dp above where it is.
    const measure = () => {
      rowRefs.current.forEach((ref, i) =>
        ref?.measure((_x, _y, width, height, pageX, pageY) => {
          rects.current[i] = { x: pageX, y: pageY, width, height }
        })
      )
    }
    // Every hit test measures again: the menu still moves while it comes in
    // (a sheet slides up for 300 ms). measure() answers asynchronously, so a
    // hit uses the rects of the previous finger move, a frame old at most.
    const hit = (x: number, y: number) => {
      measure()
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
      accessibilityRole={web ? undefined : 'menu'}
    >
      {groups.map((group, g) => (
        <View
          key={`group-${g}`}
          role={web && group.title ? 'group' : undefined}
          aria-label={web ? group.title : undefined}
        >
          {g > 0 ? <View style={[styles.groupGap, { backgroundColor: palette.groupSeparator }]} /> : null}
          {group.title ? (
            <Text
              style={[styles.groupTitle, { color: palette.secondaryText }]}
              // A heading natively (VoiceOver/TalkBack can jump between them).
              // On the web it would be an <h1>, and the group carries the name.
              accessibilityRole={web ? undefined : 'header'}
              numberOfLines={1}
            >
              {group.title}
            </Text>
          ) : null}
          {group.actions.map((action, j) => {
            const i = index++
            return (
              <Pressable
                key={`${action.title}-${i}`}
                ref={(r: ViewInstance | null) => {
                  rowRefs.current[i] = r
                }}
                collapsable={false}
                disabled={action.disabled}
                onPress={() => run(action)}
                accessibilityRole={web ? 'button' : 'menuitem'}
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
