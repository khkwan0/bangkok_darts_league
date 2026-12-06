import {useColorScheme} from 'react-native'

/** Same surfaces as the website message window. */
export const CHAT_ACCENT = '#104499'

export function useChatColors() {
  const dark = useColorScheme() === 'dark'
  return {
    dark,
    page: dark ? '#0f172a' : '#f8fafc',
    card: dark ? '#1e293b' : '#ffffff',
    ink: dark ? '#f8fafc' : '#0f172a',
    muted: dark ? '#94a3b8' : '#64748b',
    line: dark ? '#334155' : '#e2e8f0',
    mine: dark ? '#1a3058' : '#e7eef8',
    accent: CHAT_ACCENT,
    // Brighter than league accent so URLs stay readable on dark bubbles.
    link: dark ? '#7dd3fc' : CHAT_ACCENT,
  }
}
