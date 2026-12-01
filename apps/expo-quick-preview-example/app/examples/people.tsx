// People — a team directory. Long-press a person to peek their profile, with
// Message / Call in the peek's menu; tap the peek to open the full profile.
import React from 'react'
import { View, Text, StyleSheet, ScrollView, Image, Alert } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { QuickPreviewPressable } from 'react-native-quick-preview'
import { profiles } from '../../data/examples'
import { PersonPreview } from '../../components/PersonPreview'
import { ExampleHeader } from '../../components/ExampleHeader'
import { colors, spacing } from '../../theme'

export default function People() {
  const router = useRouter()

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ExampleHeader title="Team" hint="Long-press a person" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {profiles.map((person) => {
          const open = () => router.push({ pathname: '/detail', params: { id: person.id } })
          return (
            <QuickPreviewPressable
              key={person.id}
              onPress={open}
              renderPreview={() => <PersonPreview item={person} />}
              onPreviewPress={open}
              actions={[
                {
                  title: 'Message',
                  icon: <Ionicons name="chatbubble" size={18} color={colors.accent} />,
                  onPress: () => Alert.alert('Message', person.title),
                },
                {
                  title: 'Call',
                  icon: <Ionicons name="call" size={18} color={colors.accent} />,
                  onPress: () => Alert.alert('Call', person.title),
                },
              ]}
              previewOptions={{ variant: 'popover', accessibilityLabel: `Preview ${person.title}` }}
              onLongPressStart={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)}
              style={styles.row}
              testID={`person-${person.id}`}
            >
              {!!person.image && <Image source={{ uri: person.image }} style={styles.avatar} />}
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={1}>
                  {person.title}
                </Text>
                <Text style={styles.role} numberOfLines={1}>
                  {person.subtitle}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#c7c7cc" />
            </QuickPreviewPressable>
          )
        })}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.tileBg },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  role: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
})
