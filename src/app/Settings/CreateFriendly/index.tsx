import Button from '@/components/Button'
import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import {Colors} from '@/constants/Colors'
import {useLeagueContext} from '@/context/LeagueContext'
import {useNetwork} from '@/hooks/useNetwork'
import {
  bangkokMinimumPickerDate,
  bangkokNowForPicker,
  formatBangkokWeekdayDate,
  nowInBangkok,
  pickerDateToIso,
} from '@/lib/bangkokTime'
import DateTimePicker from '@expo/ui/community/datetime-picker'
import MCI from '@expo/vector-icons/MaterialCommunityIcons'
import {Stack, useRouter} from 'expo-router'
import React, {useEffect, useMemo, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  useColorScheme,
  View as RNView,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

type TeamOption = {
  id: number
  name: string
  short_name?: string
  division_name?: string
}

type FormatOption = {
  id: number
  name: string
  game_type: string
  format: string
}

type SavedFormatOption = {
  id: number
  name: string
  format: string
}

type FrameTypeOption = {
  name: string
  short_name: string
  alt_name?: string
  no_players: number
  max_players?: number
  default_games?: number
  default_series_mode?: 'best_of' | 'race_to'
  track_stats?: boolean
  track_tons?: boolean
  track_heavy_tons?: boolean
  track_closes?: boolean
  track_board_score?: boolean
  show_close?: boolean
  show_score?: boolean
  show_win?: boolean
}

type CustomSection = {
  key: string
  type: string
  label: string
  frames: number
  playersPerGame: number
  games: number
  seriesMode: 'best_of' | 'race_to'
  trackTons?: boolean
  trackHeavyTons?: boolean
  trackCloses?: boolean
  trackBoardScore?: boolean
  showClose?: boolean
  showScore?: boolean
  showWin?: boolean
}

type SideMode = 'league' | 'custom'
type FormatMode = 'league' | 'custom'
type PlayMode = 'full_play' | 'race_to' | 'best_of'

type SideState = {
  mode: SideMode
  team: TeamOption | null
  customName: string
}

function truncateFormatName(name: string, max = 10): string {
  const s = String(name || '').trim()
  return s.length > max ? `${s.slice(0, max)}…` : s
}

function sectionFromFrameType(ft: FrameTypeOption, idx: number): CustomSection {
  const players = Math.max(1, Number(ft.no_players) || 1)
  const games = Math.max(1, Number(ft.default_games) || 1)
  return {
    key: `sec_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    type: ft.short_name,
    label: ft.name,
    frames: 4,
    playersPerGame: players,
    games,
    seriesMode: ft.default_series_mode === 'race_to' ? 'race_to' : 'best_of',
    trackTons: ft.track_tons,
    trackHeavyTons: ft.track_heavy_tons,
    trackCloses: ft.track_closes,
    trackBoardScore: ft.track_board_score,
    showClose: ft.show_close,
    showScore: ft.show_score,
    showWin: ft.show_win,
  }
}

export default function CreateFriendlyScreen() {
  const {t} = useTranslation()
  const router = useRouter()
  const colorScheme = useColorScheme() ?? 'light'
  const colors = Colors[colorScheme]
  const isDark = colorScheme === 'dark'
  const insets = useSafeAreaInsets()
  const scrollRef = useRef<any>(null)
  const {Get, Post, Delete} = useNetwork()
  const {state, RefreshUpcoming} = useLeagueContext()
  const loggedIn = Boolean(state.user?.id)

  const [teams, setTeams] = useState<TeamOption[]>([])
  const [formats, setFormats] = useState<FormatOption[]>([])
  const [savedFormats, setSavedFormats] = useState<SavedFormatOption[]>([])
  const [frameTypes, setFrameTypes] = useState<FrameTypeOption[]>([])
  const [formatMode, setFormatMode] = useState<FormatMode>('league')
  const [selectedFormatId, setSelectedFormatId] = useState<number | null>(null)
  const [selectedSavedFormatId, setSelectedSavedFormatId] = useState<
    number | null
  >(null)
  const [customFormatName, setCustomFormatName] = useState('')
  const [savingFormat, setSavingFormat] = useState(false)
  const [showCustomBuilder, setShowCustomBuilder] = useState(false)
  const [playMode, setPlayMode] = useState<PlayMode>('full_play')
  const [playTarget, setPlayTarget] = useState<string>('5')
  const [sections, setSections] = useState<CustomSection[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const [selectedDate, setSelectedDate] = useState<Date>(() =>
    bangkokNowForPicker(),
  )
  const [showDatePicker, setShowDatePicker] = useState(false)

  const [home, setHome] = useState<SideState>({
    mode: 'league',
    team: null,
    customName: '',
  })
  const [away, setAway] = useState<SideState>({
    mode: 'league',
    team: null,
    customName: '',
  })

  const [pickingSide, setPickingSide] = useState<'home' | 'away' | null>(null)
  const [teamSearch, setTeamSearch] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        const [teamsRes, friendlyRes, gameTypesRes] = await Promise.all([
          Get('/teams'),
          Get('/matches/friendly'),
          Get('/game/types').catch(() => []),
        ])
        if (cancelled) return
        if (Array.isArray(teamsRes)) {
          setTeams(teamsRes)
        }
        const fmts = Array.isArray(friendlyRes?.formats)
          ? (friendlyRes.formats as FormatOption[])
          : []
        setFormats(fmts)
        const saved = Array.isArray(friendlyRes?.savedFormats)
          ? (friendlyRes.savedFormats as SavedFormatOption[])
          : []
        setSavedFormats(saved)
        if (fmts.length > 0) {
          setSelectedFormatId(fmts[0].id)
        } else if (saved.length > 0) {
          setSelectedSavedFormatId(saved[0].id)
        } else {
          setFormatMode('custom')
        }
        const fts =
          Array.isArray(friendlyRes?.frameTypes) &&
          friendlyRes.frameTypes.length > 0
            ? (friendlyRes.frameTypes as FrameTypeOption[])
            : Array.isArray(gameTypesRes)
              ? (gameTypesRes as FrameTypeOption[])
              : []
        setFrameTypes(fts)
        if (fts.length > 0) {
          setSections([sectionFromFrameType(fts[0], 0)])
        } else {
          setSections([
            sectionFromFrameType(
              {
                name: state.sport === 'darts' ? '501' : '8 Ball Single',
                short_name: state.sport === 'darts' ? '501' : '8s',
                no_players: 1,
                default_games: 1,
              },
              0,
            ),
          ])
        }
      } catch (e) {
        console.error('CreateFriendly load error:', e)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase()
    if (!q) return teams
    return teams.filter(
      tm =>
        String(tm.name || '')
          .toLowerCase()
          .includes(q) ||
        String(tm.short_name || '')
          .toLowerCase()
          .includes(q),
    )
  }, [teams, teamSearch])

  const dateIso = useMemo(
    () => pickerDateToIso(selectedDate).slice(0, 10),
    [selectedDate],
  )
  const todayIso = useMemo(
    () =>
      nowInBangkok().toISODate() ||
      pickerDateToIso(bangkokNowForPicker()).slice(0, 10),
    [],
  )

  const translateApiError = (code?: string | null): string => {
    switch (code) {
      case 'invalid_date':
        return t('friendly_invalid_date_error')
      case 'date_in_past':
        return t('friendly_date_past_error')
      case 'same_team':
        return t('friendly_same_team_error')
      case 'format_name_required':
      case 'name_required':
        return t('friendly_format_name_required')
      case 'invalid_format':
        return t('friendly_custom_format_invalid')
      default:
        return t('friendly_create_failed')
    }
  }

  const borderColor = isDark ? '#334155' : '#cbd5e1'
  const cardBg = isDark ? '#1e293b' : '#f8fafc'
  const inputBg = isDark ? '#0f172a' : '#ffffff'
  const accentColor = isDark ? '#0284c7' : '#0a7ea4'

  const updateSection = (
    key: string,
    updater: (prev: CustomSection) => CustomSection,
  ) => {
    setSections(prev => prev.map(s => (s.key === key ? updater(s) : s)))
  }

  const addSection = () => {
    const ft: FrameTypeOption = frameTypes[0] ?? {
      name: state.sport === 'darts' ? '501' : '8 Ball Single',
      short_name: state.sport === 'darts' ? '501' : '8s',
      no_players: 1,
      default_games: 1,
    }
    setSections(prev => [...prev, sectionFromFrameType(ft, prev.length)])
  }

  const removeSection = (key: string) => {
    setSections(prev => (prev.length > 1 ? prev.filter(s => s.key !== key) : prev))
  }

  const buildCustomFormatPayload = (): Record<string, unknown> | null => {
    if (sections.length === 0) return null
    const parsedTarget = Math.trunc(Number(playTarget))
    if (
      (playMode === 'race_to' || playMode === 'best_of') &&
      (!Number.isFinite(parsedTarget) || parsedTarget < 1)
    ) {
      return null
    }
    return {
      mode: playMode,
      ...(playMode === 'race_to' || playMode === 'best_of'
        ? {target: parsedTarget}
        : {}),
      subsections: sections.map(s => ({
        type: s.type,
        label: s.label,
        frames: s.frames,
        mfpp: s.frames,
        minPlayers: s.playersPerGame,
        maxPlayers: s.playersPerGame,
        ...(s.games > 1 ? {games: s.games, seriesMode: s.seriesMode} : {}),
        ...(s.trackTons ? {trackTons: true} : {}),
        ...(s.trackHeavyTons ? {trackHeavyTons: true} : {}),
        ...(s.trackCloses ? {trackCloses: true} : {}),
        ...(s.trackBoardScore ? {trackBoardScore: true} : {}),
        ...(s.showClose != null ? {showClose: s.showClose} : {}),
        ...(s.showScore != null ? {showScore: s.showScore} : {}),
        ...(s.showWin != null ? {showWin: s.showWin} : {}),
      })),
    }
  }

  const handleSaveCustomFormat = async () => {
    const trimmed = customFormatName.trim()
    if (!trimmed) {
      Alert.alert(t('error'), t('friendly_format_name_required'))
      return
    }
    const payload = buildCustomFormatPayload()
    if (!payload) {
      Alert.alert(t('error'), t('friendly_custom_format_invalid'))
      return
    }
    try {
      setSavingFormat(true)
      const res = await Post('/matches/friendly/formats', {
        name: trimmed,
        format: payload,
      })
      if (res?.status === 'ok' && res.savedFormat) {
        const created: SavedFormatOption = {
          id: Number(res.savedFormat.id),
          name: String(res.savedFormat.name),
          format: String(res.savedFormat.format),
        }
        setSavedFormats(prev => [
          created,
          ...prev.filter(f => Number(f.id) !== created.id),
        ])
        setSelectedSavedFormatId(created.id)
        setSelectedFormatId(null)
        setCustomFormatName('')
        setShowCustomBuilder(false)
        setFormatMode('custom')
        Alert.alert(t('friendly_format_saved'))
      } else {
        Alert.alert(t('error'), translateApiError(res?.error))
      }
    } catch (e: any) {
      Alert.alert(t('error'), e?.message || t('friendly_create_failed'))
    } finally {
      setSavingFormat(false)
    }
  }

  const handleDeleteSavedFormat = (fmt: SavedFormatOption) => {
    Alert.alert(
      t('friendly_delete_format_title'),
      t('friendly_delete_format_confirm', {name: fmt.name}),
      [
        {text: t('cancel'), style: 'cancel'},
        {
          text: t('delete'),
          style: 'destructive',
          onPress: async () => {
            const res = await Delete(`/matches/friendly/formats?id=${fmt.id}`)
            if (res?.status === 'ok') {
              setSavedFormats(prev => prev.filter(f => f.id !== fmt.id))
              if (selectedSavedFormatId === fmt.id) {
                setSelectedSavedFormatId(null)
                if (formats.length > 0) setSelectedFormatId(formats[0].id)
              }
            }
          },
        },
      ],
    )
  }

  const handleSubmit = async () => {
    if (!loggedIn) {
      router.push('/Auth')
      return
    }
    if (dateIso < todayIso) {
      Alert.alert(t('error'), t('friendly_date_past_error'))
      return
    }
    const homePayload =
      home.mode === 'league'
        ? {teamId: home.team?.id ?? null}
        : {name: home.customName.trim()}
    const awayPayload =
      away.mode === 'league'
        ? {teamId: away.team?.id ?? null}
        : {name: away.customName.trim()}

    if (
      (home.mode === 'league' && !homePayload.teamId) ||
      (home.mode === 'custom' && !homePayload.name)
    ) {
      Alert.alert(t('error'), t('friendly_select_home_error'))
      return
    }
    if (
      (away.mode === 'league' && !awayPayload.teamId) ||
      (away.mode === 'custom' && !awayPayload.name)
    ) {
      Alert.alert(t('error'), t('friendly_select_away_error'))
      return
    }
    if (
      home.mode === 'league' &&
      away.mode === 'league' &&
      homePayload.teamId === awayPayload.teamId
    ) {
      Alert.alert(t('error'), t('friendly_same_team_error'))
      return
    }

    let customFormatPayload: Record<string, unknown> | null = null
    if (formatMode === 'custom') {
      if (showCustomBuilder) {
        if (!customFormatName.trim()) {
          Alert.alert(t('error'), t('friendly_format_name_required'))
          return
        }
        customFormatPayload = buildCustomFormatPayload()
        if (!customFormatPayload) {
          Alert.alert(t('error'), t('friendly_custom_format_invalid'))
          return
        }
      } else if (!selectedSavedFormatId) {
        Alert.alert(t('error'), t('friendly_select_custom_format_error'))
        return
      }
    }

    try {
      setSubmitting(true)
      const res = await Post('/matches/friendly', {
        date: dateIso,
        home: homePayload,
        away: awayPayload,
        formatId: formatMode === 'league' ? selectedFormatId : null,
        savedFormatId:
          formatMode === 'custom' && !showCustomBuilder
            ? selectedSavedFormatId
            : null,
        customFormat: customFormatPayload,
        customFormatName:
          formatMode === 'custom' && showCustomBuilder
            ? customFormatName.trim()
            : null,
      })
      if (res?.status === 'ok') {
        await RefreshUpcoming()
        router.replace('/(tabs)/(index)')
      } else {
        Alert.alert(t('error'), translateApiError(res?.error))
      }
    } catch (e: any) {
      Alert.alert(t('error'), e?.message || t('friendly_create_failed'))
    } finally {
      setSubmitting(false)
    }
  }

  const renderStepper = (
    label: string,
    value: number,
    min: number,
    max: number,
    onChange: (next: number) => void,
  ) => (
    <RNView className="flex-row items-center justify-between py-1.5">
      <Text className="text-sm font-medium">{label}</Text>
      <RNView className="flex-row items-center gap-2">
        <Pressable
          onPress={() => onChange(Math.max(min, value - 1))}
          style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            borderWidth: 1,
            borderColor,
            backgroundColor: inputBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <MCI name="minus" size={18} color={colors.text} />
        </Pressable>
        <Text
          style={{
            minWidth: 28,
            textAlign: 'center',
            fontWeight: '700',
            fontSize: 15,
          }}>
          {String(value)}
        </Text>
        <Pressable
          onPress={() => onChange(Math.min(max, value + 1))}
          style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            borderWidth: 1,
            borderColor,
            backgroundColor: inputBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <MCI name="plus" size={18} color={colors.text} />
        </Pressable>
      </RNView>
    </RNView>
  )

  const renderSideCard = (
    sideKey: 'home' | 'away',
    label: string,
    side: SideState,
    setSide: React.Dispatch<React.SetStateAction<SideState>>,
  ) => (
    <RNView
      style={{
        backgroundColor: cardBg,
        borderColor,
        borderWidth: 1,
        borderRadius: 12,
        padding: 14,
        marginBottom: 14,
      }}>
      <Text className="mb-2 text-base font-bold">{label}</Text>
      <RNView className="mb-3 flex-row gap-2">
        {(['league', 'custom'] as const).map(mode => {
          const active = side.mode === mode
          return (
            <Pressable
              key={mode}
              onPress={() => setSide(prev => ({...prev, mode}))}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 8,
                alignItems: 'center',
                backgroundColor: active ? accentColor : inputBg,
                borderWidth: 1,
                borderColor: active ? accentColor : borderColor,
              }}>
              <Text
                style={{
                  color: active ? '#fff' : colors.text,
                  fontWeight: '600',
                  fontSize: 13,
                }}>
                {mode === 'league'
                  ? t('friendly_league_team')
                  : t('friendly_create_team')}
              </Text>
            </Pressable>
          )
        })}
      </RNView>

      {side.mode === 'league' ? (
        <Pressable
          onPress={() => {
            setTeamSearch('')
            setPickingSide(sideKey)
          }}
          style={{
            backgroundColor: inputBg,
            borderColor,
            borderWidth: 1,
            borderRadius: 8,
            paddingHorizontal: 12,
            paddingVertical: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          <Text
            style={{
              color: side.team ? colors.text : '#94a3b8',
              fontWeight: side.team ? '600' : '400',
            }}>
            {side.team ? side.team.name : t('friendly_choose_team')}
          </Text>
          <MCI name="chevron-down" size={20} color={colors.icon} />
        </Pressable>
      ) : (
        <TextInput
          value={side.customName}
          onChangeText={val => setSide(prev => ({...prev, customName: val}))}
          placeholder={t('friendly_team_name_placeholder')}
          placeholderTextColor="#94a3b8"
          maxLength={80}
          style={{
            backgroundColor: inputBg,
            borderColor,
            borderWidth: 1,
            borderRadius: 8,
            paddingHorizontal: 12,
            paddingVertical: 10,
            color: colors.text,
            fontSize: 15,
          }}
        />
      )}
    </RNView>
  )

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          title: t('create_friendly_match'),
          headerBackTitle: t('back'),
        }}
      />

      {!loggedIn ? (
        <RNView className="flex-1 items-center justify-center px-6">
          <MCI name="account-lock-outline" size={48} color={colors.icon} />
          <Text className="mt-3 text-center text-base font-semibold">
            {t('friendly_login_required')}
          </Text>
          <RNView className="mt-4 w-full max-w-xs">
            <Button onPress={() => router.push('/Auth')}>{t('login')}</Button>
          </RNView>
        </RNView>
      ) : loading ? (
        <RNView className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={accentColor} />
        </RNView>
      ) : (
        <KeyboardAvoidingView
          style={{flex: 1}}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{
            padding: 16,
            paddingBottom: insets.bottom + 36,
          }}>
          <RNView
            style={{
              backgroundColor: isDark ? '#064e3b' : '#ecfdf5',
              borderColor: isDark ? '#059669' : '#6ee7b7',
              borderWidth: 1,
              borderRadius: 10,
              padding: 12,
              marginBottom: 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}>
            <MCI
              name="handshake-outline"
              size={22}
              color={isDark ? '#34d399' : '#059669'}
            />
            <Text className="flex-1 text-xs" style={{lineHeight: 17}}>
              {t('friendly_match_notice')}
            </Text>
          </RNView>

          <RNView
            style={{
              backgroundColor: cardBg,
              borderColor,
              borderWidth: 1,
              borderRadius: 12,
              padding: 14,
              marginBottom: 14,
            }}>
            <Text className="mb-2 text-base font-bold">
              {t('friendly_match_date')}
            </Text>
            {Platform.OS === 'web' ? (
              <TextInput
                value={dateIso}
                onChangeText={val => {
                  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                    const [y, m, d] = val.split('-').map(Number)
                    setSelectedDate(new Date(y, m - 1, d))
                  }
                }}
                placeholder="YYYY-MM-DD"
                style={{
                  backgroundColor: inputBg,
                  borderColor,
                  borderWidth: 1,
                  borderRadius: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: colors.text,
                }}
              />
            ) : (
              <>
                <Pressable
                  onPress={() => setShowDatePicker(prev => !prev)}
                  style={{
                    backgroundColor: inputBg,
                    borderColor,
                    borderWidth: 1,
                    borderRadius: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}>
                  <Text className="font-semibold">
                    {formatBangkokWeekdayDate(dateIso)}
                  </Text>
                  <MCI name="calendar" size={20} color={accentColor} />
                </Pressable>
                {showDatePicker ? (
                  <DateTimePicker
                    value={selectedDate}
                    mode="date"
                    minimumDate={bangkokMinimumPickerDate()}
                    display={Platform.OS === 'ios' ? 'inline' : 'default'}
                    onChange={(_event: any, date?: Date) => {
                      if (Platform.OS !== 'ios') setShowDatePicker(false)
                      if (date) setSelectedDate(date)
                    }}
                  />
                ) : null}
              </>
            )}
          </RNView>

          {renderSideCard('home', t('home_team'), home, setHome)}
          {renderSideCard('away', t('away_team'), away, setAway)}

          <RNView
            style={{
              backgroundColor: cardBg,
              borderColor,
              borderWidth: 1,
              borderRadius: 12,
              padding: 14,
              marginBottom: 16,
            }}>
            <Text className="mb-2 text-base font-bold">
              {t('friendly_match_format')}
            </Text>

            {formats.length > 0 || savedFormats.length > 0 ? (
              <RNView className="mb-3 flex-row gap-2">
                {(['league', 'custom'] as const).map(mode => {
                  const active = formatMode === mode
                  return (
                    <Pressable
                      key={mode}
                      onPress={() => setFormatMode(mode)}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 8,
                        alignItems: 'center',
                        backgroundColor: active ? accentColor : inputBg,
                        borderWidth: 1,
                        borderColor: active ? accentColor : borderColor,
                      }}>
                      <Text
                        style={{
                          color: active ? '#fff' : colors.text,
                          fontWeight: '600',
                          fontSize: 13,
                        }}>
                        {mode === 'league'
                          ? t('friendly_preset_format')
                          : t('friendly_custom_format')}
                      </Text>
                    </Pressable>
                  )
                })}
              </RNView>
            ) : null}

            {formatMode === 'league' && formats.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {formats.map(fmt => {
                  const active = selectedFormatId === fmt.id
                  return (
                    <Pressable
                      key={fmt.id}
                      onPress={() => {
                        setSelectedSavedFormatId(null)
                        setSelectedFormatId(fmt.id)
                        router.push({
                          pathname:
                            '/Settings/CreateFriendly/FormatDetails' as any,
                          params: {
                            name: fmt.name,
                            format: fmt.format,
                            gameType: fmt.game_type,
                          },
                        })
                      }}
                      style={{
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                        minHeight: 42,
                        justifyContent: 'center',
                        borderRadius: 20,
                        marginRight: 8,
                        backgroundColor: active ? accentColor : inputBg,
                        borderWidth: 1,
                        borderColor: active ? accentColor : borderColor,
                      }}>
                      <Text
                        style={{
                          color: active ? '#fff' : colors.text,
                          fontWeight: active ? '700' : '500',
                          fontSize: 13,
                        }}>
                        {truncateFormatName(fmt.name)}
                      </Text>
                    </Pressable>
                  )
                })}
              </ScrollView>
            ) : (
              <RNView>
                {savedFormats.length > 0 ? (
                  <RNView className="mb-3">
                    <Text className="mb-1.5 text-xs font-semibold opacity-75">
                      {t('friendly_saved_formats')}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}>
                      {savedFormats.map(fmt => {
                        const active =
                          !showCustomBuilder &&
                          Number(selectedSavedFormatId) === Number(fmt.id)
                        return (
                          <RNView
                            key={fmt.id}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              borderRadius: 20,
                              marginRight: 10,
                              minHeight: 42,
                              backgroundColor: active ? accentColor : inputBg,
                              borderWidth: 1,
                              borderColor: active ? accentColor : borderColor,
                              paddingLeft: 14,
                              paddingRight: 10,
                              paddingVertical: 4,
                              gap: 10,
                            }}>
                            <Pressable
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                paddingVertical: 6,
                                gap: 6,
                              }}
                              onPress={() => {
                                setShowCustomBuilder(false)
                                setSelectedSavedFormatId(Number(fmt.id))
                                setSelectedFormatId(null)
                                router.push({
                                  pathname:
                                    '/Settings/CreateFriendly/FormatDetails' as any,
                                  params: {
                                    name: fmt.name,
                                    format: fmt.format,
                                  },
                                })
                              }}>
                              {active ? (
                                <MCI
                                  name="check-circle"
                                  size={16}
                                  color="#fff"
                                />
                              ) : null}
                              <Text
                                style={{
                                  color: active ? '#fff' : colors.text,
                                  fontWeight: active ? '700' : '500',
                                  fontSize: 13,
                                }}>
                                {truncateFormatName(fmt.name)}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => handleDeleteSavedFormat(fmt)}
                              style={{padding: 4}}
                              hitSlop={8}>
                              <MCI
                                name="close-circle"
                                size={18}
                                color={active ? '#e2e8f0' : '#94a3b8'}
                              />
                            </Pressable>
                          </RNView>
                        )
                      })}
                    </ScrollView>
                  </RNView>
                ) : !showCustomBuilder ? (
                  <Text className="mb-3 text-xs opacity-70">
                    {t('friendly_no_saved_formats')}
                  </Text>
                ) : null}

                {!showCustomBuilder ? (
                  <Pressable
                    onPress={() => setShowCustomBuilder(true)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingVertical: 10,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: accentColor,
                      backgroundColor: inputBg,
                    }}>
                    <MCI
                      name="plus-circle-outline"
                      size={18}
                      color={accentColor}
                    />
                    <Text
                      style={{
                        color: accentColor,
                        fontWeight: '700',
                        fontSize: 13,
                      }}>
                      {t('friendly_create_new_custom_format')}
                    </Text>
                  </Pressable>
                ) : (
                  <RNView>
                    <RNView className="mb-2 flex-row items-center justify-between">
                      <Text className="text-sm font-bold">
                        {t('friendly_create_new_custom_format')}
                      </Text>
                      <Pressable onPress={() => setShowCustomBuilder(false)}>
                        <Text
                          style={{
                            color: '#ef4444',
                            fontWeight: '600',
                            fontSize: 12,
                          }}>
                          {t('cancel')}
                        </Text>
                      </Pressable>
                    </RNView>
                <Text className="mb-1.5 text-xs font-semibold opacity-75">
                  {t('friendly_play_mode')}
                </Text>
                <RNView className="mb-3 flex-row gap-2">
                  {(
                    [
                      {id: 'full_play', label: t('friendly_mode_full_play')},
                      {id: 'race_to', label: t('friendly_mode_race_to')},
                      {id: 'best_of', label: t('friendly_mode_best_of')},
                    ] as const
                  ).map(opt => {
                    const active = playMode === opt.id
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setPlayMode(opt.id)}
                        style={{
                          flex: 1,
                          paddingVertical: 7,
                          borderRadius: 8,
                          alignItems: 'center',
                          backgroundColor: active ? accentColor : inputBg,
                          borderWidth: 1,
                          borderColor: active ? accentColor : borderColor,
                        }}>
                        <Text
                          style={{
                            color: active ? '#fff' : colors.text,
                            fontWeight: '600',
                            fontSize: 12,
                          }}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    )
                  })}
                </RNView>

                {playMode === 'race_to' || playMode === 'best_of' ? (
                  <RNView className="mb-3 flex-row items-center justify-between">
                    <Text className="text-sm font-medium">
                      {playMode === 'race_to'
                        ? t('friendly_race_target')
                        : t('friendly_best_of_target')}
                    </Text>
                    <TextInput
                      value={playTarget}
                      onChangeText={setPlayTarget}
                      keyboardType="number-pad"
                      maxLength={2}
                      style={{
                        width: 64,
                        backgroundColor: inputBg,
                        borderColor,
                        borderWidth: 1,
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        color: colors.text,
                        textAlign: 'center',
                        fontWeight: '700',
                      }}
                    />
                  </RNView>
                ) : null}

                {sections.map((section, idx) => (
                  <RNView
                    key={section.key}
                    style={{
                      backgroundColor: inputBg,
                      borderColor,
                      borderWidth: 1,
                      borderRadius: 10,
                      padding: 12,
                      marginBottom: 10,
                    }}>
                    <RNView className="mb-2 flex-row items-center justify-between">
                      <Text className="text-sm font-bold">
                        {t('friendly_section_n', {n: idx + 1})}
                      </Text>
                      {sections.length > 1 ? (
                        <Pressable onPress={() => removeSection(section.key)}>
                          <MCI
                            name="trash-can-outline"
                            size={19}
                            color="#ef4444"
                          />
                        </Pressable>
                      ) : null}
                    </RNView>

                    <Text className="mb-1.5 text-xs font-semibold opacity-75">
                      {t('friendly_game_type')}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      className="mb-2">
                      {frameTypes.map(ft => {
                        const active = section.type === ft.short_name
                        return (
                          <Pressable
                            key={ft.short_name}
                            onPress={() =>
                              updateSection(section.key, prev => ({
                                ...prev,
                                type: ft.short_name,
                                label: ft.name,
                                playersPerGame: Math.max(
                                  1,
                                  Number(ft.no_players) || 1,
                                ),
                                games: Math.max(
                                  1,
                                  Number(ft.default_games) || 1,
                                ),
                                seriesMode:
                                  ft.default_series_mode === 'race_to'
                                    ? 'race_to'
                                    : 'best_of',
                                trackTons: ft.track_tons,
                                trackHeavyTons: ft.track_heavy_tons,
                                trackCloses: ft.track_closes,
                                trackBoardScore: ft.track_board_score,
                                showClose: ft.show_close,
                                showScore: ft.show_score,
                                showWin: ft.show_win,
                              }))
                            }
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 14,
                              marginRight: 6,
                              backgroundColor: active ? accentColor : cardBg,
                              borderWidth: 1,
                              borderColor: active ? accentColor : borderColor,
                            }}>
                            <Text
                              style={{
                                color: active ? '#fff' : colors.text,
                                fontWeight: active ? '700' : '500',
                                fontSize: 12,
                              }}>
                              {ft.name}
                            </Text>
                          </Pressable>
                        )
                      })}
                    </ScrollView>

                    {renderStepper(
                      t('friendly_games_in_section'),
                      section.frames,
                      1,
                      30,
                      val =>
                        updateSection(section.key, prev => ({
                          ...prev,
                          frames: val,
                        })),
                    )}
                    {renderStepper(
                      t('friendly_players_per_game'),
                      section.playersPerGame,
                      1,
                      8,
                      val =>
                        updateSection(section.key, prev => ({
                          ...prev,
                          playersPerGame: val,
                        })),
                    )}
                    {renderStepper(
                      t('friendly_legs_per_game'),
                      section.games,
                      1,
                      9,
                      val =>
                        updateSection(section.key, prev => ({
                          ...prev,
                          games: val,
                        })),
                    )}

                    {section.games > 1 ? (
                      <RNView className="mt-1.5 flex-row gap-2">
                        {(['best_of', 'race_to'] as const).map(sm => {
                          const active = section.seriesMode === sm
                          return (
                            <Pressable
                              key={sm}
                              onPress={() =>
                                updateSection(section.key, prev => ({
                                  ...prev,
                                  seriesMode: sm,
                                }))
                              }
                              style={{
                                flex: 1,
                                paddingVertical: 5,
                                borderRadius: 6,
                                alignItems: 'center',
                                backgroundColor: active ? accentColor : cardBg,
                                borderWidth: 1,
                                borderColor: active ? accentColor : borderColor,
                              }}>
                              <Text
                                style={{
                                  color: active ? '#fff' : colors.text,
                                  fontWeight: '600',
                                  fontSize: 11,
                                }}>
                                {sm === 'best_of'
                                  ? t('friendly_mode_best_of')
                                  : t('friendly_mode_race_to')}
                              </Text>
                            </Pressable>
                          )
                        })}
                      </RNView>
                    ) : null}
                  </RNView>
                ))}

                <Pressable
                  onPress={addSection}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 10,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderColor: accentColor,
                    backgroundColor: inputBg,
                  }}>
                  <MCI name="plus-circle-outline" size={18} color={accentColor} />
                  <Text style={{color: accentColor, fontWeight: '700', fontSize: 13}}>
                    {t('friendly_add_section')}
                  </Text>
                </Pressable>

                <RNView
                  style={{
                    marginTop: 12,
                    paddingTop: 12,
                    borderTopWidth: 1,
                    borderTopColor: borderColor,
                  }}>
                  <Text className="mb-1.5 text-xs font-semibold opacity-75">
                    {t('friendly_format_name_label')} *
                  </Text>
                  <TextInput
                    value={customFormatName}
                    onChangeText={setCustomFormatName}
                    onFocus={() =>
                      setTimeout(
                        () => scrollRef.current?.scrollToEnd({animated: true}),
                        120,
                      )
                    }
                    placeholder={t('friendly_format_name_placeholder')}
                    placeholderTextColor="#94a3b8"
                    maxLength={120}
                    style={{
                      backgroundColor: inputBg,
                      borderColor,
                      borderWidth: 1,
                      borderRadius: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      color: colors.text,
                      fontSize: 14,
                      marginBottom: 10,
                    }}
                  />
                  <Pressable
                    disabled={savingFormat}
                    onPress={handleSaveCustomFormat}
                    style={{
                      backgroundColor: accentColor,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 8,
                      alignItems: 'center',
                      opacity: savingFormat ? 0.6 : 1,
                    }}>
                    <Text
                      style={{
                        color: '#fff',
                        fontWeight: '700',
                        fontSize: 13,
                      }}>
                      {savingFormat
                        ? t('friendly_saving_format')
                        : t('friendly_save_format')}
                    </Text>
                  </Pressable>
                </RNView>
                  </RNView>
                )}
              </RNView>
            )}
          </RNView>

          <Button disabled={submitting} onPress={handleSubmit}>
            {submitting ? t('creating') : t('create_friendly_match')}
          </Button>
        </ScrollView>
        </KeyboardAvoidingView>
      )}

      <Modal
        visible={pickingSide !== null}
        animationType="slide"
        onRequestClose={() => setPickingSide(null)}>
        <View
          className="flex-1"
          style={{paddingTop: insets.top + 8, paddingBottom: insets.bottom}}>
          <RNView
            className="flex-row items-center justify-between px-4 pb-3"
            style={{borderBottomWidth: 1, borderBottomColor: borderColor}}>
            <Text className="text-lg font-bold">
              {pickingSide === 'home' ? t('home_team') : t('away_team')}
            </Text>
            <Pressable onPress={() => setPickingSide(null)}>
              <Text style={{color: accentColor, fontWeight: '700'}}>
                {t('close')}
              </Text>
            </Pressable>
          </RNView>
          <RNView className="p-3">
            <TextInput
              value={teamSearch}
              onChangeText={setTeamSearch}
              placeholder={t('search_teams')}
              placeholderTextColor="#94a3b8"
              style={{
                backgroundColor: cardBg,
                borderColor,
                borderWidth: 1,
                borderRadius: 8,
                paddingHorizontal: 12,
                paddingVertical: 10,
                color: colors.text,
              }}
            />
          </RNView>
          <ScrollView>
            {filteredTeams.map(tm => (
              <Pressable
                key={tm.id}
                onPress={() => {
                  if (pickingSide === 'home') {
                    setHome(prev => ({...prev, team: tm}))
                  } else if (pickingSide === 'away') {
                    setAway(prev => ({...prev, team: tm}))
                  }
                  setPickingSide(null)
                }}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  borderBottomWidth: 1,
                  borderBottomColor: borderColor,
                }}>
                <Text className="font-semibold">{tm.name}</Text>
                {tm.division_name ? (
                  <Text className="text-xs opacity-60">{tm.division_name}</Text>
                ) : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  )
}
