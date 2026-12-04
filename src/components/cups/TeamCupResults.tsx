import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import React from 'react'
import {Pressable, useColorScheme} from 'react-native'

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

export type TeamCupMatch = {
  match_id: number
  date: string | null
  status_id: number
  round: number
  stage_key: string
  stage_label: string
  bracket_side: string
  venue_name: string | null
  opponent_display: string | null
  team_frames: number | null
  opponent_frames: number | null
  outcome: 'win' | 'loss' | 'bye' | 'pending' | 'tie'
  home_team_id: number | null
  away_team_id: number | null
  home_tournament_team_id: number | null
  away_tournament_team_id: number | null
}

export type TeamCupEntry = {
  entry_id: number
  name: string
  tier: 'gold' | 'silver' | 'bronze' | 'out' | 'entered'
  headline: string
  detail: string | null
  matches: TeamCupMatch[]
}

function formatDay(date: string | null): string {
  if (!date) return 'Date TBD'
  const [y, m, d] = String(date).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return String(date).slice(0, 10)
  return `${d} ${MONTHS[m - 1] ?? ''}`
}

function tierColor(tier: TeamCupEntry['tier'], isDark: boolean): string {
  if (tier === 'gold') return isDark ? '#fbbf24' : '#b45309'
  if (tier === 'silver') return isDark ? '#e2e8f0' : '#334155'
  if (tier === 'bronze') return isDark ? '#fdba74' : '#c2410c'
  if (tier === 'out') return '#dc2626'
  return isDark ? '#f8fafc' : '#0f172a'
}

function cupShort(stageKey: string, stageLabel: string): string {
  if (stageKey === 'gold') return 'Gold'
  if (stageKey === 'silver') return 'Silver'
  if (stageKey === 'bronze') return 'Bronze'
  return stageLabel || stageKey
}

function sideNote(side: string): string | null {
  if (side === 'third_place') return '3rd place'
  return null
}

export function TeamCupResults({
  entries,
  openingId,
  onOpenMatch,
}: {
  entries: TeamCupEntry[]
  openingId?: number | null
  onOpenMatch?: (match: TeamCupMatch) => void
}) {
  const isDark = useColorScheme() === 'dark'
  if (!entries.length) return null

  const border = isDark ? '#333' : '#e2e8f0'
  const paper = isDark ? '#1f1f1f' : '#fff'

  return (
    <View style={{marginTop: 16, gap: 12}}>
      {entries.map(entry => {
        const color = tierColor(entry.tier, isDark)
        return (
          <View
            key={entry.entry_id}
            style={{
              borderRadius: 12,
              borderWidth: 1,
              borderColor: border,
              backgroundColor: paper,
              padding: 14,
            }}>
            <Text style={{fontSize: 12, fontWeight: '700', opacity: 0.55}}>
              {entry.name}
            </Text>
            <Text
              style={{
                marginTop: 2,
                fontSize: 28,
                fontWeight: '800',
                color,
              }}>
              {entry.headline}
            </Text>
            {entry.detail ? (
              <Text style={{marginTop: 2, fontSize: 13, fontWeight: '600', opacity: 0.75}}>
                {entry.detail}
              </Text>
            ) : null}
            {entry.matches.length === 0 ? (
              <Text style={{marginTop: 10, fontSize: 13, opacity: 0.6}}>
                No cup matches yet.
              </Text>
            ) : (
              <View style={{marginTop: 12}}>
                {entry.matches.map((match, index) => {
                  const canOpen =
                    match.outcome !== 'bye' &&
                    match.match_id > 0 &&
                    (!!match.home_team_id || !!match.home_tournament_team_id) &&
                    (!!match.away_team_id || !!match.away_tournament_team_id)
                  const meta = [
                    formatDay(match.date),
                    cupShort(match.stage_key, match.stage_label),
                    `R${match.round}`,
                    sideNote(match.bracket_side),
                  ]
                    .filter(Boolean)
                    .join(' · ')
                  const score =
                    match.outcome === 'bye'
                      ? ''
                      : match.outcome === 'pending'
                        ? 'Upcoming'
                        : `${match.team_frames ?? 0}–${match.opponent_frames ?? 0}`
                  return (
                    <Pressable
                      key={match.match_id || `${entry.entry_id}-${index}`}
                      disabled={!canOpen || openingId === match.match_id}
                      onPress={() => onOpenMatch?.(match)}
                      style={{
                        paddingVertical: 8,
                        borderTopWidth: index === 0 ? 0 : 1,
                        borderTopColor: border,
                      }}>
                      <Text style={{fontSize: 11, opacity: 0.55}}>{meta}</Text>
                      <View
                        style={{
                          marginTop: 2,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                        }}>
                        <Text style={{flex: 1, fontWeight: '600'}} numberOfLines={1}>
                          {match.outcome === 'bye'
                            ? 'Bye'
                            : match.opponent_display || 'TBD'}
                        </Text>
                        <Text
                          style={{
                            fontVariant: ['tabular-nums'],
                            fontWeight: '700',
                            color:
                              match.outcome === 'loss'
                                ? '#dc2626'
                                : match.outcome === 'win'
                                  ? isDark
                                    ? '#86efac'
                                    : '#15803d'
                                  : undefined,
                          }}>
                          {score}
                        </Text>
                      </View>
                      {match.venue_name ? (
                        <Text style={{marginTop: 2, fontSize: 11, opacity: 0.45}}>
                          {match.venue_name}
                        </Text>
                      ) : null}
                    </Pressable>
                  )
                })}
              </View>
            )}
          </View>
        )
      })}
    </View>
  )
}
