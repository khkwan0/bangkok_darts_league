import AsyncStorage from '@react-native-async-storage/async-storage'

export const MESSAGE_THREAD_CACHE_LIMIT = 40

type CachedThread<TMessage, TConversation> = {
  conversationId: number
  messages: TMessage[]
  conversation: TConversation | null
  updatedAt: number
}

function cacheKey(playerId: number, conversationId: number) {
  return `msg.thread.v1.${playerId}.${conversationId}`
}

function messageId(item: {id?: number}): number {
  return Number(item?.id) || 0
}

export async function readThreadCache<TMessage extends {id: number}, TConversation>(
  playerId: number,
  conversationId: number,
): Promise<CachedThread<TMessage, TConversation> | null> {
  if (!playerId || !conversationId) return null
  try {
    const raw = await AsyncStorage.getItem(cacheKey(playerId, conversationId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedThread<TMessage, TConversation>
    if (!parsed || !Array.isArray(parsed.messages)) return null
    return parsed
  } catch {
    return null
  }
}

export async function writeThreadCache<TMessage extends {id: number}, TConversation>(
  playerId: number,
  conversationId: number,
  messages: TMessage[],
  conversation: TConversation | null,
): Promise<void> {
  if (!playerId || !conversationId) return
  const trimmed = [...messages]
    .filter(item => messageId(item) > 0)
    .sort((a, b) => messageId(a) - messageId(b))
    .slice(-MESSAGE_THREAD_CACHE_LIMIT)
  const payload: CachedThread<TMessage, TConversation> = {
    conversationId,
    messages: trimmed,
    conversation,
    updatedAt: Date.now(),
  }
  try {
    await AsyncStorage.setItem(cacheKey(playerId, conversationId), JSON.stringify(payload))
  } catch {
    // ignore quota / serialization errors
  }
}

function hasBubbleContent(item: {
  message?: string | null
  sticker?: unknown
  attachments?: unknown[] | null
}): boolean {
  return Boolean(
    (item.message && String(item.message).length > 0) ||
      item.sticker ||
      (item.attachments && item.attachments.length > 0),
  )
}

/** Merge server rows into the local list by id; keep chronological order; cap at last 40. */
export function mergeThreadMessages<TMessage extends {id: number}>(
  current: TMessage[],
  incoming: TMessage[],
): TMessage[] {
  if (!incoming.length) return current.slice(-MESSAGE_THREAD_CACHE_LIMIT)
  const byId = new Map<number, TMessage>()
  for (const item of current) {
    const id = messageId(item)
    if (id > 0) byId.set(id, item)
  }
  for (const item of incoming) {
    const id = messageId(item)
    if (id <= 0) continue
    const prev = byId.get(id) as
      | (TMessage & {
          kind?: string
          unsent_at?: string | null
          message?: string | null
          sticker?: unknown
          attachments?: unknown[] | null
          link_preview?: unknown
        })
      | undefined
    const next = item as TMessage & {
      kind?: string
      unsent_at?: string | null
      message?: string | null
      sticker?: unknown
      attachments?: unknown[] | null
      link_preview?: unknown
    }
    // Never let a blank unsent row wipe content we already have locally.
    if (
      prev &&
      (next.kind === 'unsent' || next.unsent_at) &&
      !hasBubbleContent(next) &&
      hasBubbleContent(prev)
    ) {
      byId.set(id, {
        ...next,
        message: prev.message,
        sticker: prev.sticker,
        attachments: prev.attachments,
        link_preview: prev.link_preview,
      } as TMessage)
    } else {
      byId.set(id, item)
    }
  }
  return [...byId.values()]
    .sort((a, b) => messageId(a) - messageId(b))
    .slice(-MESSAGE_THREAD_CACHE_LIMIT)
}

export function latestCachedMessageId<TMessage extends {id: number}>(messages: TMessage[]): number {
  let max = 0
  for (const item of messages) {
    const id = messageId(item)
    if (id > max) max = id
  }
  return max
}
