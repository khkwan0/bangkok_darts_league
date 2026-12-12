import CompletedMatch from '@/components/Completed/CompletedMatch'
import CompletedMatchDetails from '@/components/Completed/CompletedMatchDetails'
import CompletedMatchesOther from '@/components/Completed/CompletedMatchesOther'
import {AdaptiveSplit} from '@/components/layout/AdaptiveSplit'
import {EmptySplitDetail} from '@/components/layout/EmptySplitDetail'
import {MiniSeasonChips} from '@/components/mini-leagues/MiniSeasonChips'
import {useLeagueSeasonSelection} from '@/hooks/useLeagueSeasonSelection'
import {useStatColors} from '@/components/PlayerStatistics/statUi'
import {MiniLeagueCompleted} from '@/components/mini-leagues/MiniLeagueCompleted'
import StatsScopeChips from '@/components/Statistics/StatsScopeChips'
import {useLeagueContext} from '@/context/LeagueContext'
import {
  filterMatchesByScope,
  useStatsScope,
} from '@/context/StatsScopeContext'
import {useIsRegularLayout} from '@/hooks/useLayoutMode'
import {useTabListContentContainerStyle} from '@/hooks/useTabListContentContainerStyle'
import {useLeague} from '@/hooks/useLeague'
import {Colors} from '@/constants/Colors'
import {isMiniCompetition} from '@/types/competition'
import {Ionicons} from '@expo/vector-icons'
import {usePathname, useRouter} from 'expo-router'
import React, {useCallback, useMemo} from 'react'
import {useTranslation} from 'react-i18next'
import {FlatList, Pressable, Text, useColorScheme, View} from 'react-native'

type CompletedMatchType = {
  match_id: number
  date: string
  original_date: string
  home_team_name: string
  away_team_name: string
  home_frames: number
  away_frames: number
  tournament_id?: number
  postponed_by?: number
  postponed_by_name?: string | null
  postponed_by_team_name?: string | null
  postponed_by_team_short_name?: string | null
}

type ApiResponse = {
  data: CompletedMatchType[]
}

function EmptyCompletedMessage() {
  const {t} = useTranslation()
  const colors = useStatColors()
  return (
    <View className="p-4 items-center justify-center">
      <Text style={{fontSize: 15, color: colors.text}}>
        {t('no_completed_matches')}
      </Text>
    </View>
  )
}

function ShowAllMatches({onShowAll}: {onShowAll?: () => void}) {
  const router = useRouter()
  const pathname = usePathname()
  const {t} = useTranslation()
  const colors = useStatColors()
  return (
    <View style={{paddingHorizontal: 16, paddingBottom: 20}}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (onShowAll) {
            onShowAll()
            return
          }
          router.push({pathname: '/completed/all', params: {from: pathname}})
        }}
        style={({pressed}) => ({
          opacity: pressed ? 0.75 : 1,
        })}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 16,
            paddingHorizontal: 14,
            paddingVertical: 12,
          }}>
          <Ionicons name="list-outline" size={18} color={colors.accent} />
          <Text
            style={{
              flex: 1,
              fontSize: 15,
              fontWeight: '600',
              color: colors.text,
            }}>
            {t('show_all_matches')}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </View>
      </Pressable>
    </View>
  )
}

export default function CompletedHome() {
  const {state} = useLeagueContext()
  const league = useLeague()
  const user = state.user
  const {scope} = useStatsScope()
  const {t} = useTranslation()
  const isRegular = useIsRegularLayout()
  const router = useRouter()
  const [matches, setMatches] = React.useState<CompletedMatchType[]>([])
  const [refreshing, setRefreshing] = React.useState(false)
  const [isMounted, setIsMounted] = React.useState(false)
  const [selectedMatchId, setSelectedMatchId] = React.useState<number | null>(
    null,
  )
  const [showAll, setShowAll] = React.useState(false)
  const listContentStyle = useTabListContentContainerStyle()
  const pageBg =
    Colors[useColorScheme() === 'dark' ? 'dark' : 'light'].background
  const seasonSelection = useLeagueSeasonSelection()

  const selectedMatchIdRef = React.useRef(selectedMatchId)
  React.useEffect(() => {
    selectedMatchIdRef.current = selectedMatchId
  }, [selectedMatchId])
  React.useEffect(() => {
    if (isRegular) return
    const id = selectedMatchIdRef.current
    if (id == null) return
    setSelectedMatchId(null)
    router.push({
      pathname: '/completed/Match',
      params: {params: JSON.stringify({matchId: id})},
    })
  }, [isRegular, router])

  // Leaving regular width: drop in-pane "all matches" — compact uses stack push.
  React.useEffect(() => {
    if (isRegular) return
    setShowAll(false)
  }, [isRegular])

  const filteredMatches = useMemo(
    () => filterMatchesByScope(matches, scope),
    [matches, scope],
  )

  const getCompletedMatches = useCallback(
    async (teams: {id: number}[]) => {
      try {
        setRefreshing(true)
        const res = (await league.GetCompletedMatchesByTeamId(
          teams,
        )) as ApiResponse
        setMatches(res.data ?? [])
      } catch (error) {
        console.error('Failed to fetch matches:', error)
      } finally {
        setRefreshing(false)
        setIsMounted(true)
      }
    },
    [league],
  )

  React.useEffect(() => {
    if (isMiniCompetition(state.competition)) return
    getCompletedMatches(user.teams || [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.teams, state.competition])

  const handleShowAll = useCallback(() => {
    setSelectedMatchId(null)
    setShowAll(true)
  }, [])

  const handleBackFromAll = useCallback(() => {
    setSelectedMatchId(null)
    setShowAll(false)
  }, [])

  if (isMiniCompetition(state.competition)) {
    return <MiniLeagueCompleted miniLeagueId={state.competition.id} />
  }

  const selectInPane = isRegular ? setSelectedMatchId : undefined

  // Past seasons have no team-scoped results — show the full season list.
  if (seasonSelection.pastSeasonId != null) {
    return (
      <AdaptiveSplit
        list={
          <CompletedMatchesOther
            seasonSelection={seasonSelection}
            onSelectMatch={selectInPane}
            selectedMatchId={selectedMatchId}
          />
        }
        detail={
          selectedMatchId != null ? (
            <CompletedMatchDetails matchId={selectedMatchId} />
          ) : null
        }
        emptyDetail={<EmptySplitDetail message={t('select_a_match')} />}
      />
    )
  }

  const teamList = (
    <View className="flex-1" style={{backgroundColor: pageBg}}>
      <FlatList
        style={{backgroundColor: pageBg}}
        data={filteredMatches}
        keyExtractor={item => item.match_id.toString()}
        renderItem={({item, index}) => (
          <CompletedMatch
            item={item}
            index={index}
            onSelectMatch={selectInPane}
          />
        )}
        refreshing={refreshing}
        onRefresh={() => getCompletedMatches(user.teams || [])}
        contentContainerClassName="py-4"
        contentContainerStyle={listContentStyle}
        ListHeaderComponent={
          isMounted ? (
            <>
              <View style={{paddingHorizontal: 16}}>
                <MiniSeasonChips
                  seasons={seasonSelection.seasons}
                  seasonId={seasonSelection.seasonId}
                  onSelect={seasonSelection.setSeasonId}
                />
                <StatsScopeChips showFriendlies />
              </View>
              <ShowAllMatches onShowAll={isRegular ? handleShowAll : undefined} />
            </>
          ) : null
        }
        ListEmptyComponent={!isMounted ? undefined : <EmptyCompletedMessage />}
        ListFooterComponent={<View className="h-4" />}
      />
    </View>
  )

  const list =
    showAll && isRegular ? (
      <CompletedMatchesOther
        seasonSelection={seasonSelection}
        onSelectMatch={selectInPane}
        selectedMatchId={selectedMatchId}
        onBack={handleBackFromAll}
      />
    ) : (
      teamList
    )

  return (
    <AdaptiveSplit
      list={list}
      detail={
        selectedMatchId != null ? (
          <CompletedMatchDetails matchId={selectedMatchId} />
        ) : null
      }
      emptyDetail={<EmptySplitDetail message={t('select_a_match')} />}
    />
  )
}
