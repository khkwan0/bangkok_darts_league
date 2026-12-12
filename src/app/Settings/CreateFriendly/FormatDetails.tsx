import Button from '@/components/Button'
import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import {Colors} from '@/constants/Colors'
import {parseMatchFormat, resolveFormatSubsections} from '@/lib/matchFormat'
import MCI from '@expo/vector-icons/MaterialCommunityIcons'
import {Stack, useLocalSearchParams, useRouter} from 'expo-router'
import React, {useMemo} from 'react'
import {useTranslation} from 'react-i18next'
import {ScrollView, useColorScheme, View as RNView} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

type RawSection = {
  frames?: number
  type?: string
  label?: string
  noPlayers?: number
  no_players?: number
  minPlayers?: number
  min_players?: number
  games?: number
  seriesMode?: string
  valuePerLeg?: number
  value_per_leg?: number
}

export default function FormatDetailsScreen() {
  const {t} = useTranslation()
  const router = useRouter()
  const params = useLocalSearchParams<{
    name?: string
    format?: string
    gameType?: string
  }>()
  const colorScheme = useColorScheme() ?? 'light'
  const colors = Colors[colorScheme]
  const isDark = colorScheme === 'dark'
  const insets = useSafeAreaInsets()

  const formatName = String(params.name || t('friendly_match_format'))
  const rawFormat = String(params.format || '[]')

  const parsedRule = useMemo(() => parseMatchFormat(rawFormat), [rawFormat])
  const subsections = useMemo(
    () => resolveFormatSubsections(rawFormat),
    [rawFormat],
  )
  const rawSections = useMemo<RawSection[]>(() => {
    try {
      const parsed = JSON.parse(rawFormat)
      const obj = Array.isArray(parsed) ? parsed[0] : parsed
      return Array.isArray(obj?.subsections) ? obj.subsections : []
    } catch {
      return []
    }
  }, [rawFormat])

  const totalGames = useMemo(
    () => subsections.reduce((sum, s) => sum + (s.frames || 0), 0),
    [subsections],
  )

  const borderColor = isDark ? '#334155' : '#cbd5e1'
  const cardBg = isDark ? '#1e293b' : '#f8fafc'
  const accentColor = isDark ? '#0284c7' : '#0a7ea4'

  const mode = parsedRule?.mode ?? 'full_play'
  const target = parsedRule?.target
  const modeTitle =
    mode === 'race_to'
      ? t('friendly_mode_race_to')
      : mode === 'best_of'
        ? t('friendly_mode_best_of')
        : t('friendly_mode_full_play')

  const modeDescription =
    mode === 'race_to'
      ? t('friendly_rule_race_to_desc', {target: target ?? 1})
      : mode === 'best_of'
        ? t('friendly_rule_best_of_desc', {
            target: target ?? totalGames,
            winTarget: Math.ceil((target ?? totalGames) / 2),
          })
        : t('friendly_rule_full_play_desc', {total: totalGames})

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          title: formatName,
          headerBackTitle: t('back'),
        }}
      />
      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 24,
        }}>
        <RNView
          style={{
            backgroundColor: cardBg,
            borderColor,
            borderWidth: 1,
            borderRadius: 12,
            padding: 14,
            marginBottom: 14,
          }}>
          <RNView className="mb-1.5 flex-row items-center gap-2">
            <MCI name="trophy-outline" size={20} color={accentColor} />
            <Text className="text-base font-bold">{modeTitle}</Text>
          </RNView>
          <Text className="text-sm opacity-80" style={{lineHeight: 20}}>
            {modeDescription}
          </Text>
          <RNView className="mt-3 flex-row items-center gap-2">
            <MCI name="format-list-numbered" size={18} color={colors.icon} />
            <Text className="text-sm font-semibold">
              {t('friendly_total_games', {count: totalGames})}
            </Text>
          </RNView>
        </RNView>

        <Text className="mb-2 text-base font-bold">
          {t('friendly_sections_breakdown')}
        </Text>

        {subsections.map((section, idx) => {
          const raw = rawSections[idx] ?? {}
          const label = String(raw.label || section.type || '')
          const players =
            section.noPlayers ??
            Number(raw.minPlayers ?? raw.min_players ?? raw.noPlayers ?? raw.no_players ?? 1)
          const legs = Number(raw.games ?? 1)
          const seriesMode =
            raw.seriesMode === 'race_to'
              ? t('friendly_mode_race_to')
              : t('friendly_mode_best_of')
          const valuePerLeg = section.valuePerLeg ?? 1

          return (
            <RNView
              key={`${section.type}_${idx}`}
              style={{
                backgroundColor: cardBg,
                borderColor,
                borderWidth: 1,
                borderRadius: 12,
                padding: 14,
                marginBottom: 10,
              }}>
              <RNView className="mb-2 flex-row items-center justify-between">
                <Text className="text-base font-bold">
                  {t('friendly_section_n', {n: idx + 1})}: {label}
                </Text>
                <RNView
                  style={{
                    backgroundColor: accentColor,
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                    borderRadius: 12,
                  }}>
                  <Text
                    style={{
                      color: '#fff',
                      fontSize: 12,
                      fontWeight: '700',
                    }}>
                    {section.frames}×
                  </Text>
                </RNView>
              </RNView>

              <RNView className="gap-1">
                <Text className="text-sm opacity-80">
                  • {t('friendly_games_in_section')}: {section.frames}
                </Text>
                <Text className="text-sm opacity-80">
                  • {t('friendly_players_per_side', {count: players})}
                </Text>
                {legs > 1 ? (
                  <Text className="text-sm opacity-80">
                    • {t('friendly_legs_per_game')}: {legs} ({seriesMode})
                  </Text>
                ) : null}
                {valuePerLeg > 1 ? (
                  <Text className="text-sm opacity-80">
                    • {t('friendly_points_per_game', {points: valuePerLeg})}
                  </Text>
                ) : null}
                {Array.isArray(section.frameSpecs) &&
                section.frameSpecs.length > 0 ? (
                  <RNView
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTopWidth: 1,
                      borderTopColor: borderColor,
                      gap: 3,
                    }}>
                    {section.frameSpecs.map((spec, sIdx) => (
                      <Text key={sIdx} className="text-xs opacity-80">
                        {t('friendly_game_n', {n: sIdx + 1})}:{' '}
                        {spec.label || spec.type}
                        {spec.noPlayers
                          ? ` (${spec.noPlayers}v${spec.noPlayers})`
                          : ''}
                      </Text>
                    ))}
                  </RNView>
                ) : null}
              </RNView>
            </RNView>
          )
        })}

        <RNView className="mt-2">
          <Button onPress={() => router.back()}>{t('done')}</Button>
        </RNView>
      </ScrollView>
    </View>
  )
}
