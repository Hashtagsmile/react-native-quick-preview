/**
 * Press-and-slide selection: the finger that long-pressed an item stays down,
 * slides onto a menu row and lifts to run it, as in the native context menu.
 *
 * The finger's gesture belongs to the pressed item (QuickPreviewPressable),
 * while the rows render in the overlay (ActionMenu). Only one preview is open
 * at a time, so the open menu registers itself here and the gesture reports
 * the finger's position to it, relative to the app's root view.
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

let target: MenuDragTarget | null = null

export const menuDrag = {
  /** Register the open menu. Returns its unregister function. */
  set(t: MenuDragTarget) {
    target = t
    return () => {
      if (target === t) target = null
    }
  },
  hover(x: number, y: number) {
    target?.hover(x, y)
  },
  release(x: number, y: number) {
    target?.release(x, y)
  },
  cancel() {
    target?.cancel()
  },
}

/** Index of the rect containing the point, or -1. */
export function rowAt(rects: ReadonlyArray<Rect | undefined>, x: number, y: number): number {
  return rects.findIndex(
    r => !!r && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height
  )
}
