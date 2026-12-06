import {useChatColors} from '@/components/Messages/chatTheme'
import {ThemedText as Text} from '@/components/ThemedText'
import {useAccount} from '@/hooks/useAccount'
import {useHideTabBar} from '@/hooks/useHideTabBar'
import {useRouter} from 'expo-router'
import React, {useState} from 'react'
import {Pressable, ScrollView, TextInput, View} from 'react-native'

export default function NewGroupScreen() {
  const account = useAccount()
  const router = useRouter()
  const colors = useChatColors()
  useHideTabBar()
  const [title, setTitle] = useState('')
  const [query, setQuery] = useState('')
  const [people, setPeople] = useState<Array<{id: number; nickname: string}>>([])
  const [picked, setPicked] = useState<number[]>([])
  const [busy, setBusy] = useState(false)

  async function search(value: string) {
    setQuery(value)
    if (value.trim().length < 2) {
      setPeople([])
      return
    }
    const res = await account.SearchChatPlayers(value)
    if (res?.status === 'ok' && Array.isArray(res.data)) setPeople(res.data)
  }

  async function create() {
    if (!title.trim() || busy) return
    setBusy(true)
    const res = await account.CreateGroupConversation(title.trim(), picked)
    setBusy(false)
    if (res?.status === 'ok' && res.data?.id) {
      router.replace(`/messages/c/${res.data.id}` as any)
    }
  }

  return (
    <View style={{flex: 1, backgroundColor: colors.page}}>
      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          padding: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          backgroundColor: colors.card,
        }}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Group name"
          placeholderTextColor={colors.muted}
          maxLength={50}
          style={{
            flex: 1,
            height: 40,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 8,
            paddingHorizontal: 12,
            color: colors.ink,
          }}
        />
        <Pressable
          onPress={() => void create()}
          disabled={!title.trim() || busy}
          style={{
            backgroundColor: colors.accent,
            borderRadius: 8,
            paddingHorizontal: 14,
            justifyContent: 'center',
            opacity: !title.trim() || busy ? 0.5 : 1,
          }}>
          <Text className="font-semibold" style={{color: '#fff'}}>
            Create
          </Text>
        </Pressable>
      </View>
      <TextInput
        value={query}
        onChangeText={value => void search(value)}
        placeholder="Search by display name"
        placeholderTextColor={colors.muted}
        style={{
          margin: 12,
          height: 40,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 8,
          paddingHorizontal: 12,
          color: colors.ink,
          backgroundColor: colors.card,
        }}
      />
      <ScrollView>
        {people.map(player => {
          const on = picked.includes(player.id)
          return (
            <Pressable
              key={player.id}
              onPress={() =>
                setPicked(current =>
                  current.includes(player.id)
                    ? current.filter(id => id !== player.id)
                    : [...current, player.id],
                )
              }
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingHorizontal: 16,
                paddingVertical: 12,
                backgroundColor: on ? colors.mine : colors.card,
                borderBottomWidth: 1,
                borderBottomColor: colors.line,
              }}>
              <Text>{player.nickname}</Text>
              <Text style={{color: colors.accent}}>{on ? 'Added' : 'Add'}</Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}
