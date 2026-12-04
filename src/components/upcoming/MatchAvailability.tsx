import {
  availabilityPrompt,
  refreshAvailability,
  subscribeAvailability,
  subscribeAvailabilityLive,
  writeAvailabilityPrompt,
  type AvailabilityPrompt,
  type AvailabilityStatus,
} from '@/lib/matchAvailability'
import {useLeagueContext} from '@/context/LeagueContext'
import {useNetwork} from '@/hooks/useNetwork'
import {BANGKOK_ZONE} from '@/lib/bangkokTime'
import {DateTime} from 'luxon'
import * as Haptics from 'expo-haptics'
import React from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import {useTranslation} from 'react-i18next'
import {useFocusEffect} from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'

type RosterPerson = {id: number; name: string; note: string | null}
type Roster = {
  in: RosterPerson[]
  out: RosterPerson[]
  pending: RosterPerson[]
}

function placePerson(
  roster: Roster,
  person: {id: number; name: string; status: AvailabilityStatus; note: string | null},
): Roster {
  const without = (people: RosterPerson[]) => people.filter(row => row.id !== person.id)
  const next: Roster = {
    in: without(roster.in),
    out: without(roster.out),
    pending: without(roster.pending),
  }
  const row = {
    id: person.id,
    name: person.name,
    note: person.status === 'out' ? person.note : null,
  }
  if (person.status === 'in') next.in.push(row)
  else next.out.push(row)
  return next
}

function weekdayLabel(date: string | undefined, locale: string) {
  if (!date) return ''
  const raw = String(date).trim().replace(' ', 'T')
  const parsed = DateTime.fromISO(raw, {zone: BANGKOK_ZONE})
  const dt = parsed.isValid
    ? parsed
    : DateTime.fromJSDate(new Date(raw)).setZone(BANGKOK_ZONE)
  if (!dt.isValid) return ''
  return dt.setLocale(locale || 'en').toFormat('cccc')
}

export function MatchAvailability({
  matchId,
  date,
  accent,
  textColor,
  mutedColor,
  borderColor,
  surfaceColor,
  style,
}: {
  matchId: number
  date?: string
  accent: string
  textColor: string
  mutedColor: string
  borderColor: string
  surfaceColor: string
  style?: StyleProp<ViewStyle>
}) {
  const {t, i18n} = useTranslation()
  const {Get, Post} = useNetwork()
  const {state} = useLeagueContext()
  const userId = Number(state.user?.id || 0)
  const getRef = React.useRef(Get)
  const postRef = React.useRef(Post)
  getRef.current = Get
  postRef.current = Post
  const [, bump] = React.useState(0)
  const [editing, setEditing] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')
  const [note, setNote] = React.useState('')
  const [rosterOpen, setRosterOpen] = React.useState(false)
  const [roster, setRoster] = React.useState<Roster | null>(null)
  const [rosterError, setRosterError] = React.useState('')
  const [rosterLoading, setRosterLoading] = React.useState(false)
  const [reminding, setReminding] = React.useState(false)
  const [reminded, setReminded] = React.useState(false)

  React.useEffect(() => subscribeAvailability(() => bump(n => n + 1)), [])

  React.useEffect(
    () =>
      subscribeAvailabilityLive(notice => {
        if (notice.matchId !== matchId) return
        setRoster(current => (current ? placePerson(current, notice.person) : current))
      }),
    [matchId],
  )

  useFocusEffect(
    React.useCallback(() => {
      if (!userId || !matchId) return
      void refreshAvailability(getRef.current, userId, true)
    }, [userId, matchId]),
  )

  const prompt = availabilityPrompt(matchId)

  React.useEffect(() => {
    setNote(prompt?.note ?? '')
    if (!prompt?.mine) setEditing(true)
  }, [prompt?.matchId, prompt?.mine, prompt?.note])

  if (!userId || !prompt) return null

  const day = weekdayLabel(date, i18n.language)
  const showChoices = editing || !prompt.mine

  async function choose(status: AvailabilityStatus) {
    if (saving) return
    setSaving(true)
    setError('')
    void Haptics.selectionAsync()
    const res = await postRef.current(`/match/${matchId}/availability`, {
      status,
      note: status === 'out' ? note : '',
    })
    setSaving(false)
    if (res?.status === 'ok' && res.prompt) {
      writeAvailabilityPrompt(userId, res.prompt as AvailabilityPrompt)
      setEditing(false)
      return
    }
    setError(t('availability_failed'))
  }

  async function saveNote() {
    if (prompt?.mine !== 'out') return
    const res = await postRef.current(`/match/${matchId}/availability`, {
      status: 'out',
      note,
    })
    if (res?.status === 'ok' && res.prompt) {
      writeAvailabilityPrompt(userId, res.prompt as AvailabilityPrompt)
    }
  }

  async function openRoster() {
    setRosterOpen(true)
    setRosterLoading(true)
    setRosterError('')
    const res = await getRef.current(`/match/${matchId}/availability`)
    setRosterLoading(false)
    if (res?.status === 'ok') {
      setRoster({
        in: res.in || [],
        out: res.out || [],
        pending: res.pending || [],
      })
      return
    }
    setRoster(null)
    setRosterError(t('availability_failed'))
  }

  async function remind() {
    if (reminding || reminded) return
    setReminding(true)
    const res = await postRef.current(`/match/${matchId}/availability/remind`, {})
    setReminding(false)
    if (res?.status === 'ok' || res?.error === 'already_reminded') {
      setReminded(true)
    }
  }

  const sections: Array<{key: 'in' | 'out' | 'pending'; title: string}> = [
    {key: 'in', title: t('availability_heading_in')},
    {key: 'out', title: t('availability_heading_out')},
    {key: 'pending', title: t('availability_heading_pending')},
  ]

  return (
    <View
      style={[
        styles.wrap,
        {borderColor, backgroundColor: surfaceColor},
        style,
      ]}>
      <Text style={[styles.question, {color: textColor}]}>
        {day ? t('availability_playing', {day}) : t('availability_playing_plain')}
      </Text>

      {showChoices ? (
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => choose('in')}
            style={({pressed}) => ({
              opacity: saving ? 0.6 : pressed ? 0.85 : 1,
            })}>
            <View
              style={{
                backgroundColor: accent,
                borderColor: '#0F172A',
                borderWidth: 2,
                borderRadius: 999,
                minHeight: 48,
                paddingHorizontal: 22,
                paddingVertical: 12,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={styles.choiceOn}>{t('availability_in')}</Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => choose('out')}
            style={({pressed}) => ({
              opacity: saving ? 0.6 : pressed ? 0.85 : 1,
            })}>
            <View
              style={{
                backgroundColor: '#F8FAFC',
                borderColor: '#0F172A',
                borderWidth: 2,
                borderRadius: 999,
                minHeight: 48,
                paddingHorizontal: 22,
                paddingVertical: 12,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={[styles.choiceGhostText, {color: '#0F172A'}]}>
                {t('availability_out')}
              </Text>
            </View>
          </Pressable>
        </View>
      ) : (
        <View style={styles.answeredRow}>
          <View style={styles.answeredLabel}>
            {prompt.mine === 'in' ? (
              <Ionicons name="checkmark-circle" size={22} color="#16A34A" />
            ) : null}
            <Text style={[styles.answered, {color: textColor}]}>
              {prompt.mine === 'in'
                ? t('availability_you_in')
                : t('availability_you_out')}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditing(true)}
            hitSlop={8}>
            <Text style={[styles.change, {color: accent}]}>
              {t('availability_change')}
            </Text>
          </Pressable>
        </View>
      )}

      {prompt.mine === 'out' ? (
        <TextInput
          value={note}
          onChangeText={value => setNote(value.slice(0, 80))}
          onEndEditing={() => void saveNote()}
          placeholder={t('availability_note')}
          placeholderTextColor={mutedColor}
          style={[
            styles.note,
            {color: textColor, borderColor, backgroundColor: surfaceColor},
          ]}
        />
      ) : null}

      {prompt.isCaptain && prompt.counts ? (
        <Pressable accessibilityRole="button" onPress={() => void openRoster()}>
          <Text style={[styles.counts, {color: accent}]}>
            {t('availability_counts', {
              inCount: prompt.counts.in,
              outCount: prompt.counts.out,
              pendingCount: prompt.counts.pending,
            })}
          </Text>
        </Pressable>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal
        visible={rosterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setRosterOpen(false)}>
        <View style={styles.modalFill}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setRosterOpen(false)}
          />
          <View style={[styles.sheet, {backgroundColor: surfaceColor}]}>
            <Text style={[styles.sheetTitle, {color: textColor}]}>
              {t('availability_roster')}
            </Text>
            {rosterLoading ? (
              <ActivityIndicator color={accent} style={{marginVertical: 24}} />
            ) : rosterError ? (
              <Text style={styles.error}>{rosterError}</Text>
            ) : (
              <ScrollView style={{maxHeight: 360}}>
                {sections.map(section => {
                  const people = roster?.[section.key] ?? []
                  return (
                    <View key={section.key} style={styles.section}>
                      <Text style={[styles.sectionTitle, {color: mutedColor}]}>
                        {section.title}
                      </Text>
                      {people.length === 0 ? (
                        <Text style={[styles.person, {color: mutedColor}]}>
                          {t('availability_none')}
                        </Text>
                      ) : (
                        people.map(person => (
                          <View key={person.id} style={styles.personBlock}>
                            {section.key === 'in' ? (
                              <Ionicons
                                name="checkmark-circle"
                                size={18}
                                color="#16A34A"
                              />
                            ) : null}
                            <View style={styles.personText}>
                              <Text style={[styles.person, {color: textColor}]}>
                                {person.name}
                              </Text>
                              {person.note ? (
                                <Text style={[styles.personNote, {color: mutedColor}]}>
                                  {person.note}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                        ))
                      )}
                    </View>
                  )
                })}
              </ScrollView>
            )}
            {(roster?.pending.length ?? 0) > 0 ? (
              <Pressable
                accessibilityRole="button"
                disabled={reminding || reminded}
                onPress={() => void remind()}
                style={({pressed}) => [
                  styles.remind,
                  {
                    backgroundColor: accent,
                    opacity: reminding || reminded ? 0.6 : pressed ? 0.85 : 1,
                  },
                ]}>
                <Text style={styles.choiceOn}>
                  {reminded ? t('availability_reminded') : t('availability_remind')}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setRosterOpen(false)}
              style={styles.close}>
              <Text style={[styles.change, {color: accent}]}>
                {t('availability_close')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  question: {
    fontSize: 15,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  choice: {
    borderRadius: 999,
    borderWidth: 2,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  choiceOn: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  choiceGhostText: {
    fontSize: 16,
    fontWeight: '700',
  },
  answeredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  answeredLabel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  answered: {
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  change: {
    fontSize: 15,
    fontWeight: '700',
  },
  note: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 52,
    fontSize: 17,
  },
  counts: {
    fontSize: 14,
    fontWeight: '700',
  },
  error: {
    color: '#DC2626',
    fontSize: 13,
  },
  modalFill: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 8,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  section: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  personBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 3,
  },
  personText: {
    flex: 1,
  },
  person: {
    fontSize: 16,
  },
  personNote: {
    fontSize: 13,
    marginTop: 1,
  },
  remind: {
    borderRadius: 12,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  close: {
    alignItems: 'center',
    paddingVertical: 8,
  },
})
