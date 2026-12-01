/**
 * Press-and-slide selection: the finger that long-pressed an item stays down,
 * slides onto a menu row and lifts to run it, as in the native context menu.
 *
 * The finger's gesture belongs to the pressed item (QuickPreviewPressable),
 * while the rows render in the overlay (ActionMenu). Every open preview
 * registers here, a menu or a "no menu" placeholder, and the gesture reports the
 * finger's position (relative to the app's root view) to the newest one: the
 * preview that finger just opened. A peek without a menu therefore never reaches
 * the menu of another preview that happens to be open underneath it.
 */

export type Rect = { x: number; y: number; width: number; height: number }

export type MenuDragTarget = {
  /** Highlight the row under the point, or none. */
  hover: (x: number, y: number) => void
  /** Run the row under the point, if any. */
  release: (x: number, y: number) => void
  /** The finger left without choosing: clear the highlight. */
  cancel: () => void
}

/** The target of a preview that has no menu: a slide over it chooses nothing. */
export const NO_MENU: MenuDragTarget = { hover: () => {}, release: () => {}, cancel: () => {} }

// Oldest first. The last entry is the newest open preview.
const targets: MenuDragTarget[] = []
const top = () => targets[targets.length - 1]

export const menuDrag = {
  /** Register an open preview's target. Returns its unregister function. */
  set(t: MenuDragTarget) {
    targets.push(t)
    return () => {
      const i = targets.lastIndexOf(t)
      if (i >= 0) targets.splice(i, 1)
    }
  },
  hover(x: number, y: number) {
    top()?.hover(x, y)
  },
  release(x: number, y: number) {
    top()?.release(x, y)
  },
  cancel() {
    top()?.cancel()
  },
}

/** Index of the rect containing the point, or -1. */
export function rowAt(rects: ReadonlyArray<Rect | undefined>, x: number, y: number): number {
  return rects.findIndex(
    r => !!r && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height
  )
}
