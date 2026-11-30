import React from 'react'
import { ScrollView, ScrollViewProps } from 'react-native'

/**
 * A `ScrollView` for scrollable preview content: React Native's `ScrollView`
 * with `nestedScrollEnabled`. The sheet never grows taller than the screen,
 * so long content scrolls inside it. Accepts all `ScrollViewProps`.
 *
 * @example
 * ```tsx
 * present(
 *   <QuickPreviewScrollView>
 *     <LongArticle />
 *   </QuickPreviewScrollView>,
 *   { variant: 'sheet', size: { maxHeight: 520 } }
 * )
 * ```
 */
export function QuickPreviewScrollView(props: ScrollViewProps) {
  return <ScrollView nestedScrollEnabled {...props} />
}
