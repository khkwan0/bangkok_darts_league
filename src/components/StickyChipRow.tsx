import {ThemedText as Text} from '@/components/ThemedText'
import {useTheme} from 'expo-router/react-navigation'
import React from 'react'
import {Pressable, ScrollView, View} from 'react-native'

export type StickyChip = {
  id: number
  label: string
  mark?: boolean
}

export function StickyChipRow({
  allLabel,
  allSelected,
  onSelectAll,
  chips,
  selectedId,
  onSelect,
  minChips = 2,
}: {
  allLabel: string
  allSelected: boolean
  onSelectAll: () => void
  chips: StickyChip[]
  selectedId: number | null
  onSelect: (id: number) => void
  /** Hide the row until there are at least this many chips beside All. */
  minChips?: number
}) {
  const {colors} = useTheme()
  if (chips.length < minChips) return null

  const chipStyle = (active: boolean) => ({
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
    backgroundColor: active ? colors.primary : colors.background,
    borderWidth: 1,
    borderColor: active ? colors.primary : '#8884',
  })

  const labelStyle = (active: boolean) => ({
    color: active ? '#fff' : colors.text,
    fontWeight: active ? ('700' as const) : ('500' as const),
    fontSize: 13,
  })

  return (
    <View
      style={{flexDirection: 'row', alignItems: 'center', marginBottom: 8}}>
      <Pressable onPress={onSelectAll} style={chipStyle(allSelected)}>
        <Text style={labelStyle(allSelected)}>{allLabel}</Text>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flex: 1}}>
        {chips.map(chip => {
          const active = !allSelected && Number(chip.id) === Number(selectedId)
          return (
            <Pressable
              key={`${chip.id}-${chip.label}`}
              onPress={() => onSelect(chip.id)}
              style={chipStyle(active)}>
              <Text style={labelStyle(active)}>
                {chip.label}
                {chip.mark ? ' ·' : ''}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}

export function teamChipLabel(
  team: {
    name?: string | null
    short_name?: string | null
    season_name?: string | null
    season_short_name?: string | null
  },
  peers: {name?: string | null; short_name?: string | null}[],
): string {
  const base = team.short_name || team.name || ''
  const repeats =
    peers.filter(peer => (peer.short_name || peer.name || '') === base).length >
    1
  if (!repeats) return base
  const season = team.season_short_name || team.season_name
  return season ? `${base} · ${season}` : base
}
