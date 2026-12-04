export type AvailabilityStatus = 'in' | 'out'

export type AvailabilityCounts = {
  in: number
  out: number
  pending: number
}

export type AvailabilityPrompt = {
  matchId: number
  teamId: number
  isCaptain: boolean
  mine: AvailabilityStatus | null
  note: string | null
  counts: AvailabilityCounts | null
}

type Getter = (path: string) => Promise<any>

type Cache = {
  userId: number
  prompts: Map<number, AvailabilityPrompt>
  at: number
}

let cache: Cache | null = null
let inflight: Promise<void> | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach(listener => listener())
}

export function subscribeAvailability(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export type AvailabilityLive = {
  matchId: number
  counts: AvailabilityCounts
  person: {
    id: number
    name: string
    status: AvailabilityStatus
    note: string | null
  }
}

const liveListeners = new Set<(notice: AvailabilityLive) => void>()

export function subscribeAvailabilityLive(
  listener: (notice: AvailabilityLive) => void,
) {
  liveListeners.add(listener)
  return () => {
    liveListeners.delete(listener)
  }
}

function parseAvailabilityLive(payload: unknown): AvailabilityLive | null {
  if (!payload || typeof payload !== 'object') return null
  const row = payload as Record<string, unknown>
  const matchId = Number(row.matchId)
  const counts = row.counts
  const person = row.person
  if (!Number.isInteger(matchId) || matchId <= 0) return null
  if (!counts || typeof counts !== 'object' || !person || typeof person !== 'object') {
    return null
  }
  const countRow = counts as Record<string, unknown>
  const personRow = person as Record<string, unknown>
  const inn = Number(countRow.in)
  const out = Number(countRow.out)
  const pending = Number(countRow.pending)
  if (![inn, out, pending].every(n => Number.isFinite(n) && n >= 0)) return null
  const status = personRow.status === 'in' || personRow.status === 'out' ? personRow.status : null
  const id = Number(personRow.id)
  if (!status || !Number.isInteger(id) || id <= 0) return null
  const name =
    typeof personRow.name === 'string' && personRow.name.trim()
      ? personRow.name.trim().slice(0, 80)
      : 'Player'
  const note =
    status === 'out' && typeof personRow.note === 'string' && personRow.note.trim()
      ? personRow.note.trim().slice(0, 80)
      : null
  return {
    matchId,
    counts: {in: inn, out, pending},
    person: {id, name, status, note},
  }
}

/** Apply a server push. Drops it unless this device's cached prompt is a captain view. */
export function applyAvailabilityLive(userId: number, payload: unknown) {
  const notice = parseAvailabilityLive(payload)
  if (!notice || !cache || cache.userId !== userId) return
  const prompt = cache.prompts.get(notice.matchId)
  if (!prompt?.isCaptain) return
  prompt.counts = notice.counts
  if (notice.person.id === userId) {
    prompt.mine = notice.person.status
    prompt.note = notice.person.note
  }
  cache.at = Date.now()
  liveListeners.forEach(listener => listener(notice))
  emit()
}

export function availabilityPrompt(matchId: number): AvailabilityPrompt | null {
  return cache?.prompts.get(matchId) ?? null
}

export function writeAvailabilityPrompt(
  userId: number,
  prompt: AvailabilityPrompt,
) {
  if (!cache || cache.userId !== userId) {
    cache = {userId, prompts: new Map(), at: Date.now()}
  }
  cache.prompts.set(Number(prompt.matchId), {
    ...prompt,
    matchId: Number(prompt.matchId),
  })
  cache.at = Date.now()
  emit()
}

export function refreshAvailability(
  get: Getter,
  userId: number,
  force = false,
) {
  if (!userId) return Promise.resolve()
  if (inflight) return inflight
  if (
    !force &&
    cache &&
    cache.userId === userId &&
    Date.now() - cache.at < 15000
  ) {
    return Promise.resolve()
  }
  inflight = (async () => {
    const res = await get('/match-availability')
    if (res?.status !== 'ok' || !Array.isArray(res.prompts)) return
    const prompts = new Map<number, AvailabilityPrompt>()
    for (const prompt of res.prompts as AvailabilityPrompt[]) {
      prompts.set(Number(prompt.matchId), {
        ...prompt,
        matchId: Number(prompt.matchId),
      })
    }
    cache = {userId, prompts, at: Date.now()}
    emit()
  })().finally(() => {
    inflight = null
  })
  return inflight
}
