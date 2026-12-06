import {Image} from 'expo-image'
import React, {useMemo} from 'react'
import {Pressable, StyleProp, ViewStyle} from 'react-native'

import {resolveBundledSticker} from '@/components/Messages/bundledStickers'

export type MessageStickerProps = {
  /** Remote URL fallback when the sticker is not in the bundled League pack. */
  uri?: string
  /** Stable art key from the API (e.g. nice). */
  stickerKey?: string | null
  label?: string
  animated?: boolean
  size?: number
  headers?: Record<string, string>
  onPress?: () => void
  style?: StyleProp<ViewStyle>
}

/**
 * Chat sticker image. Uses expo-image so GIF/WebP stickers animate.
 * Prefers a bundled League asset when key/label match; otherwise loads uri.
 */
export default function MessageSticker({
  uri,
  stickerKey,
  label,
  animated = true,
  size = 120,
  headers,
  onPress,
  style,
}: MessageStickerProps) {
  const bundled = useMemo(
    () => resolveBundledSticker({key: stickerKey, label}),
    [stickerKey, label],
  )
  const source = useMemo(() => {
    if (bundled != null) return bundled
    if (uri) return {uri, headers}
    return undefined
  }, [bundled, uri, headers])

  if (!source) return null

  // Keep bundled vs remote caches distinct so an old broken remote GIF cannot
  // stick around after we ship the local League pack.
  // Version prefix busts expo-image cache when League GIF encoding changes.
  const recyclingKey =
    bundled != null
      ? `bundled-safari-v1-${stickerKey || label || bundled}`
      : `remote-${uri || 'sticker'}`

  // League stickers are always animated GIFs; never gate autoplay on a missing
  // `animated` flag from an older API payload.
  const shouldAnimate = animated || bundled != null

  const image = (
    <Image
      source={source}
      style={{width: size, height: size}}
      contentFit="contain"
      accessibilityLabel={label || 'Sticker'}
      autoplay={shouldAnimate}
      recyclingKey={recyclingKey}
    />
  )
  if (!onPress) return image
  return (
    <Pressable onPress={onPress} style={style} accessibilityRole="button">
      {image}
    </Pressable>
  )
}
