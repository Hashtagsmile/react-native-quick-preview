import React from 'react'
import { View, Text, Image, StyleSheet } from 'react-native'
import type { Item } from '../data/examples'
import { colors, spacing } from '../theme'

// Directory peek: avatar, name, role and bio. Message / Call are the peek's menu
// (`actions` in people.tsx): buttons inside a peek that opens on a tap would be
// out of a screen reader's reach.
export function PersonPreview({ item }: { item: Item }) {
  return (
    <View style={styles.card}>
      {!!item.image && <Image source={{ uri: item.image }} style={styles.avatar} />}
      <Text style={styles.name}>{item.title}</Text>
      {!!item.subtitle && <Text style={styles.role}>{item.subtitle}</Text>}
      {!!item.description && (
        <Text style={styles.bio} numberOfLines={2}>
          {item.description}
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', backgroundColor: colors.surface, alignItems: 'center', padding: spacing.xl },
  avatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.tileBg },
  name: { fontSize: 19, fontWeight: '800', color: colors.text, marginTop: spacing.md },
  role: { fontSize: 14, color: colors.accent, fontWeight: '600', marginTop: 2 },
  bio: { fontSize: 14, color: colors.textMuted, textAlign: 'center', lineHeight: 20, marginTop: spacing.sm },
})
