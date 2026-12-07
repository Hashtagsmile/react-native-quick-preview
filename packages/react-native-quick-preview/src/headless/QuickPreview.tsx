import React from 'react'
import { BackHandler, Platform } from 'react-native'
import type { QuickPreviewOptions } from '../types'
import { QuickPreviewRoot } from '../internal/QuickPreviewRoot'
import { OverlayPortal } from '../internal/Overlay'
import { QuickPreviewDefaultsContext } from '../context'

/**
 * Props for the controlled, headless `QuickPreviewComponent`. Extends
 * {@link QuickPreviewOptions} (so `variant`, `size`, `dismissOn*`, and the
 * lifecycle callbacks are all accepted).
 */
export type HeadlessQuickPreviewProps = {
  /** Whether the preview is shown. You own this state. */
  visible: boolean
  /** Called when the preview requests to close (backdrop press, swipe, back button). */
  onClose: () => void
  /**
   * Render into the `PreviewProvider` overlay above the app. Disable to render
   * in place (e.g. inside your own full-screen overlay).
   * @defaultValue `true`
   */
  portal?: boolean
} & Partial<QuickPreviewOptions> & {
  /** The preview content. */
  children: React.ReactNode
}

/**
 * A controlled, headless preview component — you own the `visible` state. Useful
 * when you prefer a declarative component over the imperative
 * {@link useQuickPreview} hook or the static `QuickPreview` handle.
 *
 * Exported as `QuickPreviewComponent`.
 *
 * @example
 * ```tsx
 * const [visible, setVisible] = useState(false)
 * <QuickPreviewComponent visible={visible} onClose={() => setVisible(false)} variant="sheet">
 *   <Card />
 * </QuickPreviewComponent>
 * ```
 */
export function QuickPreview({
  visible,
  onClose,
  portal = true,
  children,
  ...opts
}: HeadlessQuickPreviewProps) {
  const defaults = React.useContext(QuickPreviewDefaultsContext)
  const onCloseRef = React.useRef(onClose)
  onCloseRef.current = onClose

  // Android back asks to close it, as it does for present(). Subscribed while
  // visible, so it's the newest listener and runs before any navigator's.
  React.useEffect(() => {
    if (!visible || Platform.OS !== 'android') return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCloseRef.current()
      return true
    })
    return () => sub.remove()
  }, [visible])

  // So does Escape on the web.
  React.useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return
    const onKey = (e: { key: string }) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [visible])

  if (!visible) return null
  const node = (
    <QuickPreviewRoot options={defaults ? { ...defaults, ...opts } : opts} onRequestClose={onClose}>
      {children}
    </QuickPreviewRoot>
  )
  return portal ? <OverlayPortal>{node}</OverlayPortal> : node
}
