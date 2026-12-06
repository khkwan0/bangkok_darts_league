import Ionicons from '@expo/vector-icons/Ionicons'
import {setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus} from 'expo-audio'
import {Directory, File, Paths} from 'expo-file-system'
import React, {useCallback, useMemo, useRef, useState} from 'react'
import {ActivityIndicator, Text, View} from 'react-native'
import {Pressable} from 'react-native-gesture-handler'

import {leagueRequestHeaders} from '@/lib/leagueRequest'

type Props = {
  uri: string
  /** Prefer a stable token string over a headers object (object identity remounts the player). */
  authToken?: string | null
  /** Stable seed so each voice note keeps a consistent waveform shape. */
  seed?: number | string
  accent: string
  muted: string
  track: string
  mine?: boolean
}

const BAR_COUNT = 28

function waveformHeights(seed: number | string | undefined) {
  let x =
    typeof seed === 'number'
      ? seed || 1
      : Array.from(String(seed || 'voice')).reduce(
          (sum, char) => sum + char.charCodeAt(0),
          1,
        )
  const heights: number[] = []
  for (let i = 0; i < BAR_COUNT; i += 1) {
    x = (x * 1103515245 + 12345) & 0x7fffffff
    heights.push(0.22 + (x % 78) / 100)
  }
  return heights
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const mm = Math.floor(total / 60)
  const ss = total % 60
  return `${mm}:${ss < 10 ? `0${ss}` : ss}`
}

function cacheFileName(seed: number | string | undefined) {
  const raw = String(seed ?? 'voice')
  const safe = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'voice'
  return `${safe}.m4a`
}

async function ensurePlaybackAudioMode() {
  // Chat screen leaves the session in recording mode for voice notes; iOS will
  // ignore play() until we switch back to a playback-friendly session.
  await setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: false,
    shouldPlayInBackground: false,
    interruptionMode: 'doNotMix',
    shouldRouteThroughEarpiece: false,
  })
}

/**
 * iOS AVPlayer often fails to attach Authorization headers on remote URLs.
 * Download once into the cache, then play a local file:// URI.
 */
async function resolveLocalPlaybackUri(
  remoteUri: string,
  authToken?: string | null,
  seed?: number | string,
) {
  if (remoteUri.startsWith('file://')) return remoteUri

  const dir = new Directory(Paths.cache, 'voice-messages')
  if (!dir.exists) {
    dir.create({intermediates: true, idempotent: true})
  }

  const dest = new File(dir, cacheFileName(seed))
  if (dest.exists && dest.size > 0) {
    return dest.uri
  }

  const token = String(authToken || '').trim()
  const headers: Record<string, string> = {
    ...leagueRequestHeaders(),
  }
  if (token) headers.Authorization = `Bearer ${token}`

  const downloaded = await File.downloadFileAsync(remoteUri, dest, {
    headers,
    idempotent: true,
  })
  return downloaded.uri
}

function waitForLoaded(
  getLoaded: () => boolean,
  timeoutMs = 4000,
): Promise<boolean> {
  if (getLoaded()) return Promise.resolve(true)
  return new Promise(resolve => {
    const started = Date.now()
    const timer = setInterval(() => {
      if (getLoaded()) {
        clearInterval(timer)
        resolve(true)
        return
      }
      if (Date.now() - started >= timeoutMs) {
        clearInterval(timer)
        resolve(false)
      }
    }, 50)
  })
}

/** In-bubble voice note: play/pause, progress waveform, duration. */
export default function VoiceMessagePlayer({
  uri,
  authToken,
  seed,
  accent,
  muted,
  track,
  mine = false,
}: Props) {
  // Start empty; replace with a local file after an authenticated download.
  const player = useAudioPlayer(null, {updateInterval: 100})
  const status = useAudioPlayerStatus(player)
  const bars = useMemo(() => waveformHeights(seed), [seed])
  const [busy, setBusy] = useState(false)
  const localUriRef = useRef<string | null>(null)
  const statusRef = useRef(status)
  statusRef.current = status

  const duration = status.duration > 0 ? status.duration : 0
  const current = status.currentTime > 0 ? status.currentTime : 0
  const progress = duration > 0 ? Math.min(1, current / duration) : 0
  const playing = Boolean(status.playing)
  const loaded = Boolean(status.isLoaded)

  const toggle = useCallback(async () => {
    if (busy) return
    setBusy(true)
    try {
      if (playing) {
        player.pause()
        return
      }

      await ensurePlaybackAudioMode()

      if (!localUriRef.current) {
        const localUri = await resolveLocalPlaybackUri(uri, authToken, seed)
        localUriRef.current = localUri
        player.replace(localUri)
        const ok = await waitForLoaded(() => Boolean(statusRef.current.isLoaded))
        if (!ok) {
          console.warn('VoiceMessagePlayer: timed out waiting for load')
        }
      }

      const dur = statusRef.current.duration
      const cur = statusRef.current.currentTime
      if (dur > 0 && cur >= dur - 0.05) {
        await player.seekTo(0)
      }
      player.play()
    } catch (error) {
      console.warn('VoiceMessagePlayer play failed', error)
      localUriRef.current = null
    } finally {
      setBusy(false)
    }
  }, [busy, playing, player, uri, authToken, seed])

  return (
    <View
      collapsable={false}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minWidth: 180,
        maxWidth: 260,
        paddingVertical: 2,
      }}>
      <Pressable
        onPress={() => void toggle()}
        accessibilityLabel={playing ? 'Pause voice message' : 'Play voice message'}
        hitSlop={12}
        disabled={busy}
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: accent,
          opacity: busy ? 0.7 : 1,
        }}>
        {busy && !playing ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <Ionicons
            name={playing ? 'pause' : 'play'}
            size={18}
            color="#fff"
            style={playing ? undefined : {marginLeft: 2}}
          />
        )}
      </Pressable>
      <Pressable
        onPress={() => void toggle()}
        disabled={busy}
        style={{flex: 1, gap: 4}}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 2,
            height: 28,
          }}>
          {bars.map((height, index) => {
            const filled = index / bars.length <= progress
            return (
              <View
                key={index}
                style={{
                  flex: 1,
                  height: Math.max(4, height * 28),
                  borderRadius: 1.5,
                  backgroundColor: filled ? accent : track,
                  opacity: filled ? 1 : mine ? 0.55 : 0.7,
                }}
              />
            )
          })}
        </View>
        <Text style={{color: muted, fontSize: 11}}>
          {playing || current > 0
            ? `${formatTime(current)} / ${formatTime(duration)}`
            : loaded && duration > 0
              ? formatTime(duration)
              : 'Voice message'}
        </Text>
      </Pressable>
    </View>
  )
}
