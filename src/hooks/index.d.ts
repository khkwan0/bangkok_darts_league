import type { DivisionData } from '@/types'

export interface Country {
  id: number
  name_en: string
  name_th: string
  iso_3166_1_alpha_2_code: string
  emoji: string
}

export interface TeamStats {
  id: number
  name: string
  points: number
  wins: number
  losses: number
  eightBall: []
  nineBall: []
}

export interface League {
  getMatchById(matchId: number): Promise<{status: string; data: Match}>
  GetSeason(): Promise<{status: string; data: string}>
  GetStandings(seasonId?: number | null): Promise<DivisionData[]>
  GetTeams(): Promise<Team[]>
  GetTeamsBySeason(
    season?: number | null,
    options?: {includeInactive?: boolean; includeNoDivision?: boolean},
  ): Promise<Team[]>
  GetPlayerTeamsForSeason(
    playerId: number,
    season?: number | string | null,
    options?: {includeInactive?: boolean},
  ): Promise<{id: number; name?: string; short_name?: string}[]>
  GetTeamSeasonLineage(teamId: number): Promise<
    {
      season_id: number
      team_id: number
      season_name: string
      short_name?: string
      is_active: boolean
    }[]
  >
  GetSeasons(): Promise<{
    status?: string
    data?: {
      id: number
      name?: string
      short_name?: string
      status_id?: number
    }[]
  }>
  GetCompletedMatchesByTeamId(
    teams: {id: number}[],
  ): Promise<{data: CompletedMatchType[]}>
  GrantPrivilege(
    playerId: number,
    teamId: number,
    level: number,
  ): Promise<{status: string}>
  RevokePrivileges(playerId: number, teamId: number): Promise<{status: string}>
  SaveNewPlayer(
    nickname: string,
    firstName: string,
    lastName: string,
    email: string,
  ): Promise<{status: string; data?: {playerId: number}; msg?: string}>
  GetUniquePlayers(): Promise<{data: Player[]}>
  GetPlayerName(playerId: number): Promise<{
    status?: string
    data?: {
      name?: string
      nickname?: string
      firstname?: string | null
      lastname?: string | null
      profile_picture?: string | null
    }
  }>
  AddPlayerToTeam(
    playerId: number,
    teamId: number,
  ): Promise<{status: string; msg?: string}>
  GetCountries(): Promise<{status: string; data: Country[]}>
  GetTeamStats(seasonId?: number | null): Promise<TeamStats>
  GetVenues(): Promise<Venue[]>
  GetMatchesBySeason(seasonId: number | string): Promise<any>
  RemovePlayerFromTeam(
    playerId: number,
    teamId: number,
  ): Promise<{status: string}>
  MergeAltIntoTeamMaster(
    teamId: number,
    masterPlayerId: number,
    altPlayerId: number,
  ): Promise<{status: string; error?: string}>
  GetTeamPlayerMerges(teamId: number): Promise<{
    status: string
    error?: string
    data?: Array<{
      merge_log_id: number
      alt_player_id: number
      master_player_id: number
      alt_nickname: string | null
      master_nickname: string | null
      merged_at: string
      merged_by_nickname: string | null
      transferred_frames_count: number
      transferred_darts_stats_count: number
      copied_avatar: boolean
      reverted_at: string | null
      reverted_by_nickname: string | null
      active: boolean
    }>
  }>
  UnmergeTeamPlayer(
    teamId: number,
    mergeLogId: number,
  ): Promise<{status: string; error?: string}>
  GetLiveScores(
    miniLeagueId?: number | null,
  ): Promise<{status: string; data: Match[]}>
}

export interface Match {
  GetMatchMetadata(matchId: number): Promise<MatchMetadata>
  AcceptRescheduleProposal(
    matchId: number,
    teamId: number,
  ): Promise<{status: string} | null>
  ConfirmMatch(
    matchId: number,
    teamId: number,
  ): Promise<{status: string; data?: any} | null>
  UnconfirmMatch(matchId: number, teamId: number): Promise<any | null>
  GetMatchDetails(matchId: number): Promise<MatchDetails>
}

export interface Teams {
  GetTeams(): Promise<Team[]>
  GetTeam(teamId: number): Promise<Team>
  GetTeamPlayers(teamId: number): Promise<Player[]>
  GetTeamMatches(teamId: number): Promise<Match[]>
  GetPlayers(
    teamid?: number,
    activeOnly?: boolean,
    matchId?: number | null,
  ): Promise<{data: any[]}>
  AddExistingPlayerToTeam(
    teamId: number,
    playerId: number,
  ): Promise<{status: string}>
  GetTeamStats(teamId: number): Promise<TeamStats>
  GetTeamInternalStats(
    teamId: number,
    options?: {lineage?: boolean},
  ): Promise<TeamStats>
  GetTeamInfo(teamId: number): Promise<{status: string; data?: any}>
  UpdateTeamNames(
    teamId: number,
    names: {name: string; short_name: string; very_short_name?: string},
  ): Promise<{
    status: string
    error?: string
    name?: string
    short_name?: string
    very_short_name?: string
  }>
  GetTeamLogoHistory(teamId: number): Promise<{
    status: string
    error?: string
    data?: {current: string | null; history: string[]}
  }>
  UploadTeamLogo(
    teamId: number,
    path: string,
  ): Promise<{status: string; error?: string; filename?: string}>
  RestoreTeamLogo(
    teamId: number,
    filename: string,
  ): Promise<{status: string; error?: string; filename?: string}>
}

export interface Account {
  GetUnreadMessageCount(): Promise<number>
  CheckVersion(): Promise<boolean>
  GetAccount(): Promise<{status: string; data: Account}>
  GetAccountUsername(): Promise<{status: string; data: string}>
  UpdateAccount(account: Account): Promise<{status: string}>
  SetFirstName(firstName: string): Promise<{status: string}>
  SetLastName(lastName: string): Promise<{status: string}>
  SetNickName(nickname: string): Promise<{status: string}>
  SetNationality(nationality: number): Promise<{status: string; data: Country}>
  SetEmail(email: string): Promise<{status: string}>
  SetPassword(password: string): Promise<{status: string}>
  SetProfilePicture(
    profilePicture: string,
  ): Promise<{status: string; data: string}>
  SaveAvatar(profilePicture: string): Promise<{status: string; data: string}>
  FetchUser(): Promise<{status: string; data: Account}>
  SetFavoriteVenues(
    favoriteVenues: number[],
  ): Promise<{status: string}>
  ToggleFavoriteVenue(venueId: number): Promise<{status: string}>
}

export function useLeague(): League
export function useTeams(): Teams
export function usePlayers(): Player[]
export function useMatch(): Match
export function useLeague(): League
export function useTeams(): Team[]
export function usePlayers(): Player[]
export function useMatches(): Match[]
export function useAccount(): Account
export function useSeason(): {
  GetMatches: (options?: string[]) => Promise<any>
  GetMatchesBySeason: (season: number | string) => Promise<any>
}
