import MessageReactions from '@/components/Messages/MessageReactions'
import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import config from '@/config'
import {useLeagueContext} from '@/context/LeagueContext'
import {useAccount} from '@/hooks/useAccount'
import {createSocketClient, loadSocketAuth} from '@/lib/socketAuth'
import Ionicons from '@expo/vector-icons/Ionicons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {useLocalSearchParams} from 'expo-router'
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio'
import * as ImagePicker from 'expo-image-picker'
import React, {useEffect, useState} from 'react'
import {
  FlatList,
  Image,
  Pressable,
  TextInput,
  TouchableOpacity,
} from 'react-native'
import type {Socket} from 'socket.io-client'

type ChatMessage = {
  id: number
  from_player_id: number
  kind: string
  message: string
  sender_nickname: string | null
  sticker: {image_url: string; label: string} | null
  attachments: Array<{id: number; kind: string; filename: string; url: string}>
  reply: {sender_nickname: string | null; message: string; kind: string} | null
  read_count: number
  reactions?: Array<{emoji: string; count: number; mine: boolean}>
  link_preview: {url: string; title: string | null} | null
}

function mediaUrl(path: string, apiBase: string) {
  const origin = apiBase.replace(/\/api\/?$/, '')
  return origin + path
}

export default function ConversationScreen() {
  const params = useLocalSearchParams<{conversationId: string}>()
  const conversationId = Number(params.conversationId)
  const account = useAccount()
  const {state} = useLeagueContext()
  const me = Number(state.user?.id) || 0
  const [title, setTitle] = useState('Chat')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [stickers, setStickers] = useState<Array<{id: number; image_url: string; label: string}>>([])
  const [showStickers, setShowStickers] = useState(false)
  const [suggestions, setSuggestions] = useState<Array<{id: number; image_url: string; label: string}>>([])
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const recorderState = useAudioRecorderState(audioRecorder)
  const [token, setToken] = useState('')
  const [apiBase, setApiBase] = useState(config.apiUrl || '')
  const socketRef = React.useRef<Socket | null>(null)

  async function load() {
    const res = await account.OpenConversation(conversationId)
    if (res?.status === 'ok') {
      setTitle(res.data.conversation?.title || 'Chat')
      setMessages(res.data.messages || [])
      await account.PostConversation(conversationId, {action: 'read'})
    }
  }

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
    void load()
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
      socket.on('conversation-event', (event: {type: string; conversationId: number; message?: ChatMessage; messageId?: number}) => {
        if (event.conversationId !== conversationId) return
        if (event.type === 'message' && event.message) {
          setMessages(current =>
            current.some(item => item.id === event.message!.id)
              ? current
              : [...current, event.message!],
          )
        } else {
          void load()
        }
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
    const body = extra?.body ?? text.trim()
    if (!body && !extra?.stickerId && !extra?.attachmentIds?.length) return
    const res = await account.PostConversation(conversationId, {
      message: body,
      replyTo: replyTo?.id,
      stickerId: extra?.stickerId,
      attachmentIds: extra?.attachmentIds,
      clientKey: `${Date.now()}`,
    })
    if (res?.status === 'ok' && res.data) {
      setMessages(current =>
        current.some(item => item.id === res.data.id) ? current : [...current, res.data],
      )
      setText('')
      setReplyTo(null)
      setShowStickers(false)
    }
  }

  async function pickImage() {
    const result = await ImagePicker.launchImageLibraryAsync({mediaTypes: ['images']})
    if (result.canceled || !result.assets[0]) return
    const uploaded = await account.UploadChatFile(result.assets[0].uri, 'photo.jpg', 'image/jpeg')
    if (uploaded?.status === 'ok') {
      await send({
        attachmentIds: uploaded.data.map((file: {id: number}) => file.id),
        body: '',
      })
    }
  }

  const headers = token ? {Authorization: `Bearer ${token}`} : undefined

  return (
    <View className="flex-1">
      <Text className="px-4 py-2 text-lg font-semibold">{title}</Text>
      <FlatList
        data={messages}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={{padding: 12}}
        renderItem={({item}) => {
          const mine = item.from_player_id === me
          return (
            <View className={mine ? 'items-end mb-3' : 'items-start mb-3'}>
              <Text className="text-xs opacity-60">
                {item.sender_nickname}
                {mine && item.read_count > 0 ? '  Read' : ''}
              </Text>
              {item.kind === 'unsent' ? <Text className="italic">Unsent a message</Text> : null}
              {item.sticker ? (
                <Image
                  source={{uri: mediaUrl(item.sticker.image_url, apiBase), headers}}
                  style={{width: 96, height: 96}}
                />
              ) : null}
              {item.attachments?.map(file =>
                file.kind === 'image' ? (
                  <Image
                    key={file.id}
                    source={{uri: mediaUrl(file.url, apiBase), headers}}
                    style={{width: 180, height: 180, borderRadius: 8}}
                  />
                ) : (
                  <Text key={file.id}>{file.filename}</Text>
                ),
              )}
              {item.message ? <Text>{item.message}</Text> : null}
              {item.link_preview?.title ? <Text className="text-xs">{item.link_preview.title}</Text> : null}
              {item.kind !== 'unsent' && item.kind !== 'system' ? (
                <View className="flex-row gap-3">
                  <Pressable onPress={() => setReplyTo(item)}>
                    <Text className="text-xs text-blue-500">Reply</Text>
                  </Pressable>
                  {mine ? (
                    <Pressable
                      onPress={() =>
                        void account.PostConversation(conversationId, {
                          action: 'unsend',
                          messageId: item.id,
                        })
                      }>
                      <Text className="text-xs text-blue-500">Unsend</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              <MessageReactions
                messageId={item.id}
                reactions={item.reactions || []}
                alignEnd={mine}
                onReact={async (messageId, emoji) => {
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
                }}
              />
            </View>
          )
        }}
      />
      {suggestions.length > 0 ? (
        <View className="flex-row px-3">
          {suggestions.map(sticker => (
            <Pressable key={sticker.id} onPress={() => void send({stickerId: sticker.id, body: ''})}>
              <Image
                source={{uri: mediaUrl(sticker.image_url, apiBase), headers}}
                style={{width: 56, height: 56, margin: 4}}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
      {replyTo ? (
        <Text className="px-4 text-xs">
          Reply: {replyTo.message || replyTo.kind}{' '}
          <Text onPress={() => setReplyTo(null)}>Cancel</Text>
        </Text>
      ) : null}
      {showStickers ? (
        <View className="flex-row flex-wrap px-3">
          {stickers.map(sticker => (
            <Pressable key={sticker.id} onPress={() => void send({stickerId: sticker.id, body: ''})}>
              <Image
                source={{uri: mediaUrl(sticker.image_url, apiBase), headers}}
                style={{width: 64, height: 64, margin: 4}}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
      <View className="flex-row items-center gap-2 px-3 py-2">
        <TouchableOpacity
          onPress={async () => {
            if (recorderState.isRecording) {
              await audioRecorder.stop()
              const uri = audioRecorder.uri
              if (!uri) return
              const uploaded = await account.UploadChatFile(uri, 'voice.m4a', 'audio/mp4')
              if (uploaded?.status === 'ok') {
                await send({
                  attachmentIds: uploaded.data.map((file: {id: number}) => file.id),
                  body: '',
                })
              }
              return
            }
            await audioRecorder.prepareToRecordAsync()
            audioRecorder.record()
          }}>
          <Ionicons
            name={recorderState.isRecording ? 'stop' : 'mic-outline'}
            size={22}
            color="#0B84FE"
          />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => void pickImage()}>
          <Ionicons name="image-outline" size={22} color="#0B84FE" />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={async () => {
            setShowStickers(value => !value)
            if (stickers.length === 0) {
              const tokenValue = token || (await AsyncStorage.getItem('jwt')) || ''
              const base = apiBase.replace(/\/$/, '')
              const res = await fetch(base + '/message/stickers', {
                headers: {Authorization: `Bearer ${tokenValue}`},
              })
              const data = await res.json()
              if (data.status === 'ok') {
                setStickers(data.data.flatMap((pack: {stickers: typeof stickers}) => pack.stickers))
              }
            }
          }}>
          <Ionicons name="happy-outline" size={22} color="#0B84FE" />
        </TouchableOpacity>
        <TextInput
          value={text}
          onChangeText={value => {
            setText(value)
            socketRef.current?.emit('conversation-typing', {conversationId, typing: true})
          }}
          placeholder="Enter a message"
          className="flex-1 rounded-full bg-black/5 px-3 py-2"
        />
        <TouchableOpacity onPress={() => void send()}>
          <Ionicons name="send" size={22} color="#0B84FE" />
        </TouchableOpacity>
      </View>
    </View>
  )
}
