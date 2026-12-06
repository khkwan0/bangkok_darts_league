/* eslint-disable react-hooks/exhaustive-deps */
import {AdaptiveSplit} from '@/components/layout/AdaptiveSplit'
import {EmptySplitDetail} from '@/components/layout/EmptySplitDetail'
import Messages, {GroupMemberList} from '@/components/Messages'
import {Thread} from '@/components/Messages/types'
import {useLeagueContext} from '@/context/LeagueContext'
import {useAccount} from '@/hooks/useAccount'
import {useChatColors} from '@/components/Messages/chatTheme'
import {useIsRegularLayout} from '@/hooks/useLayoutMode'
import {setAppBadgeCount} from '@/lib/notifications'
import {useFocusEffect} from "expo-router/react-navigation"
import {useRouter} from 'expo-router'
import React from 'react'
import {useTranslation} from 'react-i18next'
import {ActivityIndicator, Alert, Pressable, TextInput, View} from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import {ThemedText as Text} from '@/components/ThemedText'
import MessagesThread from './[playerId]/index'

function normalizeThreads(rows: Thread[]): Thread[] {
  return rows.map(row => ({
    ...row,
    muted: Boolean(row.muted),
    pinned: Boolean(row.pinned),
    archived: Boolean(row.archived),
  }))
}

export default function MessagesScreen() {
  const account = useAccount()
  const {state, dispatch} = useLeagueContext()
  const [threads, setThreads] = React.useState<Thread[]>(
    normalizeThreads(state.messageThreads || []),
  )
  const [loading, setLoading] = React.useState(
    state.messageThreads.length === 0,
  )
  const [refreshing, setRefreshing] = React.useState(false)
  const {t} = useTranslation()
  const router = useRouter()
  const colors = useChatColors()
  const isRegular = useIsRegularLayout()
  const accountRef = React.useRef(account)
  const dispatchRef = React.useRef(dispatch)
  const hasFetchedRef = React.useRef(false)
  const [roster, setRoster] = React.useState<{
    title: string
    members: Array<{
      player_id: number
      nickname: string | null
      profile_picture?: string | null
      staff_role?: 'captain' | 'assistant' | null
    }>
  } | null>(null)
  const [tab, setTab] = React.useState<'all' | 'direct' | 'group' | 'archived'>('all')
  const [query, setQuery] = React.useState('')
  const [archivedThreads, setArchivedThreads] = React.useState<Thread[]>([])
  const [selectedThread, setSelectedThread] = React.useState<{
    playerId: number
    from: string
  } | null>(null)

  // Keep refs updated
  React.useEffect(() => {
    accountRef.current = account
    dispatchRef.current = dispatch
  }, [account, dispatch])

  // Update local threads when context threads change
  React.useEffect(() => {
    if (state.messageThreads.length > 0) {
      setThreads(normalizeThreads(state.messageThreads))
      setLoading(false)
    }
  }, [state.messageThreads])

  // Update badge whenever messageCount changes
  React.useEffect(() => {
    setAppBadgeCount(state.messageCount)
  }, [state.messageCount])

  // Initial fetch on mount if no cached data
  React.useEffect(() => {
    if (state.messageThreads.length === 0 && !hasFetchedRef.current) {
      const fetchInitialData = async () => {
        try {
          setLoading(true)
          const res = await account.GetMessageThreads()
          if (res.status === 'ok' && Array.isArray(res.data)) {
            const next = normalizeThreads(res.data)
            setThreads(next)
            dispatch({type: 'SET_MESSAGE_THREADS', payload: next})
            hasFetchedRef.current = true
          }
        } catch (e) {
          console.error('fetchThreads', e)
        } finally {
          setLoading(false)
        }
      }
      fetchInitialData()
    }
  }, [])

  useFocusEffect(
    React.useCallback(() => {
      // Refresh threads in background when screen comes into focus
      // but only if we already have cached data (to avoid flicker)
      if (state.messageThreads.length > 0) {
        const refreshData = async () => {
          setRefreshing(true)
          try {
            const res = await accountRef.current.GetMessageThreads()
            if (res.status === 'ok' && Array.isArray(res.data)) {
              const next = normalizeThreads(res.data)
              setThreads(next)
              dispatchRef.current({
                type: 'SET_MESSAGE_THREADS',
                payload: next,
              })
            }
          } catch (e) {
            console.error('refreshThreads', e)
          } finally {
            setRefreshing(false)
          }
        }
        refreshData()
      }
    }, [state.messageThreads.length]),
  )

  const handleThreadPress = (thread: Thread) => {
    const threadId = thread.other_player_id
    const from =
      thread.participant_name ||
      thread.participant_nickname ||
      thread.from ||
      thread.sender_nickname ||
      ''

    const conversationId = thread.conversation_id || thread.id
    if (conversationId) {
      router.push(`/messages/c/${conversationId}` as any)
      return
    }
    if (!threadId) return

    if (isRegular) {
      setSelectedThread({playerId: threadId, from})
      return
    }

    router.push({
      pathname: `/messages/${threadId}` as any,
      params: {from},
    })
  }

  // Folding closed / compact: keep hierarchy via stack push.
  const selectedThreadRef = React.useRef(selectedThread)
  React.useEffect(() => {
    selectedThreadRef.current = selectedThread
  }, [selectedThread])
  React.useEffect(() => {
    if (isRegular) return
    const sel = selectedThreadRef.current
    if (sel == null) return
    setSelectedThread(null)
    router.push({
      pathname: `/messages/${sel.playerId}` as any,
      params: {from: sel.from},
    })
  }, [isRegular])

  const handleThreadDelete = (thread: Thread) => {
    if (thread.system_key) return
    const conversationId = thread.conversation_id || thread.id
    if (conversationId) {
      void account.PostConversation(conversationId, {action: 'hide'})
      const next = threads.filter(
        t => (t.conversation_id || t.id) !== conversationId,
      )
      setThreads(next)
      dispatch({type: 'SET_MESSAGE_THREADS', payload: next})
      return
    }
    const otherPlayerId = thread.other_player_id
    if (otherPlayerId == null) return
    const next = threads.filter(t => t.other_player_id !== otherPlayerId)
    account.DeleteThread(otherPlayerId)
    dispatch({type: 'SET_MESSAGE_THREADS', payload: next})
  }

  const handleThreadMarkAllRead = async (thread: Thread) => {
    const otherPlayerId = thread.other_player_id
    if (otherPlayerId == null) return
    try {
      const res = await account.GetMessageHistory(String(otherPlayerId))
      if (res.status === 'ok' && Array.isArray(res.data)) {
        const unread = res.data.filter(
          (msg: {read_at?: string | null}) => !msg.read_at,
        )
        for (const msg of unread) {
          await account.MarkMessageAsRead(msg.id)
        }
        const threadsRes = await account.GetMessageThreads()
        if (threadsRes.status === 'ok' && Array.isArray(threadsRes.data)) {
          setThreads(threadsRes.data)
          dispatch({type: 'SET_MESSAGE_THREADS', payload: threadsRes.data})
        }
        const count = await account.GetUnreadMessageCount()
        if (count != null) {
          dispatch({type: 'SET_MESSAGE_COUNT', payload: count})
        }
        await setAppBadgeCount(count ?? 0)
      }
    } catch (e) {
      console.error('handleThreadMarkAllRead', e)
    }
  }

  React.useEffect(() => {
    if (tab !== 'archived') return
    void accountRef.current.GetConversations(true).then(res => {
      if (res?.status === 'ok' && Array.isArray(res.data)) setArchivedThreads(res.data)
    })
  }, [tab])

  const visibleThreads = React.useMemo(() => {
    const source = tab === 'archived' ? archivedThreads : threads
    const needle = query.trim().toLowerCase()
    const list = source.filter(thread => {
      if (tab === 'direct' && thread.kind !== 'direct') return false
      if (tab === 'group' && thread.kind !== 'group') return false
      if (!needle) return true
      const name = (thread.title || thread.other_player_nickname || '').toLowerCase()
      return name.includes(needle)
    })
    return [...list].sort((a, b) => {
      const pin = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
      if (pin !== 0) return pin
      const left = a.last_message_at ? new Date(a.last_message_at).getTime() : 0
      const right = b.last_message_at ? new Date(b.last_message_at).getTime() : 0
      return right - left
    })
  }, [archivedThreads, query, tab, threads])

  async function openRoster(thread: Thread) {
    const id = thread.conversation_id || thread.id
    if (!id) return
    const res = await account.OpenConversation(id)
    const conversation = res?.data?.conversation
    if (res?.status === 'ok' && conversation) {
      setRoster({
        title: conversation.title || thread.title || 'Group',
        members: conversation.members || [],
      })
    }
  }

  function handleBlockPlayer(thread: Thread) {
    if (thread.kind !== 'direct') return
    const playerId = thread.other_player_id
    if (!playerId) return
    const name = thread.title || thread.other_player_nickname || 'this player'
    Alert.alert(
      `Block ${name}?`,
      'You will no longer see their messages. They can still send, but you will not receive them.',
      [
        {
          text: 'Block',
          style: 'destructive',
          onPress: () => {
            void account.BlockPlayer(playerId).then(res => {
              if (res?.status !== 'ok') return
              const conversationId = thread.conversation_id || thread.id
              const next = threads.filter(row => {
                if (conversationId && (row.conversation_id || row.id) === conversationId) {
                  return false
                }
                return row.other_player_id !== playerId
              })
              setThreads(next)
              dispatch({type: 'SET_MESSAGE_THREADS', payload: next})
            })
          },
        },
        {text: 'Cancel', style: 'cancel'},
      ],
    )
  }

  const list = (
    <>
    <View style={{backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.line}}>
      <View style={{flexDirection: 'row', paddingHorizontal: 8, paddingTop: 8}}>
        {(
          [
            ['all', 'All'],
            ['direct', 'Chat'],
            ['group', 'Groups'],
            ['archived', 'Archived'],
          ] as const
        ).map(([id, label]) => (
          <Pressable key={id} onPress={() => setTab(id)} style={{paddingHorizontal: 10, paddingBottom: 8}}>
            <Text
              className="text-sm"
              style={{
                color: tab === id ? colors.accent : colors.muted,
                fontWeight: tab === id ? '700' : '500',
                borderBottomWidth: 2,
                borderBottomColor: tab === id ? colors.accent : 'transparent',
                paddingBottom: 6,
              }}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 10}}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search chat list"
          placeholderTextColor={colors.muted}
          style={{
            flex: 1,
            height: 36,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 8,
            paddingHorizontal: 12,
            color: colors.ink,
          }}
        />
        {refreshing ? <ActivityIndicator size="small" color={colors.muted} /> : null}
        <Pressable
          accessibilityLabel="Blocked"
          onPress={() => router.push('/messages/blocked' as any)}
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="ban-outline" size={22} color={colors.ink} />
        </Pressable>
        <Pressable
          accessibilityLabel="New group"
          onPress={() => router.push('/messages/new-group' as any)}
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accent,
          }}>
          <Ionicons name="add" size={22} color="#fff" />
        </Pressable>
      </View>
    </View>
    <Messages
      threads={visibleThreads}
      loading={loading}
      onThreadPress={handleThreadPress}
      onThreadDelete={handleThreadDelete}
      onThreadMarkAllRead={handleThreadMarkAllRead}
      onGroupMembers={thread => void openRoster(thread)}
      onBlockPlayer={handleBlockPlayer}
    />
    <GroupMemberList
      open={roster != null}
      title={roster?.title || 'Group'}
      members={roster?.members || []}
      onClose={() => setRoster(null)}
    />
    </>
  )

  return (
    <AdaptiveSplit
      list={list}
      detail={
        selectedThread ? (
          <MessagesThread
            key={selectedThread.playerId}
            embedPlayerId={selectedThread.playerId}
            embedFrom={selectedThread.from}
            embedded
          />
        ) : null
      }
      emptyDetail={
        <EmptySplitDetail message={t('select_a_conversation')} />
      }
    />
  )
}
