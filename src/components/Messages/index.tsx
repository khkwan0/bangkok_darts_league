import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import config from '@/config'
import {useChatColors} from '@/components/Messages/chatTheme'
import Ionicons from '@expo/vector-icons/Ionicons'
import {formatRelativeMessageListDate} from '@/lib/bangkokTime'
import {usePreferredTimeZone} from '@/hooks/usePreferredTimeZone'
import {useTabListContentContainerStyle} from '@/hooks/useTabListContentContainerStyle'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {useTranslation} from 'react-i18next'
import React from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  Text as RNText,
  TouchableOpacity,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {MessagesProps, Thread} from './types'

function inboxAvatarSource(
  item: Thread,
  apiBase: string,
  token: string,
): {uri: string; headers?: {Authorization: string}} | null {
  if (item.kind === 'group') {
    const photo = item.photo
    if (!photo) return null
    if (/^https?:\/\//i.test(photo)) return {uri: photo}
    if (photo.startsWith('/')) {
      const base = apiBase.replace(/\/$/, '')
      return {
        uri: `${base}${photo}`,
        headers: token ? {Authorization: `Bearer ${token}`} : undefined,
      }
    }
    return {uri: config.profileUrl + photo}
  }
  if (!item.other_player_profile_picture) return null
  return {uri: config.profileUrl + item.other_player_profile_picture}
}

export default function Messages({
  threads,
  loading,
  onThreadPress,
  onThreadDelete,
  onThreadMarkAllRead,
  onMarkAllThreadsRead,
  onDeleteAllThreads,
  onGroupMembers,
  onBlockPlayer,
  footerBusy,
}: MessagesProps) {
  const timeZone = usePreferredTimeZone()
  const {t} = useTranslation()
  const insets = useSafeAreaInsets()
  const listContentStyle = useTabListContentContainerStyle()
  const colors = useChatColors()
  const [token, setToken] = React.useState('')
  const [apiBase, setApiBase] = React.useState(config.apiUrl || '')

  React.useEffect(() => {
    void (async () => {
      const jwt = (await AsyncStorage.getItem('jwt')) || ''
      setToken(jwt)
      try {
        const saved = await AsyncStorage.getItem('api_url')
        if (saved?.trim()) setApiBase(saved.trim())
      } catch {
        // ignore
      }
    })()
  }, [])

  const showThreadOptions = (item: Thread) => {
    const buttons: {text: string; onPress?: () => void; style?: 'cancel' | 'destructive'}[] = []
    if (onThreadDelete && !item.system_key) {
      buttons.push({
        text: t('delete'),
        style: 'destructive',
        onPress: () => onThreadDelete(item),
      })
    }
    if (onThreadMarkAllRead) {
      buttons.push({
        text: t('mark_all_read'),
        onPress: () => onThreadMarkAllRead(item),
      })
    }
    if (buttons.length === 0) return
    buttons.push({text: t('cancel'), style: 'cancel'})
    Alert.alert(t('options'), '', buttons)
  }

  const renderThreadItem = ({item}: {item: Thread}) => {
    const threadId = item.id || item.thread_id || item.root_id
    const baseName = item.title || item.other_player_nickname || t('unknown')
    const displayName = baseName
    const lastMessagePreview = item.last_message_preview || item.last_message || ''
    const lastMessageDate = item.last_message_at || item.created_at
    const unreadCount = item.unread_count || 0
    const isPinned = Boolean(item.pinned)
    const isMuted = Boolean(item.muted)
    const avatarSource = inboxAvatarSource(item, apiBase, token)

    const dateText = lastMessageDate
      ? formatRelativeMessageListDate(lastMessageDate, t('yesterday'), timeZone)
      : ''

    const initial = (displayName.trim()[0] || '?').toUpperCase()
    const avatar = (
      <View style={{width: 48, height: 48, backgroundColor: 'transparent'}}>
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: colors.card,
          }}>
          {avatarSource ? (
            <Image
              source={avatarSource}
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: colors.card,
              }}
            />
          ) : (
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text className="text-base font-bold" style={{color: '#fff'}}>
                {initial}
              </Text>
            </View>
          )}
        </View>
        {item.kind === 'direct' &&
        (item.other_staff_role === 'captain' || item.other_staff_role === 'assistant') ? (
          <View
            accessibilityLabel={item.other_staff_role === 'captain' ? 'Captain' : 'Assistant'}
            style={{
              position: 'absolute',
              right: -2,
              bottom: -2,
              width: 18,
              height: 18,
              borderRadius: 9,
              backgroundColor: item.other_staff_role === 'captain' ? '#b45309' : '#0369a1',
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: colors.card,
            }}>
            <RNText style={{color: '#fff', fontSize: 10, fontWeight: '700'}}>
              {item.other_staff_role === 'captain' ? 'C' : 'A'}
            </RNText>
          </View>
        ) : null}
      </View>
    )
    return (
      <TouchableOpacity
        onPress={() => onThreadPress(item)}
        onLongPress={() => showThreadOptions(item)}
        activeOpacity={0.7}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          backgroundColor: colors.card,
        }}>
        {item.kind === 'direct' && onBlockPlayer ? (
          <Pressable
            onLongPress={() => onBlockPlayer(item)}
            delayLongPress={350}
            onPress={() => onThreadPress(item)}>
            {avatar}
          </Pressable>
        ) : (
          avatar
        )}
        <View className="flex-1" style={{backgroundColor: 'transparent'}}>
          <View
            className="flex-row items-center"
            style={{backgroundColor: 'transparent'}}>
            <Text
              className="text-base font-semibold"
              numberOfLines={1}
              style={{flexShrink: 1}}>
              {displayName}
            </Text>
            {item.kind === 'group' ? (
              <Pressable
                accessibilityLabel={`${item.member_count ?? 0} people`}
                onPress={() => onGroupMembers?.(item)}
                hitSlop={8}>
                <Text className="text-base font-semibold" style={{color: colors.muted}}>
                  {` (${item.member_count ?? 0})`}
                </Text>
              </Pressable>
            ) : null}
            <View
              style={{
                marginLeft: 'auto',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0,
                paddingLeft: 8,
                backgroundColor: 'transparent',
              }}>
              {isPinned ? (
                <RNText
                  accessibilityLabel="Pinned"
                  style={{fontSize: 13, lineHeight: 16, backgroundColor: 'transparent'}}>
                  📌
                </RNText>
              ) : null}
              {isMuted ? (
                <View
                  accessibilityLabel="Muted"
                  style={{
                    width: 16,
                    height: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'transparent',
                  }}>
                  <RNText style={{fontSize: 12, lineHeight: 14}}>🔔</RNText>
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      width: 14,
                      height: 1.5,
                      borderRadius: 1,
                      backgroundColor: colors.ink,
                      transform: [{rotate: '-45deg'}],
                    }}
                  />
                </View>
              ) : null}
              {dateText ? (
                <RNText
                  style={{
                    fontSize: 12,
                    color: colors.muted,
                    backgroundColor: 'transparent',
                  }}>
                  {dateText}
                </RNText>
              ) : null}
            </View>
          </View>
          <View
            className="flex-row items-center mt-0.5"
            style={{backgroundColor: 'transparent'}}>
            <Text
              className="flex-1 text-sm"
              style={{color: colors.muted}}
              numberOfLines={1}>
              {lastMessagePreview}
            </Text>
            {unreadCount > 0 ? (
              <View
                style={{
                  marginLeft: 8,
                  minWidth: 18,
                  height: 18,
                  borderRadius: 9,
                  paddingHorizontal: 5,
                  backgroundColor: colors.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text className="text-xs font-bold" style={{color: '#fff'}}>
                  {String(unreadCount)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    )
  }

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" />
      </View>
    )
  }

  const showFooter =
    threads.length > 0 && (onMarkAllThreadsRead || onDeleteAllThreads)
  const hasUnreadThreads = threads.some(t => (t.unread_count || 0) > 0)

  const listFooter = showFooter ? (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: colors.line,
        backgroundColor: colors.card,
        paddingBottom: Math.max(insets.bottom, 12),
      }}
      >
      <View className="flex-row flex-wrap justify-center gap-x-6 gap-y-2 px-4 py-3">
        {onMarkAllThreadsRead ? (
          <TouchableOpacity
            onPress={() => onMarkAllThreadsRead()}
            disabled={footerBusy || !hasUnreadThreads}
            activeOpacity={0.7}
            className="py-2">
            <Text
              className="text-base font-semibold"
              style={{
                color: colors.accent,
                opacity: footerBusy || !hasUnreadThreads ? 0.45 : 1,
              }}>
              {t('mark_all_conversations_read')}
            </Text>
          </TouchableOpacity>
        ) : null}
        {onDeleteAllThreads ? (
          <TouchableOpacity
            onPress={() => onDeleteAllThreads()}
            disabled={footerBusy}
            activeOpacity={0.7}
            className="py-2">
            <Text
              className="text-base font-semibold text-red-400"
              style={{opacity: footerBusy ? 0.5 : 1}}>
              {t('delete_all_threads')}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  ) : null

  return (
    <View
      className="flex-1"
      lightColor={colors.card}
      darkColor={colors.page}>
      <FlatList
        data={threads}
        renderItem={renderThreadItem}
        contentContainerStyle={listContentStyle}
        keyExtractor={(item, index) => {
          const threadId = item.id || item.thread_id || item.root_id
          return threadId ? String(threadId) : `thread-${index}`
        }}
        ListEmptyComponent={
          <View className="py-8 justify-center items-center">
            <Text className="opacity-60">{t('no_messages')}</Text>
          </View>
        }
        ListFooterComponent={listFooter ?? undefined}
      />
    </View>
  )
}

export function GroupMemberList({
  open,
  title,
  members,
  onClose,
}: {
  open: boolean
  title: string
  members: Array<{
    player_id: number
    nickname: string | null
    profile_picture?: string | null
    staff_role?: 'captain' | 'assistant' | null
  }>
  onClose: () => void
}) {
  const colors = useChatColors()
  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{flex: 1, backgroundColor: 'rgba(15,23,42,0.35)'}} onPress={onClose} />
      <View style={{maxHeight: '70%', backgroundColor: colors.card, paddingBottom: 24}}>
        <View
          className="flex-row items-center justify-between"
          style={{paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.card}}>
          <Text className="text-lg font-semibold">{`${title} (${members.length})`}</Text>
          <Pressable onPress={onClose}>
            <Text style={{color: colors.accent}}>Close</Text>
          </Pressable>
        </View>
        <FlatList
          data={members}
          keyExtractor={member => String(member.player_id)}
          style={{maxHeight: 420}}
          renderItem={({item}) => {
            const name = item.nickname || 'Player'
            const letter = (name.trim()[0] || '?').toUpperCase()
            return (
              <View
                className="flex-row items-center"
                style={{gap: 10, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.card}}>
                <View style={{width: 36, height: 36}}>
                  {item.profile_picture ? (
                    <Image
                      source={{uri: config.profileUrl + item.profile_picture}}
                      style={{width: 36, height: 36, borderRadius: 18}}
                    />
                  ) : (
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        backgroundColor: colors.accent,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <RNText style={{color: '#fff', fontWeight: '700'}}>{letter}</RNText>
                    </View>
                  )}
                  {item.staff_role === 'captain' || item.staff_role === 'assistant' ? (
                    <View
                      style={{
                        position: 'absolute',
                        right: -2,
                        bottom: -2,
                        width: 16,
                        height: 16,
                        borderRadius: 8,
                        backgroundColor: item.staff_role === 'captain' ? '#b45309' : '#0369a1',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 2,
                        borderColor: colors.card,
                      }}>
                      <RNText style={{color: '#fff', fontSize: 9, fontWeight: '700'}}>
                        {item.staff_role === 'captain' ? 'C' : 'A'}
                      </RNText>
                    </View>
                  ) : null}
                </View>
                <Text>{name}</Text>
              </View>
            )
          }}
        />
      </View>
    </Modal>
  )
}
