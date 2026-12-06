import {ThemedText as Text} from '@/components/ThemedText'
import {useChatColors} from '@/components/Messages/chatTheme'
import config from '@/config'
import {useAccount} from '@/hooks/useAccount'
import {useFocusEffect} from 'expo-router/react-navigation'
import React from 'react'
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  Text as RNText,
  View,
} from 'react-native'

type BlockedPlayer = {
  id: number
  nickname: string | null
  profile_picture: string | null
}

export default function BlockedPlayersScreen() {
  const account = useAccount()
  const accountRef = React.useRef(account)
  const colors = useChatColors()
  const [rows, setRows] = React.useState<BlockedPlayer[]>([])
  const [loading, setLoading] = React.useState(true)
  const [busyId, setBusyId] = React.useState<number | null>(null)

  React.useEffect(() => {
    accountRef.current = account
  }, [account])

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await accountRef.current.GetBlockedPlayers()
      if (res?.status === 'ok' && Array.isArray(res.data)) {
        setRows(res.data)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useFocusEffect(
    React.useCallback(() => {
      void load()
    }, [load]),
  )

  async function unblock(playerId: number) {
    setBusyId(playerId)
    try {
      const res = await accountRef.current.UnblockPlayer(playerId)
      if (res?.status === 'ok' && Array.isArray(res.data)) {
        setRows(res.data)
      } else if (res?.status === 'ok') {
        setRows(current => current.filter(row => row.id !== playerId))
      }
    } finally {
      setBusyId(null)
    }
  }

  return (
    <View style={{flex: 1, backgroundColor: colors.page}}>
      {loading ? (
        <View style={{paddingTop: 40, alignItems: 'center'}}>
          <ActivityIndicator color={colors.muted} />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={
            rows.length === 0 ? {flexGrow: 1, justifyContent: 'center'} : {paddingVertical: 8}
          }
          ListEmptyComponent={
            <Text style={{textAlign: 'center', color: colors.muted, paddingHorizontal: 24}}>
              No blocked players
            </Text>
          }
          renderItem={({item}) => {
            const name = item.nickname || 'Player'
            const letter = (name.trim()[0] || '?').toUpperCase()
            return (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  backgroundColor: colors.card,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.line,
                }}>
                {item.profile_picture ? (
                  <Image
                    source={{uri: config.profileUrl + item.profile_picture}}
                    style={{width: 40, height: 40, borderRadius: 20}}
                  />
                ) : (
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: colors.accent,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <RNText style={{color: '#fff', fontWeight: '700'}}>{letter}</RNText>
                  </View>
                )}
                <Text style={{flex: 1, color: colors.ink}} numberOfLines={1}>
                  {name}
                </Text>
                <Pressable
                  disabled={busyId === item.id}
                  onPress={() => void unblock(item.id)}
                  style={{paddingVertical: 6, paddingHorizontal: 10}}>
                  {busyId === item.id ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <Text style={{color: colors.accent}}>Unblock</Text>
                  )}
                </Pressable>
              </View>
            )
          }}
        />
      )}
    </View>
  )
}
