import config from '@/config'
import {useLeagueContext} from '@/context/LeagueContext'
import {useAccount} from '@/hooks/useAccount'
import {createSocketClient, loadSocketAuth} from '@/lib/socketAuth'
import React, {createContext, useContext, useEffect, useMemo, useState} from 'react'
import {Platform, View} from 'react-native'
import type {Socket} from 'socket.io-client'

export type MessageSocketPhase = 'connecting' | 'connected' | 'disconnected'

const MessageSocketContext = createContext<MessageSocketPhase>('connecting')

const COLOR: Record<MessageSocketPhase, string> = {
  connected: '#16a34a',
  connecting: '#f59e0b',
  disconnected: '#dc2626',
}

const LABEL: Record<MessageSocketPhase, string> = {
  connected: 'Messages connected',
  connecting: 'Connecting to messages',
  disconnected: 'Messages disconnected',
}

/** Keeps a messaging websocket open while the Messages tab is mounted. */
export function MessageSocketProvider({children}: {children: React.ReactNode}) {
  const [phase, setPhase] = useState<MessageSocketPhase>('connecting')
  const {state, dispatch} = useLeagueContext()
  const account = useAccount()
  const threadsRef = React.useRef(state.messageThreads)
  const dispatchRef = React.useRef(dispatch)
  const accountRef = React.useRef(account)

  useEffect(() => {
    threadsRef.current = state.messageThreads
    dispatchRef.current = dispatch
    accountRef.current = account
  }, [state.messageThreads, dispatch, account])

  useEffect(() => {
    let stopped = false
    let socket: Socket | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null

    async function refreshThreads() {
      try {
        const res = await accountRef.current.GetMessageThreads()
        if (res?.status === 'ok' && Array.isArray(res.data)) {
          dispatchRef.current({type: 'SET_MESSAGE_THREADS', payload: res.data})
        }
      } catch {
        // ignore
      }
    }

    async function start() {
      const auth = await loadSocketAuth({apiUrl: config.apiUrl})
      if (stopped) return
      socket = createSocketClient(config.webSocketUrl, {
        ...auth,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 8000,
        transports: Platform.OS === 'web' ? ['websocket', 'polling'] : ['websocket'],
      })
      socket.on('connect', () => {
        if (!stopped) setPhase('connected')
      })
      socket.on('disconnect', () => {
        if (!stopped) setPhase('connecting')
      })
      socket.on('connect_error', () => {
        if (!stopped) setPhase('disconnected')
      })
      socket.on('inbox-event', (event: {
        type?: string
        conversationId?: number
        pinned?: boolean
        muted?: boolean
        archived?: boolean
      }) => {
        if (event?.type === 'message') {
          void refreshThreads()
          return
        }
        if (event?.type !== 'flags' || !event.conversationId) return
        const conversationId = Number(event.conversationId)
        const leavingArchive = Boolean(
          (event as {unarchived?: boolean}).unarchived ||
            (event.archived === false &&
              typeof event.pinned !== 'boolean' &&
              typeof event.muted !== 'boolean'),
        )
        if (leavingArchive) {
          // Chat left Archive — reload so it reappears in the main inbox.
          void refreshThreads()
          return
        }
        const next = threadsRef.current.map(thread => {
          const id = Number(thread.conversation_id || thread.id)
          if (id !== conversationId) return thread
          return {
            ...thread,
            ...(typeof event.pinned === 'boolean' ? {pinned: event.pinned} : null),
            ...(typeof event.muted === 'boolean' ? {muted: event.muted} : null),
            ...(typeof event.archived === 'boolean' ? {archived: event.archived} : null),
          }
        })
        dispatchRef.current({type: 'SET_MESSAGE_THREADS', payload: next})
      })
      setPhase('connecting')
      socket.connect()
    }

    void start().catch(() => {
      if (!stopped) setPhase('disconnected')
      reconnectTimer = setTimeout(() => {
        if (!stopped) void start()
      }, 3000)
    })

    return () => {
      stopped = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      socket?.removeAllListeners()
      socket?.disconnect()
      socket = null
    }
  }, [])

  const value = useMemo(() => phase, [phase])
  return (
    <MessageSocketContext.Provider value={value}>{children}</MessageSocketContext.Provider>
  )
}

export function useMessageSocketPhase() {
  return useContext(MessageSocketContext)
}

/** Status mark for the Messages header. */
export function MessageSocketDot() {
  const phase = useMessageSocketPhase()
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={LABEL[phase]}
      style={{
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: COLOR[phase],
      }}
    />
  )
}
