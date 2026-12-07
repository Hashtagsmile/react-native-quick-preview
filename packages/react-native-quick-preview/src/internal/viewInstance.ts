import type React from 'react'
import type { View } from 'react-native'

/**
 * What a ref on a `<View>` holds: something with `measure` and
 * `measureInWindow`. Written as `ComponentRef<typeof View>` rather than `View`
 * because React Native 0.80+ types `View` as a function component, not a class
 * whose instances can be measured; this form is right on old and new types.
 */
export type ViewInstance = React.ComponentRef<typeof View>
