import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition'
import {useEffect, useRef, useState} from 'react'
import {Alert} from 'react-native'

type UseSpeechDictateOptions = {
  /** BCP-47 language tag, e.g. en-US or th-TH */
  lang?: string
  /** Called with the full composed text (baseline + latest transcript). */
  onTranscript: (text: string) => void
  /** Snapshot of the current input when listening starts. */
  getBaseline: () => string
  disabled?: boolean
}

export function speechLangFromI18n(language?: string | null) {
  return (language || 'en').toLowerCase().startsWith('th') ? 'th-TH' : 'en-US'
}

/**
 * On-device speech-to-text (SFSpeechRecognizer / Android SpeechRecognizer).
 * Requires a native build that includes expo-speech-recognition.
 */
export function useSpeechDictate({
  lang = 'en-US',
  onTranscript,
  getBaseline,
  disabled = false,
}: UseSpeechDictateOptions) {
  const [listening, setListening] = useState(false)
  const [level, setLevel] = useState(0)
  const baselineRef = useRef('')
  const onTranscriptRef = useRef(onTranscript)
  const getBaselineRef = useRef(getBaseline)

  useEffect(() => {
    onTranscriptRef.current = onTranscript
  }, [onTranscript])

  useEffect(() => {
    getBaselineRef.current = getBaseline
  }, [getBaseline])

  useSpeechRecognitionEvent('start', () => {
    setListening(true)
    setLevel(0.15)
  })

  useSpeechRecognitionEvent('end', () => {
    setListening(false)
    setLevel(0)
  })

  useSpeechRecognitionEvent('result', event => {
    const transcript = String(event.results?.[0]?.transcript || '').trim()
    if (!transcript) return
    const base = baselineRef.current
    onTranscriptRef.current(base ? `${base} ${transcript}`.trim() : transcript)
  })

  useSpeechRecognitionEvent('error', event => {
    setListening(false)
    setLevel(0)
    const code = String(event.error || '')
    if (code === 'aborted' || code === 'no-speech') return
    Alert.alert(
      'Could not convert speech',
      code === 'not-allowed'
        ? 'Allow microphone and speech recognition to dictate.'
        : event.message || 'Try again, or type instead.',
    )
  })

  useSpeechRecognitionEvent('volumechange', event => {
    const value = Number(event.value)
    if (!Number.isFinite(value)) return
    // Native volumechange is roughly -2..10; below 0 is effectively silence.
    setLevel(Math.max(0, Math.min(1, (value + 2) / 12)))
  })

  useEffect(() => {
    return () => {
      try {
        ExpoSpeechRecognitionModule.abort()
      } catch {
        // ignore
      }
    }
  }, [])

  async function start() {
    if (disabled || listening) return
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync()
    if (!perm.granted) {
      Alert.alert(
        'Microphone needed',
        'Allow microphone and speech recognition to dictate.',
      )
      return
    }
    baselineRef.current = String(getBaselineRef.current() || '').trim()
    ExpoSpeechRecognitionModule.start({
      lang,
      interimResults: true,
      continuous: false,
      volumeChangeEventOptions: {enabled: true, intervalMillis: 100},
    })
  }

  function stop() {
    try {
      ExpoSpeechRecognitionModule.stop()
    } catch {
      // ignore
    }
  }

  async function toggle() {
    if (listening) {
      stop()
      return
    }
    await start()
  }

  return {
    listening,
    level: listening ? level || 0.15 : 0,
    start,
    stop,
    toggle,
  }
}
