import React from 'react'
import type { ScrollViewProps } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'

/**
 * A `ScrollView` for scrollable preview content. Use it instead of React
 * Native's: a drag that starts on it scrolls it, and the sheet is swiped down
 * by its other parts. With React Native's own `ScrollView`, on Android a
 * downward drag goes to the sheet's swipe instead of scrolling the content
 * back up. It is gesture-handler's `ScrollView`, which takes part in the same
 * gesture arbitration as the sheet. Accepts all `ScrollViewProps`.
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
