import React, {createContext, useContext, useMemo, useState} from 'react'

export type StatsScope = 'league' | 'cup' | 'both' | 'friendlies'

type StatsScopeContextValue = {
  scope: StatsScope
  setScope: (scope: StatsScope) => void
}

const StatsScopeContext = createContext<StatsScopeContextValue>({
  scope: 'league',
  setScope: () => {},
})

export function StatsScopeProvider({children}: {children: React.ReactNode}) {
  const [scope, setScope] = useState<StatsScope>('league')
  const value = useMemo(() => ({scope, setScope}), [scope])
  return (
    <StatsScopeContext.Provider value={value}>
      {children}
    </StatsScopeContext.Provider>
  )
}

export function useStatsScope() {
  return useContext(StatsScopeContext)
}

/** League = tournament_id 0; cup = tournament_id > 0; both = league+cup; friendlies = is_friendly. */
export function matchMatchesScope(
  tournamentId: number | null | undefined,
  scope: StatsScope,
  isFriendly?: boolean | null,
): boolean {
  const friendly = Boolean(isFriendly)
  if (scope === 'friendlies') return friendly
  if (friendly) return false
  if (scope === 'both') return true
  const isCup = Number(tournamentId) > 0
  return scope === 'cup' ? isCup : !isCup
}

/** Filter matches by league/cup/friendlies scope (strict: missing tournament_id is league). */
export function filterMatchesByScope<
  T extends {tournament_id?: number | null; is_friendly?: boolean | null},
>(matches: T[], scope: StatsScope): T[] {
  return matches.filter(m =>
    matchMatchesScope(m.tournament_id, scope, m.is_friendly),
  )
}
