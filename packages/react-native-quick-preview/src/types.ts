import type React from 'react'
import type { AccessibilityRole, StyleProp, ViewStyle } from 'react-native'

/**
 * Color scheme for the built-in chrome (container background, action menu,
 * grabber, backdrop). Your own content is never restyled.
 * - `'light'` — white containers (default, matches 2.0).
 * - `'dark'` — dark containers.
 * - `'system'` — follows the device appearance via `useColorScheme()`.
 *
 * @defaultValue `'light'`
 */
export type QuickPreviewColorScheme = 'light' | 'dark' | 'system'

/**
 * A row in the context menu shown with the preview (below the popover, or at
 * the bottom of the sheet). Pressing an action closes the preview, then calls
 * `onPress`.
 *
 * @example
 * ```tsx
 * { title: 'Share', icon: <ShareIcon />, onPress: share }
 * { title: 'Delete', destructive: true, onPress: remove }
 * ```
 */
export type QuickPreviewAction = {
  /** Row label. */
  title: string
  /** Called after the preview closes. */
  onPress: () => void
  /** Optional element rendered at the trailing edge of the row (e.g. an icon). */
  icon?: React.ReactNode
  /** Render the row in the destructive (red) style. */
  destructive?: boolean
  /** Show the row dimmed and ignore presses. */
  disabled?: boolean
}

/**
 * A section of the context menu: its rows, set apart from the rest by a wider
 * gap, with an optional heading. Plain actions next to each other form a
 * section of their own.
 *
 * @example
 * ```tsx
 * actions: [
 *   { title: 'Add to cart', onPress: add },
 *   { title: 'Share', onPress: share },
 *   { title: 'Manage', actions: [{ title: 'Not interested', destructive: true, onPress: hide }] },
 * ]
 * ```
 */
export type QuickPreviewActionGroup = {
  /** Optional heading shown above the section's rows. */
  title?: string
  /** The rows in this section. */
  actions: QuickPreviewAction[]
}

/** An entry in `actions`: a row, or a section of rows. */
export type QuickPreviewMenuItem = QuickPreviewAction | QuickPreviewActionGroup

/**
 * The on-screen rect (window coordinates, as returned by `measureInWindow`) of
 * the element the preview was opened from. When set, the popover grows out of
 * this rect instead of fading in at the center. `QuickPreviewPressable` sets it
 * for you.
 */
export type QuickPreviewOrigin = { x: number; y: number; width: number; height: number }

/**
 * How the preview is presented.
 * - `'popover'` — a centered card that scales in.
 * - `'sheet'` — a panel that slides up from the bottom and can be swiped down to dismiss.
 *
 * @defaultValue `'popover'`
 */
export type QuickPreviewVariant = 'popover' | 'sheet'

/**
 * Constrains the preview container's size.
 * - `'auto'` — size to the content (default).
 * - `number` — a maximum height in points.
 * - `{ maxHeight, maxWidth }` — explicit maximum dimensions in points.
 *
 * @defaultValue `'auto'`
 */
export type QuickPreviewSize =
  | 'auto'
  | number
  | { maxHeight?: number; maxWidth?: number }

/**
 * Options for a single presentation, passed to {@link QuickPreviewController.present}
 * (or `QuickPreview.present`, or as `previewOptions` on `QuickPreviewPressable`).
 *
 * @example
 * ```tsx
 * present(<Card />, {
 *   variant: 'sheet',
 *   size: { maxHeight: 480 },
 *   dismissOnPanDown: true,
 * })
 * ```
 */
export type QuickPreviewOptions = {
  /**
   * Centered `'popover'` or bottom `'sheet'`.
   * @defaultValue `'popover'`
   */
  variant?: QuickPreviewVariant
  /**
   * Constrain the container size. A number caps the height; an object caps
   * `maxHeight`/`maxWidth`; `'auto'` sizes to the content. The sheet is never
   * taller than the screen below the status bar, and its menu stays visible
   * when the content is cut.
   * @defaultValue `'auto'`
   */
  size?: QuickPreviewSize
  /**
   * Close the preview when the backdrop (the area outside it) is tapped. With
   * `false` the tap does nothing, and it never reaches the app behind.
   * @defaultValue `true`
   */
  dismissOnBackdropPress?: boolean
  /**
   * Close the preview when it is swiped down. Applies to the `'sheet'` variant
   * only. With `false` the sheet doesn't move at all.
   * @defaultValue `true`
   */
  dismissOnPanDown?: boolean
  /**
   * Context-menu actions rendered with the preview — below the popover card,
   * or at the bottom of the sheet. Works identically on iOS and Android.
   * Group rows into sections with `{ title?, actions: [...] }`.
   */
  actions?: QuickPreviewMenuItem[]
  /**
   * Grow the popover out of this rect (window coordinates). Set automatically
   * by `QuickPreviewPressable`; pass it yourself when presenting imperatively
   * from a measured view. Ignored by the `'sheet'` variant.
   */
  origin?: QuickPreviewOrigin
  /**
   * Color scheme for the built-in container, menu and backdrop.
   * @defaultValue `'light'`
   */
  colorScheme?: QuickPreviewColorScheme
  /**
   * Extra style for the preview container (the popover card or the sheet) —
   * e.g. `backgroundColor`, `borderRadius`, `boxShadow`. The container clips
   * its content, which hides the older `shadow*` props on iOS: use `boxShadow`.
   * On the sheet, set `borderTopLeftRadius`/`borderTopRightRadius` and
   * `paddingTop`/`paddingBottom` rather than the shorthands.
   */
  containerStyle?: StyleProp<ViewStyle>
  /**
   * Backdrop color behind the preview.
   * @defaultValue `'rgba(0,0,0,0.5)'` (light), `'rgba(0,0,0,0.6)'` (dark)
   */
  backdropColor?: string
  /**
   * Render a custom backdrop instead of the solid color — e.g. a blur:
   * `renderBackdrop: () => <BlurView intensity={40} style={StyleSheet.absoluteFill} />`.
   * It's rendered full-screen under the preview and fades in; backdrop-press
   * dismissal still works on top of it.
   */
  renderBackdrop?: () => React.ReactNode
  /**
   * Accessibility label of the preview container. `present()` also uses it in
   * the announcement when the preview opens ("Product opened").
   */
  accessibilityLabel?: string
  /**
   * Role of the preview container. Web screen readers use it; on iOS and
   * Android the container isn't a focusable element, so it isn't read out.
   */
  accessibilityRole?: AccessibilityRole
  /** Called on the JS thread when the open animation starts. */
  onOpenStart?: () => void
  /** Called when the open animation finishes: the card or sheet has fully arrived. */
  onOpenEnd?: () => void
  /** Called when the close animation starts. */
  onCloseStart?: () => void
  /** Called when the close animation finishes and the preview is unmounted. */
  onCloseEnd?: () => void
}

/**
 * The words screen readers hear from the library's own parts. Pass the ones you
 * translate as `labels` on `PreviewProvider`; the rest keep their English
 * default. A nested provider uses its parent's labels unless it sets its own.
 *
 * @example
 * ```tsx
 * <PreviewProvider
 *   labels={{
 *     preview: 'Förhandsvisning',
 *     opened: name => `${name} öppnad`,
 *     closed: 'Förhandsvisning stängd',
 *     closePreview: 'Stäng förhandsvisning',
 *     showPreview: 'Visa förhandsvisning',
 *   }}
 * >
 * ```
 */
export type QuickPreviewLabels = {
  /**
   * Name of a preview that has no `accessibilityLabel` of its own.
   * @defaultValue `'Quick preview'`
   */
  preview: string
  /**
   * Announced when a preview opens, given its name (its `accessibilityLabel`,
   * or `preview`).
   * @defaultValue `` name => `${name} opened` ``
   */
  opened: (name: string) => string
  /**
   * Announced when a preview closes.
   * @defaultValue `'Quick preview closed'`
   */
  closed: string
  /**
   * The backdrop's button that closes the preview.
   * @defaultValue `'Close preview'`
   */
  closePreview: string
  /**
   * The screen-reader action on `QuickPreviewPressable` that opens its preview.
   * Its `accessibilityPreviewLabel` prop overrides it per item.
   * @defaultValue `'Show preview'`
   */
  showPreview: string
}

/**
 * The imperative controller returned by {@link useQuickPreview} and exposed as the
 * static `QuickPreview` handle. Use it to open, update, and close previews.
 */
export type QuickPreviewController = {
  /**
   * Present `node` as the preview. Calling this while a preview is already open
   * replaces its content and options.
   * @param node - the React element to show inside the preview.
   * @param opts - presentation options ({@link QuickPreviewOptions}).
   */
  present: (node: React.ReactNode, opts?: Partial<QuickPreviewOptions>) => void
  /** Dismiss the current preview. No-op if nothing is open. */
  close: () => void
  /** Merge new options into the currently open preview (e.g. switch `variant`). */
  update: (opts: Partial<QuickPreviewOptions>) => void
  /** Whether a preview is currently open. */
  isOpen: () => boolean
}
