import {ThemedText as Text} from '@/components/ThemedText'
import {useColorScheme} from '@/hooks/useColorScheme'
import Ionicons from '@expo/vector-icons/Ionicons'
import React from 'react'
import {useTranslation} from 'react-i18next'
import {ActivityIndicator, Alert, Pressable, View} from 'react-native'

export const STANDARD_MESSAGE_EMOJIS = [
  '👍',
  '😎',
  '😍',
  '😠',
  '🥺',
  '😭',
  '😮',
] as const

export type MessageReactionSummary = {
  emoji: string
  count: number
  mine: boolean
}

export type MessageReactionRow = {
  emoji: string
  player_id: number
}

/** Build viewer-scoped reaction chips from raw rows (socket broadcasts). */
export function summarizeReactionRows(
  rows: MessageReactionRow[],
  viewerId: number,
): MessageReactionSummary[] {
  const byEmoji = new Map<string, {count: number; mine: boolean}>()
  for (const row of rows) {
    const emoji = String(row.emoji || '')
    if (!emoji) continue
    const current = byEmoji.get(emoji) ?? {count: 0, mine: false}
    current.count += 1
    if (Number(row.player_id) === viewerId) current.mine = true
    byEmoji.set(emoji, current)
  }
  return STANDARD_MESSAGE_EMOJIS.filter(emoji => byEmoji.has(emoji)).map(emoji => ({
    emoji,
    count: byEmoji.get(emoji)!.count,
    mine: byEmoji.get(emoji)!.mine,
  }))
}

/** Emoji strip shown above a chat bubble in normal layout flow. */
export function ReactionEmojiBar({
  myEmoji,
  pending = false,
  onSelect,
  onRequestUnsend,
}: {
  myEmoji: string | null
  pending?: boolean
  onSelect: (emoji: string) => void
  onRequestUnsend: (emoji: string) => void
}) {
  const {t} = useTranslation()
  const colorScheme = useColorScheme()
  const isDark = colorScheme === 'dark'

  return (
    <View
      style={{
        flexDirection: 'row',
        alignSelf: 'flex-start',
        borderRadius: 999,
        borderWidth: 1,
        borderColor: isDark ? '#475569' : '#e2e8f0',
        backgroundColor: isDark ? '#0f172a' : '#ffffff',
        paddingHorizontal: 4,
        paddingVertical: 2,
        elevation: 4,
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 6,
        shadowOffset: {width: 0, height: 2},
      }}>
      {STANDARD_MESSAGE_EMOJIS.map(emoji => {
        const selected = myEmoji === emoji
        return (
          <Pressable
            key={emoji}
            disabled={pending}
            onPress={() => onSelect(emoji)}
            onLongPress={() => {
              if (!selected) return
              onRequestUnsend(emoji)
            }}
            delayLongPress={350}
            accessibilityRole="button"
            accessibilityState={{selected}}
            accessibilityLabel={
              selected
                ? `Long press to remove ${emoji}`
                : t('message_react_with', {emoji})
            }
            style={{
              paddingHorizontal: 6,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: selected
                ? isDark
                  ? 'rgba(37, 99, 235, 0.35)'
                  : 'rgba(59, 130, 246, 0.12)'
                : 'transparent',
            }}>
            <Text style={{fontSize: 18}}>{emoji}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export function confirmUnsendReaction(onConfirm: () => void) {
  Alert.alert('Unsend this reaction?', undefined, [
    {
      text: 'Unsend',
      style: 'destructive',
      onPress: onConfirm,
    },
    {text: 'Cancel', style: 'cancel'},
  ])
}

export default function MessageReactions({
  messageId,
  reactions,
  alignEnd,
  onReact,
  canReact = true,
  mode = 'full',
  open,
  onOpenChange,
}: {
  messageId: number
  reactions: MessageReactionSummary[]
  alignEnd: boolean
  onReact: (
    messageId: number,
    emoji: string,
  ) => Promise<MessageReactionSummary[] | null>
  /** When false, hide the react control and treat chips as display-only. */
  canReact?: boolean
  /** `full` = chips + trigger, `trigger` = picker button only, `chips` = summaries only. */
  mode?: 'full' | 'trigger' | 'chips'
  /** Controlled open state — picker itself is rendered by the parent above the bubble. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const {t} = useTranslation()
  const colorScheme = useColorScheme()
  const isDark = colorScheme === 'dark'
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const showChips = mode === 'full' || mode === 'chips'
  const showTrigger = canReact && (mode === 'full' || mode === 'trigger')
  const expanded = Boolean(open)

  async function react(emoji: string) {
    if (!canReact || pending) return
    setPending(true)
    setError(null)
    try {
      const next = await onReact(messageId, emoji)
      if (!next) {
        setError(t('message_reaction_failed'))
        return
      }
      onOpenChange?.(false)
    } catch {
      setError(t('message_reaction_failed'))
    } finally {
      setPending(false)
    }
  }

  if (!showChips && !showTrigger) return null
  if (showChips && !showTrigger && reactions.length === 0) return null

  return (
    <View
      style={{
        marginTop: mode === 'trigger' ? 0 : 4,
        alignItems: alignEnd ? 'flex-end' : 'flex-start',
        gap: 4,
      }}>
      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center'}}>
        {showChips
          ? reactions.map(reaction => {
              const chipStyle = {
                flexDirection: 'row' as const,
                alignItems: 'center' as const,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: reaction.mine
                  ? isDark
                    ? '#60a5fa'
                    : '#3b82f6'
                  : isDark
                    ? '#475569'
                    : '#e2e8f0',
                backgroundColor: reaction.mine
                  ? isDark
                    ? 'rgba(37, 99, 235, 0.35)'
                    : 'rgba(59, 130, 246, 0.12)'
                  : isDark
                    ? '#0f172a'
                    : '#ffffff',
                paddingHorizontal: 8,
                paddingVertical: 2,
              }
              const countStyle = {
                marginLeft: 4,
                fontSize: 12,
                fontWeight: '600' as const,
                color: reaction.mine
                  ? isDark
                    ? '#bfdbfe'
                    : '#1d4ed8'
                  : isDark
                    ? '#cbd5e1'
                    : '#475569',
              }
              if (!canReact) {
                return (
                  <View key={reaction.emoji} style={chipStyle}>
                    <Text style={{fontSize: 14}}>{reaction.emoji}</Text>
                    <Text style={countStyle}>{reaction.count}</Text>
                  </View>
                )
              }
              return (
                <Pressable
                  key={reaction.emoji}
                  disabled={pending}
                  onPress={() => {
                    if (reaction.mine) return
                    void react(reaction.emoji)
                  }}
                  onLongPress={() => {
                    if (!reaction.mine) return
                    confirmUnsendReaction(() => {
                      void react(reaction.emoji)
                    })
                  }}
                  delayLongPress={350}
                  accessibilityRole="button"
                  accessibilityState={{selected: reaction.mine}}
                  accessibilityLabel={
                    reaction.mine
                      ? `Long press to remove ${reaction.emoji}`
                      : t('message_react_with', {emoji: reaction.emoji})
                  }
                  style={chipStyle}>
                  <Text style={{fontSize: 14}}>{reaction.emoji}</Text>
                  <Text style={countStyle}>{reaction.count}</Text>
                </Pressable>
              )
            })
          : null}
        {showTrigger ? (
          <Pressable
            onPress={() => {
              // Prefer explicit open/close over toggle so outside-dismiss
              // does not immediately reopen on the same tap.
              if (expanded) onOpenChange?.(false)
              else onOpenChange?.(true)
            }}
            accessibilityRole="button"
            accessibilityLabel={t('message_react')}
            accessibilityState={{expanded}}
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: isDark ? '#475569' : '#e2e8f0',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
            }}>
            {pending ? (
              <ActivityIndicator size="small" />
            ) : (
              <Ionicons name="happy-outline" size={16} color={isDark ? '#cbd5e1' : '#64748b'} />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text className="text-xs text-red-500">{error}</Text>
      ) : null}
    </View>
  )
}
