import {useStatsScope, type StatsScope} from '@/context/StatsScopeContext'
import {ThemedText as Text} from '@/components/ThemedText'
import {useIsFocused, useTheme} from 'expo-router/react-navigation'
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Pressable, ScrollView, View} from 'react-native'

const OPTIONS: {id: StatsScope; labelKey: string}[] = [
  {id: 'league', labelKey: 'stats_scope_league'},
  {id: 'cup', labelKey: 'stats_scope_cup'},
  {id: 'both', labelKey: 'stats_scope_both'},
  {id: 'friendlies', labelKey: 'stats_scope_friendlies'},
]

export default function StatsScopeChips({
  hideBoth = false,
  showFriendlies = false,
}: {
  hideBoth?: boolean
  showFriendlies?: boolean
} = {}) {
  const {scope, setScope} = useStatsScope()
  const isFocused = useIsFocused()
  const {colors} = useTheme()
  const {t} = useTranslation()
  const options = OPTIONS.filter(opt => {
    if (hideBoth && opt.id === 'both') return false
    if (!showFriendlies && opt.id === 'friendlies') return false
    return true
  })

  // League standings stays mounted under internal stats and shares this scope.
  // Only pull "both" or "friendlies" back to league while that screen is on screen.
  React.useEffect(() => {
    if (!isFocused) return
    if (hideBoth && scope === 'both') {
      setScope('league')
    } else if (!showFriendlies && scope === 'friendlies') {
      setScope('league')
    }
  }, [hideBoth, showFriendlies, isFocused, scope, setScope])

  return (
    <View className="mb-3">
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {options.map(opt => {
          const active = scope === opt.id
          return (
            <Pressable
              key={opt.id}
              onPress={() => setScope(opt.id)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 16,
                marginRight: 8,
                backgroundColor: active ? colors.primary : colors.background,
                borderWidth: 1,
                borderColor: active ? colors.primary : '#8884',
              }}>
              <Text
                style={{
                  color: active ? '#fff' : colors.text,
                  fontWeight: active ? '700' : '500',
                  fontSize: 13,
                }}>
                {t(opt.labelKey)}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}
