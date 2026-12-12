/* eslint-disable react-hooks/exhaustive-deps */
import StatsDoubles from '@/components/PlayerStatistics/StatsDoubles'
import StatsMatchPerformance from '@/components/PlayerStatistics/StatsMatchPerformance'
import {
  EmptyNote,
  formatWinLabel,
  SectionTitle,
  Surface,
  useStatColors,
  WinRateBar,
  winRateColor,
  winRatePercent,
} from '@/components/PlayerStatistics/statUi'
import PlayerAchievementsList from '@/components/PlayerAchievementsList'
import StatsScopeChips from '@/components/Statistics/StatsScopeChips'
import {StickyChipRow, teamChipLabel} from '@/components/StickyChipRow'
import {ExpandablePlayerPhoto} from '@/components/ExpandablePlayerPhoto'
import config from '@/config'
import {useLeagueContext} from '@/context/LeagueContext'
import {useStatsScope} from '@/context/StatsScopeContext'
import {useAccount} from '@/hooks/useAccount'
import {useAchievements} from '@/hooks/useAchievements'
import {useLeague} from '@/hooks/useLeague'
import {useLeagueSeasonSelection} from '@/hooks/useLeagueSeasonSelection'
import {useSeason} from '@/hooks/useSeason'
import {useTabListContentContainerStyle} from '@/hooks/useTabListContentContainerStyle'
import type {PlayerAchievements} from '@/types/achievements'
import Ionicons from '@expo/vector-icons/Ionicons'
import MCI from '@expo/vector-icons/MaterialCommunityIcons'
import {useRouter} from 'expo-router'
import {
  PANEL_I18N_KEY,
  PANEL_STATS_KEY,
  resolveHomePanels,
  type HomePanelId,
} from '@/lib/homePanels'
import React, {useMemo, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text as RNText,
  View as RNView,
} from 'react-native'

interface PlayerInfo {
  player_id: number
  name?: string
  firstname?: string
  lastname?: string
  nationality?: {en?: string; th?: string}
  flag?: string
  profile_picture?: string
  gender?: string
  pic?: string | null
  teams?: string[]
}

type SeasonTeam = {
  id: number
  name?: string
  short_name?: string
  season_id?: number
  season_name?: string
  season_short_name?: string | null
}

type StatBucket = {
  played: number
  won: number
  winp: number | string
  tons?: number
  heavyTons?: number
  closes?: number
  legs?: number
}

function dartsTallyLine(
  t: (key: string) => string,
  bucket: StatBucket,
): string {
  const parts = [
    `${t('played')} ${bucket.played}`,
    `${t('won')} ${bucket.won}`,
  ]
  const legs = Number(bucket.legs) || 0
  const tons = Number(bucket.tons) || 0
  const heavyTons = Number(bucket.heavyTons) || 0
  const closes = Number(bucket.closes) || 0
  if (legs > 0) parts.push(`${t('legs')} ${legs}`)
  if (tons > 0) parts.push(`${t('tons')} ${tons}`)
  if (heavyTons > 0) parts.push(`${t('heavy_tons')} ${heavyTons}`)
  if (closes > 0) parts.push(`${t('closes')} ${closes}`)
  return parts.join('  ·  ')
}

export default function PlayerStatistics({
  playerInfo,
  path,
}: {
  playerInfo: PlayerInfo
  path: string | undefined
}) {
  const season = useSeason()
  const league = useLeague()
  const account = useAccount()
  const router = useRouter()
  const {state} = useLeagueContext()
  const {scope} = useStatsScope()
  const {seasons, seasonId, setSeasonId, selectedSeason, pastSeasonId} =
    useLeagueSeasonSelection()
  const [stats, setStats] = useState<any>(null)
  const [doublesStats, setDoublesStats] = useState<any>(null)
  const [matchPerformance, setMatchPerformance] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [openingChat, setOpeningChat] = useState(false)
  const [isDoubleStatsLoading, setIsDoubleStatsLoading] = useState(false)
  const [isMatchPerformanceLoading, setIsMatchPerformanceLoading] =
    useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [achievements, setAchievements] = useState<PlayerAchievements | null>(
    null,
  )
  const [seasonTeams, setSeasonTeams] = useState<SeasonTeam[]>([])
  const [allSeasons, setAllSeasons] = useState(false)
  const [teamFilter, setTeamFilter] = useState<number | null>(null)
  const [frameTeams, setFrameTeams] = useState<SeasonTeam[]>([])
  const {getPlayerAchievements} = useAchievements()
  const {t, i18n} = useTranslation()
  const colors = useStatColors()
  const listContentStyle = useTabListContentContainerStyle({
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  })

  const homePanels = useMemo(
    () =>
      resolveHomePanels(
        state.homePanelsStored ?? state.homePanels,
        state.user?.preferences?.home_panels,
        state.sport === 'darts' ? 'darts' : 'pool',
      ) as HomePanelId[],
    [
      state.homePanelsStored,
      state.homePanels,
      state.user?.preferences?.home_panels,
      state.sport,
    ],
  )

  const onRefresh = React.useCallback(async () => {
    setIsRefreshing(true)
  }, [playerInfo.player_id])

  async function GetStats() {
    try {
      const res = await season.GetPlayerStats(
        playerInfo.player_id,
        allSeasons ? 'all' : pastSeasonId,
        allSeasons ? teamFilter : null,
      )
      return res
    } catch (e) {
      console.log(e)
      throw new Error(e as string)
    }
  }

  async function GetDoublesStats() {
    try {
      const res = await season.GetDoublesStats(
        playerInfo.player_id,
        allSeasons ? 'all' : pastSeasonId,
        allSeasons ? teamFilter : null,
      )
      return res
    } catch (e) {
      console.log(e)
      throw new Error(e as string)
    }
  }

  async function GetMatchPerformance() {
    try {
      const res = await season.GetMatchPerformance(
        playerInfo.player_id,
        allSeasons ? 'all' : pastSeasonId,
        allSeasons ? teamFilter : null,
      )
      return res
    } catch (e) {
      console.log(e)
      throw new Error(e as string)
    }
  }

  React.useEffect(() => {
    ;(async () => {
      try {
        setIsLoading(true)
        const res = await GetStats()
        setStats(res)
      } catch (e) {
        console.log(e)
      } finally {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    })()
  }, [playerInfo.player_id, isRefreshing, pastSeasonId, scope, allSeasons, teamFilter])

  React.useEffect(() => {
    ;(async () => {
      try {
        setIsDoubleStatsLoading(true)
        const res = await GetDoublesStats()
        setDoublesStats(res)
      } catch (e) {
        console.log(e)
      } finally {
        setIsDoubleStatsLoading(false)
        setIsRefreshing(false)
      }
    })()
  }, [playerInfo.player_id, isRefreshing, pastSeasonId, scope, allSeasons, teamFilter])

  React.useEffect(() => {
    ;(async () => {
      try {
        setIsMatchPerformanceLoading(true)
        const res = await GetMatchPerformance()
        setMatchPerformance(res)
      } catch (e) {
        console.log(e)
      } finally {
        setIsMatchPerformanceLoading(false)
        setIsRefreshing(false)
      }
    })()
  }, [playerInfo.player_id, isRefreshing, pastSeasonId, scope, allSeasons, teamFilter])

  React.useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!playerInfo.player_id) {
        setAchievements(null)
        return
      }
      try {
        const res = await getPlayerAchievements(playerInfo.player_id)
        if (!cancelled) setAchievements(res)
      } catch (e) {
        console.log(e)
        if (!cancelled) setAchievements(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [playerInfo.player_id, getPlayerAchievements, isRefreshing])

  React.useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!playerInfo.player_id || seasonId == null || allSeasons) {
        setSeasonTeams([])
        return
      }
      const rows = await league.GetPlayerTeamsForSeason(
        playerInfo.player_id,
        seasonId,
      )
      if (cancelled) return
      const teams = (Array.isArray(rows) ? rows : [])
        .map((team: SeasonTeam) => ({
          id: Number(team.id),
          name: team.name ? String(team.name) : undefined,
          short_name: team.short_name ? String(team.short_name) : undefined,
        }))
        .filter(team => Number.isFinite(team.id) && team.id > 0)
      setSeasonTeams(teams)
    })()
    return () => {
      cancelled = true
    }
  }, [playerInfo.player_id, seasonId, allSeasons])

  React.useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!playerInfo.player_id || !allSeasons) {
        if (!allSeasons) setFrameTeams([])
        return
      }
      const rows = await league.GetPlayerTeamsForSeason(
        playerInfo.player_id,
        'all',
      )
      if (cancelled) return
      const teams = (Array.isArray(rows) ? rows : [])
        .map((team: SeasonTeam) => ({
          id: Number(team.id),
          name: team.name ? String(team.name) : undefined,
          short_name: team.short_name ? String(team.short_name) : undefined,
          season_name: team.season_name,
          season_short_name: team.season_short_name,
        }))
        .filter(team => Number.isFinite(team.id) && team.id > 0)
      setFrameTeams(teams)
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerInfo.player_id, allSeasons, scope])

  const nationalityName =
    (i18n.language?.startsWith('th')
      ? playerInfo.nationality?.th
      : playerInfo.nationality?.en) ||
    playerInfo.nationality?.en ||
    ''
  const nationLine = [playerInfo.flag, nationalityName].filter(Boolean).join(' ')
  const avatarUri = `${config.profileUrl}${
    playerInfo.pic ||
    (playerInfo.gender === 'Female'
      ? 'default_female.png'
      : 'default_male.png')
  }`

  const seasonRows = useMemo(() => {
    if (!stats) return []
    return homePanels
      .map(panelId => {
        const statsKey = PANEL_STATS_KEY[panelId]
        const bucket = stats[statsKey] as StatBucket | undefined
        if (!bucket || bucket.played <= 0) return null
        return {
          key: statsKey,
          label: t(PANEL_I18N_KEY[panelId], {defaultValue: statsKey}),
          bucket,
        }
      })
      .filter((row): row is NonNullable<typeof row> => row != null)
  }, [stats, homePanels, t])

  const total = stats?.Total as StatBucket | undefined
  const myId = Number(state.user?.id) || 0
  const canMessage =
    myId > 0 && Number(playerInfo.player_id) > 0 && Number(playerInfo.player_id) !== myId

  async function openChat() {
    if (!canMessage || openingChat) return
    setOpeningChat(true)
    try {
      const res = await account.EnsureDirectConversation(playerInfo.player_id)
      const conversationId = Number(res?.data?.id)
      if (res?.status !== 'ok' || !(conversationId > 0)) {
        Alert.alert(t('error'), t('message_send_failed', {defaultValue: 'Could not open chat'}))
        return
      }
      router.push('/messages' as any)
      setTimeout(() => {
        router.push(`/messages/c/${conversationId}` as any)
      }, 200)
    } catch (error) {
      console.error(error)
      Alert.alert(t('error'), t('message_send_failed', {defaultValue: 'Could not open chat'}))
    } finally {
      setOpeningChat(false)
    }
  }

  return (
    <ScrollView
      contentContainerStyle={listContentStyle}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={onRefresh}
          progressBackgroundColor="#000"
        />
      }>
      <Surface style={{padding: 16, marginBottom: 16}}>
        <RNView style={{flexDirection: 'row', alignItems: 'center'}}>
          <RNView
            style={{
              width: 84,
              height: 84,
              borderRadius: 42,
              padding: 3,
              backgroundColor: colors.accent,
              marginRight: 14,
            }}>
            <ExpandablePlayerPhoto
              uri={avatarUri}
              accessibilityLabel={playerInfo.name}>
              <Image
                source={{uri: avatarUri}}
                style={{
                  width: 78,
                  height: 78,
                  borderRadius: 39,
                  backgroundColor: colors.track,
                }}
                resizeMode="cover"
              />
            </ExpandablePlayerPhoto>
          </RNView>
          <RNView style={{flex: 1, minWidth: 0}}>
            <RNText
              numberOfLines={2}
              style={{fontSize: 20, fontWeight: '700', color: colors.text}}>
              {playerInfo.name || t('player_profile')}
            </RNText>
            {nationLine ? (
              <RNText
                style={{marginTop: 4, fontSize: 14, color: colors.muted}}>
                {nationLine}
              </RNText>
            ) : null}
            <RNView
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 6,
                marginTop: 8,
              }}>
              <RNView
                style={{
                  borderRadius: 999,
                  backgroundColor: colors.chip,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}>
                <RNText style={{fontSize: 12, fontWeight: '600', color: colors.text}}>
                  {`${t('player_id')} ${playerInfo.player_id}`}
                </RNText>
              </RNView>
              {achievements ? (
                <RNView
                  style={{
                    borderRadius: 999,
                    backgroundColor: 'rgba(234, 179, 8, 0.18)',
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                  }}>
                  <MCI name="trophy-variant" size={13} color="#EAB308" />
                  <RNText
                    style={{fontSize: 12, fontWeight: '700', color: colors.text}}>
                    {t('achievements_hero_count', {
                      count: achievements.counts.total,
                      available: achievements.counts.available,
                    })}
                  </RNText>
                </RNView>
              ) : null}
            </RNView>
          </RNView>
          {canMessage ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('message', {defaultValue: 'Message'})}
              disabled={openingChat}
              onPress={() => void openChat()}
              style={{
                marginLeft: 10,
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.accent,
                opacity: openingChat ? 0.7 : 1,
              }}>
              {openingChat ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="chatbubble-ellipses" size={22} color="#fff" />
              )}
            </Pressable>
          ) : null}
        </RNView>
      </Surface>

      <StatsScopeChips showFriendlies />
      <StickyChipRow
        allLabel={t('all')}
        allSelected={allSeasons}
        onSelectAll={() => {
          setAllSeasons(true)
          setTeamFilter(null)
        }}
        chips={seasons.map(seasonRow => ({
          id: seasonRow.id,
          label: seasonRow.short_name || seasonRow.name,
          mark: seasonRow.is_active,
        }))}
        selectedId={allSeasons ? null : seasonId}
        onSelect={id => {
          setAllSeasons(false)
          setTeamFilter(null)
          setSeasonId(id)
        }}
      />
      {allSeasons && frameTeams.length > 0 ? (
        <StickyChipRow
          allLabel={t('all')}
          allSelected={teamFilter == null}
          onSelectAll={() => setTeamFilter(null)}
          chips={frameTeams.map(team => ({
            id: team.id,
            label: teamChipLabel(
              {
                name: team.name,
                short_name: team.short_name,
                season_name: team.season_name,
                season_short_name: team.season_short_name,
              },
              frameTeams,
            ),
          }))}
          selectedId={teamFilter}
          onSelect={setTeamFilter}
          minChips={1}
        />
      ) : null}
      {seasonTeams.length > 0 ? (
        <RNView style={{gap: 8, marginBottom: 12}}>
          {seasonTeams.map(team => {
            const label = team.name || team.short_name || ''
            return (
              <Pressable
                key={team.id}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() =>
                  router.push({
                    pathname: '/statistics/LeagueStandings/Internal',
                    params: {
                      params: JSON.stringify({
                        teamId: team.id,
                        teamName: label,
                      }),
                    },
                  })
                }
                style={({pressed}) => ({
                  opacity: pressed ? 0.85 : 1,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                })}>
                <RNView
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingVertical: 12,
                    paddingHorizontal: 12,
                    gap: 12,
                  }}>
                  <RNView
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.isDark
                        ? 'rgba(10,126,164,0.28)'
                        : 'rgba(10,126,164,0.14)',
                    }}>
                    <MCI name="shield-account" size={18} color={colors.accent} />
                  </RNView>
                  <RNView style={{flex: 1, minWidth: 0}}>
                    <RNText
                      numberOfLines={1}
                      style={{
                        fontSize: 15,
                        fontWeight: '700',
                        color: colors.text,
                      }}>
                      {label}
                    </RNText>
                    <RNText
                      numberOfLines={1}
                      style={{marginTop: 2, fontSize: 12, color: colors.muted}}>
                      {t('internal_stats')}
                    </RNText>
                  </RNView>
                  <MCI name="chevron-right" size={18} color={colors.muted} />
                </RNView>
              </Pressable>
            )
          })}
        </RNView>
      ) : null}

      <SectionTitle
        label={
          allSeasons
            ? 'all'
            : pastSeasonId != null && selectedSeason
              ? selectedSeason.name
              : 'season_performance'
        }
      />
      {isLoading ? (
        <LoadingCard label="loading_singles_statistics" />
      ) : seasonRows.length === 0 && !(total && total.played > 0) ? (
        <EmptyNote label="no_frames_this_season" />
      ) : (
        <>
          {seasonRows.map(row => (
            <StatCard key={row.key} label={row.label} bucket={row.bucket} />
          ))}
          {total && total.played > 0 ? <TotalCard bucket={total} /> : null}
        </>
      )}

      <SectionTitle label="doubles_performance" />
      {isDoubleStatsLoading ? (
        <LoadingCard label="loading_doubles_statistics" />
      ) : Array.isArray(doublesStats) && doublesStats.length > 0 ? (
        <StatsDoubles stats={doublesStats} path={path} variant="cards" />
      ) : (
        <EmptyNote label="no_doubles_this_season" />
      )}

      <SectionTitle label="match_performance" />
      {isMatchPerformanceLoading ? (
        <LoadingCard label="loading_match_performance" />
      ) : Array.isArray(matchPerformance) && matchPerformance.length > 0 ? (
        <StatsMatchPerformance
          stats={matchPerformance}
          path={path}
          variant="cards"
        />
      ) : (
        <EmptyNote label="no_matches_this_season" />
      )}

      {achievements ? (
        <>
          <SectionTitle label="achievements" />
          <Surface style={{padding: 16, marginBottom: 8}}>
            <PlayerAchievementsList
              data={achievements}
              mutedColor={colors.muted}
              textColor={colors.text}
              showHeader={false}
            />
          </Surface>
        </>
      ) : null}

      <Surface style={{padding: 16, marginTop: 8}}>
        <RNText
          style={{
            fontSize: 16,
            fontWeight: '700',
            color: colors.text,
            marginBottom: 8,
          }}>
          {t('statistics_legend')}
        </RNText>
        <RNText style={{color: colors.muted, fontSize: 13, lineHeight: 18}}>
          {t('statistics_legend_confirmed')}
        </RNText>
        <RNText
          style={{
            color: colors.muted,
            fontSize: 13,
            lineHeight: 18,
            marginTop: 8,
          }}>
          {t('statistics_legend_weighted')}
        </RNText>
        <RNText
          style={{
            color: colors.muted,
            fontSize: 13,
            lineHeight: 18,
            marginTop: 8,
          }}>
          {t('statistics_legend_adjusted')}
        </RNText>
        <RNText
          style={{
            color: colors.muted,
            fontSize: 13,
            lineHeight: 18,
            marginTop: 8,
          }}>
          {t('statistics_legend_darts')}
        </RNText>
      </Surface>
    </ScrollView>
  )
}

function LoadingCard({label}: {label: string}) {
  const {t} = useTranslation()
  const colors = useStatColors()
  return (
    <Surface
      style={{
        padding: 20,
        marginBottom: 12,
        alignItems: 'center',
      }}>
      <ActivityIndicator color={colors.accent} />
      <RNText style={{marginTop: 8, color: colors.muted}}>{t(label)}</RNText>
    </Surface>
  )
}

function StatCard({label, bucket}: {label: string; bucket: StatBucket}) {
  const {t} = useTranslation()
  const colors = useStatColors()
  const percent = winRatePercent(bucket.played, bucket.won, bucket.winp)
  return (
    <Surface style={{padding: 14, marginBottom: 8}}>
      <RNView
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 6,
        }}>
        <RNText
          numberOfLines={2}
          style={{
            flex: 1,
            marginRight: 8,
            fontSize: 16,
            fontWeight: '600',
            color: colors.text,
          }}>
          {label}
        </RNText>
        <RNText
          style={{fontSize: 18, fontWeight: '700', color: winRateColor(percent)}}>
          {formatWinLabel(percent)}
        </RNText>
      </RNView>
      <RNText style={{color: colors.muted, fontSize: 13, marginBottom: 8}}>
        {dartsTallyLine(t, bucket)}
      </RNText>
      <WinRateBar played={bucket.played} won={bucket.won} winp={bucket.winp} />
    </Surface>
  )
}

function TotalCard({bucket}: {bucket: StatBucket}) {
  const {t} = useTranslation()
  const colors = useStatColors()
  const percent = winRatePercent(bucket.played, bucket.won, bucket.winp)
  const legs = Number(bucket.legs) || 0
  const tons = Number(bucket.tons) || 0
  const heavyTons = Number(bucket.heavyTons) || 0
  const closes = Number(bucket.closes) || 0
  return (
    <Surface
      style={{
        padding: 16,
        marginTop: 4,
        marginBottom: 8,
        borderColor: colors.accent,
      }}>
      <RNText
        style={{
          fontSize: 16,
          fontWeight: '700',
          color: colors.text,
          marginBottom: 12,
        }}>
        {t('total')}
      </RNText>
      <RNView style={{flexDirection: 'row', marginBottom: 12}}>
        <TotalStat label={t('played')} value={String(bucket.played)} />
        <TotalStat label={t('won')} value={String(bucket.won)} />
        <TotalStat
          label={t('win_rate')}
          value={formatWinLabel(percent)}
          valueColor={winRateColor(percent)}
        />
      </RNView>
      {(legs > 0 || tons > 0 || heavyTons > 0 || closes > 0) && (
        <RNView style={{flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12}}>
          {legs > 0 ? (
            <TotalStat label={t('legs')} value={String(legs)} />
          ) : null}
          {tons > 0 ? (
            <TotalStat label={t('tons')} value={String(tons)} />
          ) : null}
          {heavyTons > 0 ? (
            <TotalStat label={t('heavy_tons')} value={String(heavyTons)} />
          ) : null}
          {closes > 0 ? (
            <TotalStat label={t('closes')} value={String(closes)} />
          ) : null}
        </RNView>
      )}
      <WinRateBar played={bucket.played} won={bucket.won} winp={bucket.winp} />
    </Surface>
  )
}

function TotalStat({
  label,
  value,
  valueColor,
}: {
  label: string
  value: string
  valueColor?: string
}) {
  const colors = useStatColors()
  return (
    <RNView style={{flex: 1}}>
      <RNText
        style={{
          fontSize: 22,
          fontWeight: '700',
          color: valueColor || colors.text,
        }}>
        {value}
      </RNText>
      <RNText style={{marginTop: 2, fontSize: 12, color: colors.muted}}>
        {label}
      </RNText>
    </RNView>
  )
}
