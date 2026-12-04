import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import config from '@/config'
import {leagueRequestHeaders} from '@/lib/leagueRequest'
import AsyncStorage from '@react-native-async-storage/async-storage'
import React, {useState} from 'react'
import {Pressable, TextInput} from 'react-native'

export default function MessagesAssistant() {
  const [prompt, setPrompt] = useState('')
  const [lines, setLines] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  async function ask() {
    const text = prompt.trim()
    if (!text || busy) return
    setPrompt('')
    setBusy(true)
    setLines(current => [...current, text])
    const token = await AsyncStorage.getItem('jwt')
    let apiDomain = (config.apiUrl || '').replace(/\/$/, '')
    const saved = await AsyncStorage.getItem('api_url')
    if (saved) apiDomain = saved.replace(/\/$/, '')
    const res = await fetch(apiDomain + '/message/assistant', {
      method: 'POST',
      headers: {
        ...leagueRequestHeaders(),
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({prompt: text}),
    })
    const data = await res.json()
    setLines(current => [...current, data.data?.text || data.error || 'No reply'])
    setBusy(false)
  }

  return (
    <View className="flex-1 p-4">
      <Text className="mb-3 text-lg font-semibold">Messages assistant</Text>
      {lines.map((line, index) => (
        <Text key={index} className="mb-2">
          {line}
        </Text>
      ))}
      <TextInput
        value={prompt}
        onChangeText={setPrompt}
        placeholder="Ask about a chat"
        className="rounded border px-3 py-2"
      />
      <Pressable onPress={() => void ask()} className="mt-2">
        <Text className="text-blue-500">{busy ? 'Thinking…' : 'Send'}</Text>
      </Pressable>
    </View>
  )
}
