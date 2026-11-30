import React from 'react'
import { BackHandler } from 'react-native'
import { QuickPreviewOptions } from '../types'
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
    if (!visible) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCloseRef.current()
      return true
    })
    return () => sub.remove()
  }, [visible])

  if (!visible) return null
  const node = (
    <QuickPreviewRoot options={defaults ? { ...defaults, ...opts } : opts} onRequestClose={onClose}>
      {children}
    </QuickPreviewRoot>
  )
  return portal ? <OverlayPortal>{node}</OverlayPortal> : node
}
