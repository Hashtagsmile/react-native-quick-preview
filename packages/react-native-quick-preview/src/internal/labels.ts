import React from 'react'
import type { QuickPreviewLabels } from '../types'

export const DEFAULT_LABELS: QuickPreviewLabels = {
  preview: 'Quick preview',
  opened: name => `${name} opened`,
  closed: 'Quick preview closed',
  closePreview: 'Close preview',
  showPreview: 'Show preview',
}

/**
 * The labels in effect at this point: the nearest `PreviewProvider`'s, merged
 * over its parent's, or the English defaults with no provider above.
 */
export const QuickPreviewLabelsContext = React.createContext<QuickPreviewLabels>(DEFAULT_LABELS)

/**
 * `own` over `parent`, key by key. A key set to `undefined` (a translation that
 * hasn't loaded) keeps the parent's text rather than leaving none.
 */
export function mergeLabels(
  parent: QuickPreviewLabels,
  own: Partial<QuickPreviewLabels> | undefined
): QuickPreviewLabels {
  if (!own) return parent
  const merged = { ...parent }
  for (const key of Object.keys(own) as Array<keyof QuickPreviewLabels>) {
    if (own[key] !== undefined) (merged as Record<string, unknown>)[key] = own[key]
  }
  return merged
}

export function useLabels(): QuickPreviewLabels {
  return React.useContext(QuickPreviewLabelsContext)
}
