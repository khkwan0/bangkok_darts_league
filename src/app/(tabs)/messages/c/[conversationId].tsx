import MessageReactions, {
  ReactionEmojiBar,
  confirmUnsendReaction,
  summarizeReactionRows,
} from '@/components/Messages/MessageReactions'
import MessageLinkBody from '@/components/Messages/MessageLinkBody'
import MessageImageGrid from '@/components/Messages/MessageImageGrid'
import MessageSticker from '@/components/Messages/MessageSticker'
import VoiceMessagePlayer from '@/components/Messages/VoiceMessagePlayer'
import {GroupMemberList} from '@/components/Messages'
import SpeechLevelMeter from '@/components/SpeechLevelMeter'
import {useTranslation} from 'react-i18next'
import {MessageSocketDot} from '@/components/Messages/MessageSocketStatus'
import {
  speechLangFromI18n,
  useSpeechDictate,
} from '@/hooks/useSpeechDictate'
import * as Clipboard from 'expo-clipboard'
import {ThemedText as Text} from '@/components/ThemedText'
import config from '@/config'
import {useChatColors} from '@/components/Messages/chatTheme'
import {useLeagueContext} from '@/context/LeagueContext'
import {useAccount} from '@/hooks/useAccount'
import {useHideTabBar} from '@/hooks/useHideTabBar'
import {
  latestCachedMessageId,
  mergeThreadMessages,
  readThreadCache,
  writeThreadCache,
} from '@/lib/messageThreadCache'
import {createSocketClient, loadSocketAuth} from '@/lib/socketAuth'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import Ionicons from '@expo/vector-icons/Ionicons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {useLocalSearchParams, useNavigation, useRouter} from 'expo-router'
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio'
import * as ImagePicker from 'expo-image-picker'
import React, {useEffect, useLayoutEffect, useState} from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text as RNText,
  TextInput,
  TouchableOpacity,
  View as Box,
} from 'react-native'
import {Pressable as GHPressable} from 'react-native-gesture-handler'
import type {Socket} from 'socket.io-client'

type ChatMessage = {
  id: number
  from_player_id: number
  kind: string
  message: string
  created_at?: string
  unsent_at?: string | null
  read_at?: string | null
  sender_nickname: string | null
  sender_profile_picture?: string | null
  staff_role?: 'captain' | 'assistant' | null
  sticker: {
    image_url: string
    key?: string | null
    label: string
    animated?: boolean
  } | null
  attachments: Array<{id: number; kind: string; filename: string; url: string}>
  reply: {
    id?: number
    from_player_id?: number
    sender_nickname: string | null
    sender_profile_picture?: string | null
    message: string
    kind: string
  } | null
  read_count: number
  reactions?: Array<{emoji: string; count: number; mine: boolean}>
  link_preview: {
    url: string
    title: string | null
    description?: string | null
    image?: string | null
    site?: string | null
  } | null
}

type ReplyMember = {
  player_id: number
  nickname: string | null
  profile_picture?: string | null
}

function formatMsgTime(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const hours = date.getHours()
  const minutes = date.getMinutes()
  const hh = hours < 10 ? `0${hours}` : String(hours)
  const mm = minutes < 10 ? `0${minutes}` : String(minutes)
  return `${hh}:${mm}`
}

function applyReadReceipt(
  messages: ChatMessage[],
  event: {playerId: number; messageId: number; previousMessageId?: number},
  meId: number,
  setReadAt: boolean,
): ChatMessage[] {
  const previous = Number(event.previousMessageId) || 0
  const upTo = Number(event.messageId) || 0
  if (upTo <= previous) return messages
  const now = new Date().toISOString()
  return messages.map(item => {
    if (item.from_player_id === event.playerId) return item
    if (item.id <= previous || item.id > upTo) return item
    return {
      ...item,
      read_count: (item.read_count || 0) + 1,
      read_at:
        setReadAt && item.from_player_id === meId && !item.read_at
          ? now
          : item.read_at,
    }
  })
}

function oneLineQuote(item: ChatMessage): string {
  const text = String(item.message || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text) return text
  if (item.sticker) return 'Sticker'
  const file = item.attachments?.[0]
  if (file?.kind === 'image') return 'Photo'
  if (file?.kind === 'audio') return 'Voice message'
  if (file) return file.filename || 'Attachment'
  return item.kind || 'Message'
}

function replyPreviewText(reply: NonNullable<ChatMessage['reply']>): string {
  const text = String(reply.message || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text) return text
  if (reply.kind === 'sticker') return 'Sticker'
  if (reply.kind === 'image') return 'Photo'
  if (reply.kind === 'audio') return 'Voice message'
  if (reply.kind === 'unsent') return 'Unsent message'
  return reply.kind || 'Message'
}

function resolveReplyPicture(
  reply: NonNullable<ChatMessage['reply']>,
  messages: ChatMessage[],
  members: ReplyMember[] = [],
): string | null {
  if (reply.sender_profile_picture) return reply.sender_profile_picture
  const quoted =
    (reply.id ? messages.find(item => item.id === reply.id) : null) || null
  if (quoted?.sender_profile_picture) return quoted.sender_profile_picture
  const byId =
    reply.from_player_id != null
      ? members.find(member => member.player_id === reply.from_player_id)
      : null
  if (byId?.profile_picture) return byId.profile_picture
  if (quoted?.from_player_id) {
    const byQuoted = members.find(
      member => member.player_id === quoted.from_player_id,
    )
    if (byQuoted?.profile_picture) return byQuoted.profile_picture
  }
  const byName = members.find(
    member =>
      member.nickname &&
      reply.sender_nickname &&
      member.nickname === reply.sender_nickname,
  )
  return byName?.profile_picture || null
}

function ReplyQuote({
  name,
  picture,
  preview,
  accent,
  ink,
  muted,
  dark,
}: {
  name: string
  picture: string | null
  preview: string
  accent: string
  ink: string
  muted: string
  dark: boolean
}) {
  return (
    <Box
      style={{
        marginBottom: 6,
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderLeftWidth: 3,
        borderLeftColor: accent,
        borderRadius: 6,
        backgroundColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
        gap: 2,
      }}>
      <Box style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
        {picture ? (
          <Image
            source={{uri: config.profileUrl + picture}}
            style={{width: 20, height: 20, borderRadius: 10}}
          />
        ) : (
          <Box
            style={{
              width: 20,
              height: 20,
              borderRadius: 10,
              backgroundColor: accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <RNText style={{color: '#fff', fontWeight: '700', fontSize: 10}}>
              {(name.trim()[0] || '?').toUpperCase()}
            </RNText>
          </Box>
        )}
        <Text
          numberOfLines={1}
          style={{flexShrink: 1, fontSize: 12, fontWeight: '600', color: ink}}>
          {name}
        </Text>
      </Box>
      <Text numberOfLines={1} style={{fontSize: 12, color: muted}}>
        {preview}
      </Text>
    </Box>
  )
}

function readStatusParts(item: ChatMessage, isGroup: boolean) {
  if (!(item.read_count > 0)) return {label: '', when: ''}
  if (isGroup) return {label: `Read ${item.read_count}`, when: ''}
  return {label: 'Read', when: formatMsgTime(item.read_at)}
}

function mediaUrl(path: string, apiBase: string) {
  const origin = apiBase.replace(/\/api\/?$/, '')
  return origin + path
}

function StaffAvatar({
  name,
  picture,
  staff,
  accent,
  border,
  onLongPress,
}: {
  name: string
  picture?: string | null
  staff?: 'captain' | 'assistant' | null
  accent: string
  border: string
  onLongPress?: () => void
}) {
  const letter = (name.trim()[0] || '?').toUpperCase()
  const body = (
    <Box style={{width: 36, height: 36, backgroundColor: 'transparent'}}>
      {picture ? (
        <Image
          source={{uri: config.profileUrl + picture}}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: accent,
          }}
        />
      ) : (
        <Box
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <RNText style={{color: '#fff', fontWeight: '700', fontSize: 13}}>{letter}</RNText>
        </Box>
      )}
      {staff === 'captain' || staff === 'assistant' ? (
        <Box
          accessibilityLabel={staff === 'captain' ? 'Captain' : 'Assistant'}
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: 16,
            height: 16,
            borderRadius: 8,
            backgroundColor: staff === 'captain' ? '#b45309' : '#0369a1',
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 2,
            borderColor: border,
          }}>
          <RNText style={{color: '#fff', fontSize: 9, fontWeight: '700'}}>
            {staff === 'captain' ? 'C' : 'A'}
          </RNText>
        </Box>
      ) : null}
    </Box>
  )
  if (!onLongPress) return body
  return (
    <Pressable onLongPress={onLongPress} delayLongPress={350} hitSlop={4}>
      {body}
    </Pressable>
  )
}

function confirmBlockPlayer(name: string, onBlock: () => void) {
  Alert.alert(
    `Block ${name}?`,
    'You will no longer see their messages. They can still send, but you will not receive them.',
    [
      {text: 'Block', style: 'destructive', onPress: onBlock},
      {text: 'Cancel', style: 'cancel'},
    ],
  )
}

/** Emoji with a prohibition circle when the setting is off. */
function SlashEmoji({emoji, off, color}: {emoji: string; off: boolean; color: string}) {
  return (
    <Box style={{width: 24, height: 24, alignItems: 'center', justifyContent: 'center'}}>
      <RNText style={{fontSize: 18, lineHeight: 22}}>{emoji}</RNText>
      {off ? (
        <Box
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 20,
            height: 20,
            borderRadius: 10,
            borderWidth: 2,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Box
            style={{
              position: 'absolute',
              width: 18,
              height: 2,
              borderRadius: 1,
              backgroundColor: color,
              transform: [{rotate: '-45deg'}],
            }}
          />
        </Box>
      ) : null}
    </Box>
  )
}

type Detail = {
  id: number
  kind: string
  title: string | null
  photo?: string | null
  muted: boolean
  speak_muted?: boolean
  pinned: boolean
  role: string
  system_key?: string | null
  last_read_message_id?: number
  can_edit_photo?: boolean
  can_mute_members?: boolean
  blocked_player_ids?: number[]
  members: Array<{
    player_id: number
    nickname: string | null
    role: string
    profile_picture?: string | null
    staff_role?: 'captain' | 'assistant' | null
    speak_muted?: boolean
  }>
}

function chatAvatarUri(photo: string | null | undefined, apiBase: string) {
  if (!photo) return null
  if (/^https?:\/\//i.test(photo)) return photo
  if (photo.startsWith('/')) return mediaUrl(photo, apiBase)
  return config.profileUrl + photo
}

function firstUnreadIndex(messages: ChatMessage[], lastReadMessageId: number, myId: number) {
  const watermark = Number(lastReadMessageId) || 0
  return messages.findIndex(
    item =>
      item.id > watermark &&
      item.kind !== 'system' &&
      item.kind !== 'unsent' &&
      item.from_player_id !== myId,
  )
}

export default function ConversationScreen() {
  const params = useLocalSearchParams<{conversationId: string}>()
  const conversationId = Number(params.conversationId)
  const account = useAccount()
  const navigation = useNavigation()
  const {state} = useLeagueContext()
  const {i18n} = useTranslation()
  const colors = useChatColors()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  useHideTabBar()
  const me = Number(state.user?.id) || 0
  const [title, setTitle] = useState('Chat')
  const [detail, setDetail] = useState<Detail | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [text, setText] = useState('')
  const [pendingImages, setPendingImages] = useState<
    Array<{key: string; localUri: string; mime: string; name: string; progress: number | null}>
  >([])
  const [sendingMedia, setSendingMedia] = useState(false)
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [reactFor, setReactFor] = useState<number | null>(null)
  const [stickers, setStickers] = useState<
    Array<{
      id: number
      image_url: string
      key?: string | null
      label: string
      animated?: boolean
    }>
  >([])
  const [showStickers, setShowStickers] = useState(false)
  const [suggestions, setSuggestions] = useState<
    Array<{
      id: number
      image_url: string
      key?: string | null
      label: string
      animated?: boolean
    }>
  >([])
  const audioRecorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  })
  const recorderState = useAudioRecorderState(audioRecorder, 100)
  const [recordingMode, setRecordingMode] = useState<'voice' | null>(null)
  const textRef = React.useRef(text)
  React.useEffect(() => {
    textRef.current = text
  }, [text])
  const {
    listening: isDictating,
    level: dictateLevel,
    toggle: toggleDictate,
    stop: stopDictate,
  } = useSpeechDictate({
    lang: speechLangFromI18n(i18n.language),
    getBaseline: () => textRef.current,
    onTranscript: setText,
    disabled: sendingMedia || recordingMode === 'voice',
  })
  const [token, setToken] = useState('')
  const [apiBase, setApiBase] = useState(config.apiUrl || '')
  const socketRef = React.useRef<Socket | null>(null)
  const listRef = React.useRef<FlatList<ChatMessage>>(null)
  const pendingScrollToEnd = React.useRef(false)
  const unreadAnchorId = React.useRef<number | null>(null)
  const reactForRef = React.useRef<number | null>(null)
  const reactBarRef = React.useRef<React.ElementRef<typeof Box> | null>(null)
  const suppressReactOpenRef = React.useRef(false)
  const reactBarFrame = React.useRef<{
    x: number
    y: number
    width: number
    height: number
  } | null>(null)

  React.useEffect(() => {
    reactForRef.current = reactFor
    if (reactFor == null) {
      reactBarFrame.current = null
      return
    }
    const timer = setTimeout(() => {
      reactBarRef.current?.measureInWindow?.((x, y, width, height) => {
        reactBarFrame.current = {x, y, width, height}
      })
    }, 16)
    return () => clearTimeout(timer)
  }, [reactFor])

  function closeReactPickerIfOutside(pageX: number, pageY: number) {
    if (reactForRef.current == null) return
    const frame = reactBarFrame.current
    if (frame) {
      const inside =
        pageX >= frame.x &&
        pageX <= frame.x + frame.width &&
        pageY >= frame.y &&
        pageY <= frame.y + frame.height
      if (inside) return
    }
    suppressReactOpenRef.current = true
    setReactFor(null)
    requestAnimationFrame(() => {
      suppressReactOpenRef.current = false
    })
  }
  const [syncing, setSyncing] = useState(false)
  const [keyboardHeight, setKeyboardHeight] = useState(0)
  const [composerHeight, setComposerHeight] = useState(90)

  useEffect(() => {
    // Android is edge-to-edge and no longer resizes for the keyboard.
    // Same lift formula as the older chat screens: keyboard + half the composer.
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const showSub = Keyboard.addListener(showEvent, event => {
      const height = event.endCoordinates.height
      setKeyboardHeight(
        Platform.OS === 'android' ? height + composerHeight / 2 : height,
      )
    })
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0))
    return () => {
      showSub.remove()
      hideSub.remove()
    }
  }, [composerHeight])

  function markUnreadAnchor(nextMessages: ChatMessage[], nextDetail: Detail | null) {
    const idx = firstUnreadIndex(
      nextMessages,
      Number(nextDetail?.last_read_message_id) || 0,
      me,
    )
    unreadAnchorId.current = idx >= 0 ? nextMessages[idx].id : null
  }

  function scrollThreadToEnd() {
    listRef.current?.scrollToEnd({animated: false})
  }

  function requestScrollToEnd() {
    pendingScrollToEnd.current = true
    scrollThreadToEnd()
    requestAnimationFrame(() => {
      scrollThreadToEnd()
      setTimeout(scrollThreadToEnd, 50)
      setTimeout(scrollThreadToEnd, 150)
      setTimeout(() => {
        scrollThreadToEnd()
        pendingScrollToEnd.current = false
      }, 350)
    })
  }

  async function load(options?: {markRead?: boolean}) {
    const playerId = me || Number(state.user?.id) || 0
    let localMessages = messages
    let localDetail = detail

    if (options?.markRead && playerId) {
      const cached = await readThreadCache<ChatMessage, Detail>(playerId, conversationId)
      if (cached?.messages?.length) {
        localMessages = cached.messages
        localDetail = cached.conversation
        setTitle(cached.conversation?.title || 'Chat')
        setDetail(cached.conversation)
        setMessages(cached.messages)
        markUnreadAnchor(cached.messages, cached.conversation)
        requestScrollToEnd()
      }
    }

    const cacheNeedsFull = localMessages.some(
      row =>
        (row.kind === 'unsent' || row.unsent_at) &&
        !row.message &&
        !row.sticker &&
        !(row.attachments && row.attachments.length),
    )
    const after =
      options?.markRead && localMessages.length > 0 && !cacheNeedsFull
        ? latestCachedMessageId(localMessages)
        : 0
    setSyncing(true)
    try {
      const res = await account.OpenConversation(
        conversationId,
        undefined,
        after > 0 ? after : undefined,
      )
      if (res?.status === 'ok') {
        const fetched: ChatMessage[] = res.data.messages || []
        const nextDetail = res.data.conversation || localDetail
        const nextMessages =
          after > 0 ? mergeThreadMessages(localMessages, fetched) : fetched
        setTitle(nextDetail?.title || 'Chat')
        setDetail(nextDetail)
        setMessages(nextMessages)
        if (playerId) {
          void writeThreadCache(playerId, conversationId, nextMessages, nextDetail)
        }
        if (options?.markRead) {
          markUnreadAnchor(nextMessages, nextDetail)
          requestScrollToEnd()
          await account.PostConversation(conversationId, {action: 'read'})
        }
      }
    } finally {
      setSyncing(false)
      if (options?.markRead) requestScrollToEnd()
    }
  }

  function onThreadContentSizeChange() {
    if (pendingScrollToEnd.current) scrollThreadToEnd()
  }

  const memberCount = detail?.kind === 'group' ? detail.members.length : 0
  const headerPhoto = detail?.photo || null
  const headerAvatarUri = chatAvatarUri(headerPhoto, apiBase)
  const headerAuth = token ? {Authorization: `Bearer ${token}`} : undefined
  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <Box style={{flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 280}}>
          <Box
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              overflow: 'hidden',
              backgroundColor: colors.card,
            }}>
            {headerAvatarUri ? (
              <Image
                source={{uri: headerAvatarUri, headers: headerAuth}}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: colors.card,
                }}
              />
            ) : (
              <Box
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: colors.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <RNText style={{color: '#fff', fontWeight: '700', fontSize: 12}}>
                  {(title.trim()[0] || '?').toUpperCase()}
                </RNText>
              </Box>
            )}
          </Box>
          <MessageSocketDot />
          {syncing ? <ActivityIndicator size="small" color={colors.muted} /> : null}
          {memberCount > 0 ? (
            <Pressable onPress={() => setMembersOpen(true)} style={{flexShrink: 1}}>
              <RNText numberOfLines={1} style={{color: colors.ink, fontSize: 17, fontWeight: '600'}}>
                {`${title} (${memberCount})`}
              </RNText>
            </Pressable>
          ) : (
            <RNText numberOfLines={1} style={{color: colors.ink, fontSize: 17, fontWeight: '600', flexShrink: 1}}>
              {title}
            </RNText>
          )}
        </Box>
      ),
      headerRight: () => (
        <Pressable
          accessibilityLabel="Details"
          onPress={() => setDetailsOpen(true)}
          style={{paddingHorizontal: 8}}>
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.ink} />
        </Pressable>
      ),
    })
  }, [
    navigation,
    title,
    colors.ink,
    colors.accent,
    colors.muted,
    memberCount,
    syncing,
    headerAvatarUri,
    headerAuth,
    colors.card,
  ])

  useEffect(() => {
    void AudioModule.requestRecordingPermissionsAsync().then(status => {
      if (status.granted) {
        void setAudioModeAsync({playsInSilentMode: true, allowsRecording: true})
      }
    })
  }, [])

  useEffect(() => {
    if (showStickers || text.trim().length < 2 || !token) {
      setSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      const base = apiBase.replace(/\/$/, '')
      void fetch(`${base}/message/stickers?q=${encodeURIComponent(text)}&lang=en`, {
        headers: {Authorization: `Bearer ${token}`},
      })
        .then(res => res.json())
        .then(data => {
          if (data.status === 'ok') setSuggestions(data.data)
        })
        .catch(() => undefined)
    }, 250)
    return () => clearTimeout(timer)
  }, [text, showStickers, token, apiBase])

  useEffect(() => {
    void load({markRead: true})
    void AsyncStorage.getItem('jwt').then(value => setToken(value || ''))
    void AsyncStorage.getItem('api_url').then(value => {
      if (value) setApiBase(value)
    })
  }, [conversationId])

  useEffect(() => {
    let socket: Socket | null = null
    let cancelled = false
    void (async () => {
      const auth = await loadSocketAuth({apiUrl: apiBase})
      if (cancelled) return
      socket = createSocketClient(config.webSocketUrl, auth)
      socketRef.current = socket
      socket.on('conversation-event', (event: {
        type: string
        conversationId: number
        message?: ChatMessage
        messageId?: number
        playerId?: number
        previousMessageId?: number
        rows?: Array<{emoji: string; player_id: number}>
        reactions?: ChatMessage['reactions']
        pinned?: boolean
        muted?: boolean
        archived?: boolean
      }) => {
        if (event.conversationId !== conversationId) return
        // Never reload+mark-read on read receipts — two open clients would ping-pong.
        if (event.type === 'typing') return
        if (event.type === 'flags') {
          setDetail(current =>
            current
              ? {
                  ...current,
                  ...(typeof event.pinned === 'boolean' ? {pinned: event.pinned} : null),
                  ...(typeof event.muted === 'boolean' ? {muted: event.muted} : null),
                  ...(typeof event.archived === 'boolean' ? {archived: event.archived} : null),
                }
              : current,
          )
          return
        }
        if (event.type === 'read') {
          const readerId = Number(event.playerId) || 0
          const messageId = Number(event.messageId) || 0
          const previousMessageId = Number(event.previousMessageId) || 0
          if (!readerId || !messageId || readerId === me) return
          setMessages(current => {
            const next = applyReadReceipt(
              current,
              {playerId: readerId, messageId, previousMessageId},
              me || 0,
              detail?.kind === 'direct',
            )
            if (me) void writeThreadCache(me, conversationId, next, detail)
            return next
          })
          return
        }
        if (event.type === 'message' && event.message) {
          setMessages(current => {
            const next = current.some(item => item.id === event.message!.id)
              ? current
              : [...current, event.message!]
            if (me) void writeThreadCache(me, conversationId, next, detail)
            return next
          })
          requestScrollToEnd()
          void account.PostConversation(conversationId, {action: 'read'})
          return
        }
        if (event.type === 'reaction' && event.messageId) {
          const nextReactions = Array.isArray(event.rows)
            ? summarizeReactionRows(event.rows, me)
            : event.reactions || []
          setMessages(current => {
            const next = current.map(item =>
              item.id === event.messageId ? {...item, reactions: nextReactions} : item,
            )
            if (me) void writeThreadCache(me, conversationId, next, detail)
            return next
          })
          return
        }
        if (event.type === 'unsent' && event.messageId) {
          const unsentAt =
            (event as {unsentAt?: string}).unsentAt || new Date().toISOString()
          const serverMessage = (event as {message?: ChatMessage}).message
          setMessages(current => {
            const next = current.flatMap(item => {
              if (item.id !== event.messageId) return [item]
              // Recipients drop the bubble; sender keeps content + Unsent stamp.
              if (me && item.from_player_id === me) {
                if (serverMessage) {
                  return [{...item, ...serverMessage, kind: 'unsent' as const}]
                }
                return [{...item, kind: 'unsent' as const, unsent_at: unsentAt}]
              }
              return []
            })
            if (me) void writeThreadCache(me, conversationId, next, detail)
            return next
          })
          return
        }
        void load({markRead: false})
      })
      socket.on('connect', () => {
        socket?.emit('join', `conversation:${conversationId}`)
      })
      socket.connect()
    })()
    return () => {
      cancelled = true
      socket?.disconnect()
    }
  }, [conversationId, apiBase])

  async function send(extra?: {stickerId?: number; attachmentIds?: number[]; body?: string}) {
    if (detail?.speak_muted) {
      Alert.alert('You are muted in this chat')
      return
    }
    if (sendingMedia) return
    const body = extra?.body ?? text.trim()
    let attachmentIds = extra?.attachmentIds || []
    if (!extra?.stickerId && !attachmentIds.length && pendingImages.length > 0) {
      setSendingMedia(true)
      setPendingImages(current =>
        current.map(row => ({...row, progress: row.progress == null ? 0 : row.progress})),
      )
      try {
        const uploadedIds: number[] = []
        for (const pending of pendingImages) {
          setPendingImages(current =>
            current.map(row =>
              row.key === pending.key ? {...row, progress: 0} : row,
            ),
          )
          const uploaded = await account.UploadChatFile(
            pending.localUri,
            pending.name,
            pending.mime,
            (ratio: number) => {
              setPendingImages(current =>
                current.map(row =>
                  row.key === pending.key ? {...row, progress: ratio} : row,
                ),
              )
            },
          )
          const id = uploaded?.data?.[0]?.id
          if (uploaded?.status !== 'ok' || !id) {
            Alert.alert('Could not upload photo')
            setPendingImages(current =>
              current.map(row =>
                row.key === pending.key ? {...row, progress: null} : row,
              ),
            )
            return
          }
          uploadedIds.push(id)
          setPendingImages(current =>
            current.map(row =>
              row.key === pending.key ? {...row, progress: 1} : row,
            ),
          )
        }
        attachmentIds = uploadedIds
      } finally {
        setSendingMedia(false)
      }
    }
    if (!body && !extra?.stickerId && !attachmentIds.length) return
    const res = await account.PostConversation(conversationId, {
      message: body,
      replyTo: replyTo?.id,
      stickerId: extra?.stickerId,
      attachmentIds,
      clientKey: `${Date.now()}`,
    })
    if (res?.error === 'speak_muted') {
      Alert.alert('You are muted in this chat')
      setDetail(current => (current ? {...current, speak_muted: true} : current))
      return
    }
    if (res?.status === 'ok' && res.data) {
      const sent: ChatMessage = {
        ...res.data,
        // Ensure the quoted preview is present even if the payload omitted it.
        reply: res.data.reply
          ? {
              ...res.data.reply,
              id: res.data.reply.id ?? replyTo?.id,
              from_player_id:
                res.data.reply.from_player_id ?? replyTo?.from_player_id,
              sender_profile_picture:
                res.data.reply.sender_profile_picture ||
                replyTo?.sender_profile_picture ||
                null,
            }
          : replyTo
            ? {
                id: replyTo.id,
                from_player_id: replyTo.from_player_id,
                sender_nickname: replyTo.sender_nickname,
                sender_profile_picture: replyTo.sender_profile_picture ?? null,
                message: oneLineQuote(replyTo),
                kind: replyTo.kind,
              }
            : null,
      }
      setMessages(current => {
        const next = current.some(item => item.id === sent.id)
          ? current
          : [...current, sent]
        if (me) void writeThreadCache(me, conversationId, next, detail)
        return next
      })
      requestScrollToEnd()
      setText('')
      setPendingImages([])
      setReplyTo(null)
      setShowStickers(false)
    }
  }

  async function pickImage() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 10,
    })
    if (result.canceled || !result.assets?.length) return
    setPendingImages(current => [
      ...current,
      ...result.assets.map((asset, index) => ({
        key: `${asset.uri}-${Date.now()}-${index}`,
        localUri: asset.uri,
        mime: asset.mimeType || 'image/jpeg',
        name: asset.fileName || `photo-${Date.now()}-${index}.jpg`,
        progress: null as number | null,
      })),
    ])
  }

  async function ensureMicPermission() {
    const status = await AudioModule.requestRecordingPermissionsAsync()
    if (!status.granted) {
      Alert.alert(
        'Microphone needed',
        'Allow microphone access to send a voice message.',
      )
      return false
    }
    await setAudioModeAsync({playsInSilentMode: true, allowsRecording: true})
    return true
  }

  async function startVoiceRecording() {
    if (sendingMedia || isDictating) return
    if (recorderState.isRecording) {
      await audioRecorder.stop()
      setRecordingMode(null)
    }
    if (!(await ensureMicPermission())) return
    setRecordingMode('voice')
    await audioRecorder.prepareToRecordAsync({
      ...RecordingPresets.HIGH_QUALITY,
      isMeteringEnabled: true,
    })
    audioRecorder.record()
  }

  async function finishVoiceMessage() {
    await audioRecorder.stop()
    setRecordingMode(null)
    const uri = audioRecorder.uri
    if (!uri) return
    const uploaded = await account.UploadChatFile(uri, 'voice.m4a', 'audio/mp4')
    if (uploaded?.status === 'ok') {
      await send({
        attachmentIds: uploaded.data.map((file: {id: number}) => file.id),
        body: '',
      })
    }
  }

  const isVoiceRecording =
    recordingMode === 'voice' && recorderState.isRecording
  const inputLevel = (() => {
    if (isDictating) return dictateLevel
    if (!isVoiceRecording) return 0
    const db = recorderState.metering
    if (db == null || !Number.isFinite(db)) return 0.15
    return Math.max(0, Math.min(1, (db + 55) / 55))
  })()

  const headers = token ? {Authorization: `Bearer ${token}`} : undefined
  const iconColor = colors.muted

  const androidKeyboardOpen = Platform.OS === 'android' && keyboardHeight > 0
  const composerBottomPad = androidKeyboardOpen
    ? 8
    : keyboardHeight > 0
      ? keyboardHeight
      : Math.max(insets.bottom, 0)

  return (
    <>
    <Box
      style={{
        flex: 1,
        backgroundColor: colors.page,
        ...(androidKeyboardOpen ? {paddingBottom: keyboardHeight} : null),
      }}
      onTouchStart={event => {
        const {pageX, pageY} = event.nativeEvent
        closeReactPickerIfOutside(pageX, pageY)
      }}>
      <FlatList
        ref={listRef}
        data={messages.filter(item => item.kind !== 'unsent' || item.from_player_id === me)}
        keyExtractor={item => String(item.id)}
        keyboardShouldPersistTaps="handled"
        style={{flex: 1}}
        contentContainerStyle={{padding: 16, flexGrow: 1, justifyContent: 'flex-end'}}
        onScrollBeginDrag={() => setReactFor(null)}
        onContentSizeChange={() => onThreadContentSizeChange()}
        onLayout={() => {
          if (pendingScrollToEnd.current) scrollThreadToEnd()
        }}
        renderItem={({item}) => {
          const mine = item.from_player_id === me
          const showUnreadSep = unreadAnchorId.current != null && item.id === unreadAnchorId.current
          if (item.kind === 'system') {
            return (
              <Box>
                {showUnreadSep ? (
                  <Text className="text-center text-xs my-2" style={{color: colors.accent, fontWeight: '600'}}>
                    New messages
                  </Text>
                ) : null}
                <Text className="text-center text-sm my-2" style={{color: colors.muted}}>
                  {item.message}
                </Text>
              </Box>
            )
          }
          const showAvatar = Boolean(detail?.system_key || item.staff_role)
          const reactToMessage = async (messageId: number, emoji: string) => {
            const res = await account.ReactToMessage(messageId, emoji)
            if (res?.status === 'ok') {
              setMessages(current =>
                current.map(row =>
                  row.id === messageId ? {...row, reactions: res.reactions} : row,
                ),
              )
              return res.reactions
            }
            return null
          }
          return (
            <Box style={{width: '100%'}}>
              {showUnreadSep ? (
                <Text className="text-center text-xs my-2" style={{color: colors.accent, fontWeight: '600'}}>
                  New messages
                </Text>
              ) : null}
            <Box
              style={{
                marginBottom: 10,
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 8,
                alignSelf: mine ? 'flex-end' : 'flex-start',
                maxWidth: '100%',
              }}>
              {!mine ? (
                <StaffAvatar
                  name={item.sender_nickname || 'Player'}
                  picture={item.sender_profile_picture}
                  staff={item.staff_role}
                  accent={colors.accent}
                  border={colors.page}
                  onLongPress={() => {
                    const name = item.sender_nickname || 'this player'
                    const blockedId = item.from_player_id
                    if (!blockedId || blockedId === me) return
                    confirmBlockPlayer(name, () => {
                      void account
                        .PostConversation(conversationId, {
                          action: 'block',
                          playerId: blockedId,
                        })
                        .then(res => {
                          if (res?.status !== 'ok') return
                          setDetail(current => {
                            if (!current) return current
                            const ids = new Set(current.blocked_player_ids || [])
                            ids.add(blockedId)
                            return {
                              ...current,
                              blocked_player_ids: [...ids],
                            }
                          })
                          setMessages(current => {
                            const next = current.filter(
                              row => row.from_player_id !== blockedId,
                            )
                            if (me) {
                              void writeThreadCache(
                                me,
                                conversationId,
                                next,
                                detail,
                              )
                            }
                            return next
                          })
                        })
                    })
                  }}
                />
              ) : null}
              {mine && item.kind !== 'unsent' ? (
                <Box
                  style={{
                    alignItems: 'flex-end',
                    alignSelf: 'flex-end',
                    marginBottom: 2,
                    flexShrink: 0,
                  }}>
                  {formatMsgTime(item.created_at) ? (
                    <RNText
                      numberOfLines={1}
                      style={{fontSize: 11, color: colors.muted}}>
                      {formatMsgTime(item.created_at)}
                    </RNText>
                  ) : null}
                  {(() => {
                    const read = readStatusParts(item, detail?.kind === 'group')
                    if (!read.label) return null
                    return (
                      <>
                        <RNText
                          numberOfLines={1}
                          style={{fontSize: 11, color: colors.muted}}>
                          {read.label}
                        </RNText>
                        {read.when ? (
                          <RNText
                            numberOfLines={1}
                            style={{fontSize: 11, color: colors.muted}}>
                            {read.when}
                          </RNText>
                        ) : null}
                      </>
                    )
                  })()}
                </Box>
              ) : null}
              <Box style={{maxWidth: '70%', minWidth: 0, flexShrink: 1}}>
                {!mine && item.sender_nickname ? (
                  <RNText
                    numberOfLines={1}
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: colors.muted,
                      marginBottom: 4,
                    }}>
                    {item.sender_nickname}
                  </RNText>
                ) : null}
                {reactFor === item.id && !mine ? (
                  <Box
                    ref={reactBarRef}
                    collapsable={false}
                    style={{marginBottom: 6}}
                    onLayout={() => {
                      reactBarRef.current?.measureInWindow?.(
                        (x, y, width, height) => {
                          reactBarFrame.current = {x, y, width, height}
                        },
                      )
                    }}>
                    <ReactionEmojiBar
                      myEmoji={
                        (item.reactions || []).find(reaction => reaction.mine)
                          ?.emoji ?? null
                      }
                      onSelect={emoji => {
                        const mineEmoji =
                          (item.reactions || []).find(reaction => reaction.mine)
                            ?.emoji ?? null
                        if (mineEmoji === emoji) {
                          setReactFor(null)
                          return
                        }
                        void reactToMessage(item.id, emoji).then(next => {
                          if (next) setReactFor(null)
                        })
                      }}
                      onRequestUnsend={emoji => {
                        setReactFor(null)
                        confirmUnsendReaction(() => {
                          void reactToMessage(item.id, emoji)
                        })
                      }}
                    />
                  </Box>
                ) : null}
                <GHPressable
                  disabled={item.kind === 'unsent' || item.kind === 'system'}
                  onLongPress={() => {
                    const text = (item.message || '').trim()
                    const buttons: Array<{
                      text: string
                      style?: 'cancel' | 'destructive' | 'default'
                      onPress?: () => void
                    }> = []
                    if (item.kind !== 'unsent' && item.kind !== 'system') {
                      buttons.push({
                        text: 'Reply',
                        onPress: () => setReplyTo(item),
                      })
                      if (!mine) {
                        buttons.push({
                          text: 'React',
                          onPress: () => setReactFor(item.id),
                        })
                      }
                    }
                    if (text) {
                      buttons.push({
                        text: 'Copy',
                        onPress: () => {
                          void Clipboard.setStringAsync(text)
                        },
                      })
                    }
                    if (mine) {
                      buttons.push({
                        text: 'Unsend',
                        style: 'destructive',
                        onPress: () => {
                          const messageId = item.id
                          void account
                            .PostConversation(conversationId, {
                              action: 'unsend',
                              messageId,
                            })
                            .then(res => {
                              if (res?.status !== 'ok') return
                              const serverMessage = res.data?.message as
                                | ChatMessage
                                | undefined
                              setMessages(current => {
                                const next = current.map(row => {
                                  if (row.id !== messageId) return row
                                  if (serverMessage) {
                                    return {
                                      ...row,
                                      ...serverMessage,
                                      kind: 'unsent' as const,
                                    }
                                  }
                                  return {
                                    ...row,
                                    kind: 'unsent' as const,
                                    unsent_at:
                                      res.data?.unsent_at ||
                                      new Date().toISOString(),
                                  }
                                })
                                if (me) {
                                  void writeThreadCache(
                                    me,
                                    conversationId,
                                    next,
                                    detail,
                                  )
                                }
                                return next
                              })
                            })
                        },
                      })
                    }
                    if (buttons.length === 0) return
                    buttons.push({text: 'Cancel', style: 'cancel'})
                    Alert.alert('Message', undefined, buttons)
                  }}
                  delayLongPress={350}>
                  <Box
                    style={{
                      backgroundColor: mine ? colors.mine : colors.card,
                      borderRadius: 14,
                      borderWidth: mine ? 0 : 1,
                      borderColor: colors.line,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    }}>
                    {item.reply ? (
                      <ReplyQuote
                        name={item.reply.sender_nickname || 'Player'}
                        picture={resolveReplyPicture(
                          item.reply,
                          messages,
                          detail?.members || [],
                        )}
                        preview={replyPreviewText(item.reply)}
                        accent={colors.accent}
                        ink={colors.ink}
                        muted={colors.muted}
                        dark={colors.dark}
                      />
                    ) : null}
                    {item.sticker ? (
                      <MessageSticker
                        uri={mediaUrl(item.sticker.image_url, apiBase)}
                        stickerKey={item.sticker.key}
                        label={item.sticker.label}
                        animated={Boolean(item.sticker.animated)}
                        headers={headers}
                        size={120}
                      />
                    ) : null}
                    {(() => {
                      const imageFiles = (item.attachments || []).filter(
                        file => file.kind === 'image',
                      )
                      const otherFiles = (item.attachments || []).filter(
                        file => file.kind !== 'image',
                      )
                      return (
                        <>
                          <MessageImageGrid
                            images={imageFiles.map(file => ({
                              id: file.id,
                              uri: mediaUrl(file.url, apiBase),
                            }))}
                            headers={headers}
                            hasCaption={Boolean(item.message)}
                          />
                          {otherFiles.map(file =>
                            file.kind === 'audio' ? (
                              <VoiceMessagePlayer
                                key={file.id}
                                uri={mediaUrl(file.url, apiBase)}
                                authToken={token}
                                seed={file.id}
                                accent={colors.accent}
                                muted={colors.muted}
                                track={colors.line}
                                mine={mine}
                              />
                            ) : (
                              <RNText key={file.id}>{file.filename}</RNText>
                            ),
                          )}
                        </>
                      )
                    })()}
                    {item.message ? (
                      <MessageLinkBody
                        text={item.message}
                        ink={colors.ink}
                        accent={colors.link}
                        muted={colors.muted}
                        card={colors.card}
                        line={colors.line}
                        preview={item.link_preview}
                      />
                    ) : item.link_preview ? (
                      <MessageLinkBody
                        text=""
                        ink={colors.ink}
                        accent={colors.link}
                        muted={colors.muted}
                        card={colors.card}
                        line={colors.line}
                        preview={item.link_preview}
                      />
                    ) : null}
                  </Box>
                </GHPressable>
                {item.kind === 'unsent' ? (
                  <RNText
                    style={{
                      marginTop: 4,
                      fontSize: 12,
                      color: colors.muted,
                      textAlign: mine ? 'right' : 'left',
                    }}>
                    {`Unsent${
                      formatMsgTime(item.unsent_at)
                        ? ` ${formatMsgTime(item.unsent_at)}`
                        : ''
                    }`}
                  </RNText>
                ) : null}
                <MessageReactions
                  messageId={item.id}
                  reactions={item.reactions || []}
                  alignEnd={mine}
                  canReact={false}
                  mode="chips"
                  onReact={reactToMessage}
                />
              </Box>
              {!mine && item.kind !== 'unsent' && formatMsgTime(item.created_at) ? (
                <RNText
                  numberOfLines={1}
                  style={{
                    fontSize: 11,
                    color: colors.muted,
                    flexShrink: 0,
                    alignSelf: 'flex-end',
                    marginBottom: 2,
                  }}>
                  {formatMsgTime(item.created_at)}
                </RNText>
              ) : null}
              {showAvatar && mine ? (
                <StaffAvatar
                  name={item.sender_nickname || 'Player'}
                  picture={item.sender_profile_picture}
                  accent={colors.accent}
                  border={colors.page}
                />
              ) : null}
            </Box>
            </Box>
          )
        }}
      />
      {suggestions.length > 0 ? (
        <Box
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            paddingHorizontal: 12,
            paddingVertical: 6,
            backgroundColor: colors.card,
            gap: 6,
          }}>
          {suggestions.map(sticker => (
            <MessageSticker
              key={sticker.id}
              uri={mediaUrl(sticker.image_url, apiBase)}
              stickerKey={sticker.key}
              label={sticker.label}
              animated={Boolean(sticker.animated)}
              headers={headers}
              size={56}
              onPress={() => {
                setText('')
                setSuggestions([])
                void send({stickerId: sticker.id, body: ''})
              }}
            />
          ))}
        </Box>
      ) : null}
      {showStickers ? (
        <Box
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            paddingHorizontal: 12,
            paddingVertical: 8,
            backgroundColor: colors.card,
            gap: 8,
          }}>
          {stickers.map(sticker => (
            <MessageSticker
              key={sticker.id}
              uri={mediaUrl(sticker.image_url, apiBase)}
              stickerKey={sticker.key}
              label={sticker.label}
              animated={Boolean(sticker.animated)}
              headers={headers}
              size={64}
              onPress={() => {
                setShowStickers(false)
                void send({stickerId: sticker.id, body: ''})
              }}
            />
          ))}
        </Box>
      ) : null}
      <Box style={{paddingBottom: composerBottomPad, backgroundColor: colors.card}}>
      {detail?.speak_muted ? (
        <Box
          onLayout={event => setComposerHeight(event.nativeEvent.layout.height)}
          style={{
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderTopWidth: 1,
            borderTopColor: colors.line,
            backgroundColor: colors.card,
          }}>
          <Text style={{color: colors.muted, textAlign: 'center'}}>
            You are muted in this chat
          </Text>
        </Box>
      ) : (
      <Box
        onLayout={event => setComposerHeight(event.nativeEvent.layout.height)}
        style={{
          paddingHorizontal: 8,
          paddingTop: 8,
          paddingBottom: 8,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          backgroundColor: colors.card,
        }}>
        {replyTo ? (
          <Box
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              marginBottom: 8,
              paddingVertical: 6,
              paddingHorizontal: 10,
              borderRadius: 8,
              borderLeftWidth: 3,
              borderLeftColor: colors.accent,
              backgroundColor: colors.page,
            }}>
            {(() => {
              const picture =
                replyTo.sender_profile_picture ||
                detail?.members.find(m => m.player_id === replyTo.from_player_id)
                  ?.profile_picture ||
                null
              const name = replyTo.sender_nickname || 'Player'
              return picture ? (
                <Image
                  source={{uri: config.profileUrl + picture}}
                  style={{width: 28, height: 28, borderRadius: 14}}
                />
              ) : (
                <Box
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: colors.accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <RNText style={{color: '#fff', fontWeight: '700', fontSize: 12}}>
                    {(name.trim()[0] || '?').toUpperCase()}
                  </RNText>
                </Box>
              )
            })()}
            <Box style={{flex: 1, minWidth: 0}}>
              <Text className="text-xs" style={{color: colors.ink, fontWeight: '600'}} numberOfLines={1}>
                {replyTo.sender_nickname || 'Player'}
              </Text>
              <Text className="text-xs" style={{color: colors.muted}} numberOfLines={1}>
                {oneLineQuote(replyTo)}
              </Text>
            </Box>
            <Pressable
              onPress={() => setReplyTo(null)}
              accessibilityLabel="Cancel reply"
              hitSlop={8}
              style={{width: 28, height: 28, alignItems: 'center', justifyContent: 'center'}}>
              <Ionicons name="close" size={18} color={colors.muted} />
            </Pressable>
          </Box>
        ) : null}
        {pendingImages.length > 0 ? (
          <Box
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 8,
            }}>
            {pendingImages.map(pending => {
              const uploading = pending.progress != null
              const pct = Math.round((pending.progress || 0) * 100)
              return (
                <Box
                  key={pending.key}
                  style={{
                    position: 'relative',
                    width: 64,
                    height: 64,
                    borderRadius: 10,
                    overflow: 'hidden',
                  }}>
                  <Image
                    source={{uri: pending.localUri}}
                    style={{width: 64, height: 64}}
                  />
                  {uploading ? (
                    <Box
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        top: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(15,23,42,0.45)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <ActivityIndicator size="small" color="#fff" />
                      <RNText
                        style={{
                          marginTop: 4,
                          color: '#fff',
                          fontSize: 10,
                          fontWeight: '700',
                        }}>
                        {`${pct}%`}
                      </RNText>
                      <Box
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          bottom: 0,
                          height: 3,
                          backgroundColor: 'rgba(255,255,255,0.25)',
                        }}>
                        <Box
                          style={{
                            width: `${pct}%`,
                            height: 3,
                            backgroundColor: colors.accent,
                          }}
                        />
                      </Box>
                    </Box>
                  ) : (
                    <Pressable
                      onPress={() =>
                        setPendingImages(current =>
                          current.filter(row => row.key !== pending.key),
                        )
                      }
                      hitSlop={8}
                      style={{
                        position: 'absolute',
                        top: 2,
                        right: 2,
                        width: 20,
                        height: 20,
                        borderRadius: 10,
                        backgroundColor: colors.ink,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Ionicons name="close" size={12} color={colors.page} />
                    </Pressable>
                  )}
                </Box>
              )
            })}
          </Box>
        ) : null}
        {isDictating || isVoiceRecording ? (
          <SpeechLevelMeter
            level={inputLevel}
            activeColor={colors.accent}
            idleColor={colors.line}
            label={
              isDictating
                ? 'Listening — speak now, then tap stop'
                : 'Recording voice message'
            }
            LabelComponent={Text}
          />
        ) : null}
        <Box style={{flexDirection: 'row', alignItems: 'flex-end', gap: 6}}>
        <Box style={{width: 68}}>
          <Box style={{flexDirection: 'row'}}>
            <TouchableOpacity
              accessibilityLabel="Voice message"
              disabled={isDictating}
              onPress={() => {
                if (isVoiceRecording) {
                  void finishVoiceMessage()
                  return
                }
                stopDictate()
                void startVoiceRecording()
              }}
              style={{
                width: 34,
                height: 34,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: isDictating ? 0.4 : 1,
              }}>
              <Ionicons
                name={isVoiceRecording ? 'stop' : 'mic-outline'}
                size={20}
                color={isVoiceRecording ? colors.accent : iconColor}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void pickImage()}
              style={{
                width: 34,
                height: 34,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Ionicons name="image-outline" size={20} color={iconColor} />
            </TouchableOpacity>
          </Box>
          <Box style={{flexDirection: 'row'}}>
            <TouchableOpacity
              onPress={async () => {
                setShowStickers(value => !value)
                if (stickers.length === 0) {
                  const tokenValue =
                    token || (await AsyncStorage.getItem('jwt')) || ''
                  const base = apiBase.replace(/\/$/, '')
                  const res = await fetch(base + '/message/stickers', {
                    headers: {Authorization: `Bearer ${tokenValue}`},
                  })
                  const data = await res.json()
                  if (data.status === 'ok') {
                    setStickers(
                      data.data.flatMap(
                        (pack: {stickers: typeof stickers}) => pack.stickers,
                      ),
                    )
                  }
                }
              }}
              style={{
                width: 34,
                height: 34,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Ionicons
                name="happy-outline"
                size={20}
                color={showStickers ? colors.accent : iconColor}
              />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityLabel="Voice typing"
              disabled={isVoiceRecording}
              onPress={() => {
                void toggleDictate()
              }}
              style={{
                width: 34,
                height: 34,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: isVoiceRecording ? 0.4 : 1,
              }}>
              <Ionicons
                name={isDictating ? 'stop-circle' : 'chatbubble-ellipses-outline'}
                size={20}
                color={isDictating ? colors.accent : iconColor}
              />
            </TouchableOpacity>
          </Box>
        </Box>
        <TextInput
          value={text}
          onChangeText={value => {
            setText(value)
            socketRef.current?.emit('conversation-typing', {conversationId, typing: true})
          }}
          placeholder={
            isDictating ? 'Listening… tap stop when done' : 'Enter a message'
          }
          placeholderTextColor={colors.muted}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          underlineColorAndroid="transparent"
          style={{
            flex: 1,
            minHeight: 66,
            maxHeight: 66,
            borderWidth: 1,
            borderColor: isDictating ? colors.accent : colors.line,
            borderRadius: 8,
            paddingHorizontal: 12,
            paddingTop: 8,
            paddingBottom: 8,
            color: colors.ink,
            backgroundColor: colors.page,
          }}
        />
        <TouchableOpacity
          onPress={() => void send()}
          disabled={sendingMedia || isDictating}
          style={{
            width: 36,
            height: 36,
            borderRadius: 8,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accent,
            opacity: sendingMedia || isDictating ? 0.6 : 1,
          }}>
          {sendingMedia ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons name="send" size={18} color="#fff" />
          )}
        </TouchableOpacity>
        </Box>
      </Box>
      )}
      </Box>
    </Box>
    <GroupMemberList
      open={membersOpen}
      title={detail?.title || title}
      members={detail?.members || []}
      onClose={() => setMembersOpen(false)}
    />
    <ConversationDetails
      open={detailsOpen}
      detail={detail}
      me={me}
      onClose={() => setDetailsOpen(false)}
      onChanged={() => void load()}
      onFlags={patch =>
        setDetail(current => (current ? {...current, ...patch} : current))
      }
      onLeft={() => router.back()}
    />
    </>
  )
}

function ConversationDetails({
  open,
  detail,
  me,
  onClose,
  onChanged,
  onFlags,
  onLeft,
}: {
  open: boolean
  detail: Detail | null
  me: number
  onClose: () => void
  onChanged: () => void
  onFlags?: (patch: {muted?: boolean; pinned?: boolean}) => void
  onLeft: () => void
}) {
  const account = useAccount()
  const {state, dispatch} = useLeagueContext()
  const colors = useChatColors()
  const [title, setTitle] = useState(detail?.title || '')
  const [pinned, setPinned] = useState(Boolean(detail?.pinned))
  const [muted, setMuted] = useState(Boolean(detail?.muted))
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Array<{id: number; nickname: string}>>([])

  useEffect(() => {
    setTitle(detail?.title || '')
  }, [detail?.title])

  useEffect(() => {
    setPinned(Boolean(detail?.pinned))
    setMuted(Boolean(detail?.muted))
  }, [detail?.id, detail?.pinned, detail?.muted])

  if (!detail) return null

  async function flags(body: {muted?: boolean; pinned?: boolean; archived?: boolean}) {
    if (body.pinned != null) setPinned(body.pinned)
    if (body.muted != null) setMuted(body.muted)
    if (body.pinned != null || body.muted != null) {
      onFlags?.({
        ...(body.pinned != null ? {pinned: body.pinned} : null),
        ...(body.muted != null ? {muted: body.muted} : null),
      })
    }
    const res = await account.PostConversation(detail!.id, {action: 'flags', ...body})
    if (res?.status === 'ok') {
      const confirmedPinned =
        typeof res.pinned === 'boolean'
          ? res.pinned
          : typeof res.data?.pinned === 'boolean'
            ? res.data.pinned
            : body.pinned
      const confirmedMuted =
        typeof res.muted === 'boolean'
          ? res.muted
          : typeof res.data?.muted === 'boolean'
            ? res.data.muted
            : body.muted
      if (typeof confirmedPinned === 'boolean') setPinned(confirmedPinned)
      if (typeof confirmedMuted === 'boolean') setMuted(confirmedMuted)
      onFlags?.({
        ...(typeof confirmedPinned === 'boolean' ? {pinned: confirmedPinned} : null),
        ...(typeof confirmedMuted === 'boolean' ? {muted: confirmedMuted} : null),
      })
      const conversationId = Number(detail!.id)
      dispatch({
        type: 'SET_MESSAGE_THREADS',
        payload: state.messageThreads.map(thread => {
          const id = Number(thread.conversation_id || thread.id)
          if (id !== conversationId) return thread
          return {
            ...thread,
            ...(typeof confirmedMuted === 'boolean' ? {muted: confirmedMuted} : null),
            ...(typeof confirmedPinned === 'boolean' ? {pinned: confirmedPinned} : null),
            ...(body.archived != null ? {archived: body.archived} : null),
          }
        }),
      })
    } else {
      setPinned(Boolean(detail!.pinned))
      setMuted(Boolean(detail!.muted))
      onFlags?.({
        pinned: Boolean(detail!.pinned),
        muted: Boolean(detail!.muted),
      })
      onChanged()
    }
    if (body.archived) {
      onChanged()
      onLeft()
    }
  }

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{flex: 1, backgroundColor: 'rgba(15,23,42,0.35)'}} onPress={onClose} />
      <ScrollView style={{maxHeight: '70%', backgroundColor: colors.card, padding: 16}}>
        <Box
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginBottom: 8,
          }}>
          <Text
            className="text-lg font-semibold"
            numberOfLines={1}
            style={{flex: 1, minWidth: 0}}>
            {detail.title || 'Chat'}
          </Text>
          <Pressable
            accessibilityLabel={pinned ? 'Unpin' : 'Pin'}
            onPress={() => void flags({pinned: !pinned})}
            hitSlop={8}
            style={{padding: 4}}>
            <SlashEmoji emoji="📌" off={!pinned} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityLabel={muted ? 'Unmute' : 'Mute'}
            onPress={() => void flags({muted: !muted})}
            hitSlop={8}
            style={{padding: 4}}>
            <SlashEmoji emoji="🔔" off={muted} color={colors.ink} />
          </Pressable>
        </Box>
        {detail.members.map(member => {
          const blocked = (detail.blocked_player_ids || []).includes(member.player_id)
          const canMute =
            detail.can_mute_members &&
            member.player_id !== me &&
            member.staff_role !== 'captain'
          return (
          <Box
            key={member.player_id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingVertical: 4,
            }}>
            {detail.system_key || detail.kind === 'direct' ? (
              <StaffAvatar
                name={member.nickname || 'Player'}
                picture={member.profile_picture}
                staff={member.staff_role}
                accent={colors.accent}
                border={colors.card}
              />
            ) : null}
            <Text style={{flex: 1, paddingVertical: 4}}>
              {member.nickname}
              {member.role === 'owner' ? ' · owner' : ''}
              {member.speak_muted ? ' · muted' : ''}
              {blocked ? ' · blocked' : ''}
            </Text>
            {canMute ? (
              <Pressable
                onPress={() =>
                  void account
                    .PostConversation(detail.id, {
                      action: member.speak_muted ? 'unmute_member' : 'mute_member',
                      playerId: member.player_id,
                    })
                    .then(res => {
                      if (res?.status !== 'ok') {
                        Alert.alert(
                          member.speak_muted
                            ? 'Could not unmute member'
                            : 'Could not mute member',
                        )
                        return
                      }
                      onChanged()
                    })
                }
                style={{paddingVertical: 4, paddingHorizontal: 8}}>
                <Text style={{color: colors.accent}}>
                  {member.speak_muted ? 'Unmute' : 'Mute'}
                </Text>
              </Pressable>
            ) : null}
            {blocked ? (
              <Pressable
                onPress={() =>
                  void account
                    .PostConversation(detail.id, {
                      action: 'unblock',
                      playerId: member.player_id,
                    })
                    .then(res => {
                      if (res?.status !== 'ok') return
                      onChanged()
                    })
                }
                style={{paddingVertical: 4, paddingHorizontal: 8}}>
                <Text style={{color: colors.accent}}>Unblock</Text>
              </Pressable>
            ) : null}
          </Box>
          )
        })}
        {detail.can_edit_photo ? (
          <Pressable
            onPress={() => {
              void (async () => {
                const picked = await ImagePicker.launchImageLibraryAsync({
                  mediaTypes: ['images'],
                  quality: 0.85,
                })
                if (picked.canceled || !picked.assets?.[0]?.uri) return
                const uploaded = await account.UploadChatFile(
                  picked.assets[0].uri,
                  'group.jpg',
                  'image/jpeg',
                )
                const file = uploaded?.data?.[0]
                if (uploaded?.status !== 'ok' || !file?.id) {
                  Alert.alert('Could not upload photo')
                  return
                }
                const res = await account.PostConversation(detail.id, {
                  action: 'update',
                  photo: `/api/message/media/${file.id}`,
                })
                if (res?.status === 'ok') onChanged()
                else Alert.alert('Could not update group photo')
              })()
            }}
            style={{paddingVertical: 12}}>
            <Text style={{color: colors.accent}}>Change group photo</Text>
          </Pressable>
        ) : null}
        {detail.system_key ? null : (
          <Pressable onPress={() => void flags({archived: true})} style={{paddingVertical: 12}}>
            <Text style={{color: colors.accent}}>Archive</Text>
          </Pressable>
        )}
        {detail.kind === 'group' && detail.role === 'owner' && !detail.system_key ? (
          <>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Group name"
              placeholderTextColor={colors.muted}
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 8,
                paddingHorizontal: 12,
                height: 40,
                color: colors.ink,
                marginTop: 8,
              }}
            />
            <Pressable
              onPress={() =>
                void account
                  .PostConversation(detail.id, {action: 'update', title})
                  .then(onChanged)
              }
              style={{paddingVertical: 12}}>
              <Text style={{color: colors.accent}}>Rename</Text>
            </Pressable>
            <TextInput
              value={query}
              onChangeText={async value => {
                setQuery(value)
                if (value.trim().length < 2) {
                  setFound([])
                  return
                }
                const res = await account.SearchChatPlayers(value)
                if (res?.status === 'ok') setFound(res.data)
              }}
              placeholder="Invite by display name"
              placeholderTextColor={colors.muted}
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 8,
                paddingHorizontal: 12,
                height: 40,
                color: colors.ink,
              }}
            />
            {found.map(player => (
              <Pressable
                key={player.id}
                onPress={() =>
                  void account
                    .PostConversation(detail.id, {action: 'invite', memberIds: [player.id]})
                    .then(onChanged)
                }
                style={{paddingVertical: 10}}>
                <Text style={{color: colors.accent}}>Invite {player.nickname}</Text>
              </Pressable>
            ))}
          </>
        ) : null}
        {detail.kind === 'group' && !detail.system_key ? (
          <Pressable
            onPress={() =>
              void account.PostConversation(detail.id, {action: 'leave'}).then(onLeft)
            }
            style={{paddingVertical: 12}}>
            <Text style={{color: '#b42318'}}>Leave group</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={onClose} style={{paddingVertical: 12, marginBottom: 24}}>
          <Text>Close</Text>
        </Pressable>
      </ScrollView>
    </Modal>
  )
}
