import {
  isTruncatedUrl,
  splitMessageLinks,
  truncateUrl,
} from '@/lib/messageLinks'
import * as Clipboard from 'expo-clipboard'
import * as Linking from 'expo-linking'
import React, {useMemo, useState} from 'react'
import {
  Image,
  Modal,
  Pressable,
  Text,
  View,
} from 'react-native'

export type MessageLinkPreview = {
  url: string
  title?: string | null
  description?: string | null
  image?: string | null
  site?: string | null
} | null

type Props = {
  text: string
  ink: string
  accent: string
  muted: string
  card: string
  line: string
  preview?: MessageLinkPreview
}

export default function MessageLinkBody({
  text,
  ink,
  accent,
  muted,
  card,
  line,
  preview,
}: Props) {
  const parts = useMemo(() => splitMessageLinks(text), [text])
  const [fullLink, setFullLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  async function copyLink(url: string) {
    try {
      await Clipboard.setStringAsync(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <View>
      <Text style={{color: ink}}>
        {parts.map((part, index) => {
          if (part.type === 'text') {
            return <Text key={`t-${index}`}>{part.value}</Text>
          }
          const truncated = isTruncatedUrl(part.href)
          const label = truncated ? truncateUrl(part.href) : part.href
          return (
            <Text
              key={`u-${index}`}
              onPress={() => void Linking.openURL(part.href)}
              onLongPress={() => {
                setCopied(false)
                setFullLink(part.href)
              }}
              delayLongPress={280}
              style={{color: accent, textDecorationLine: 'underline'}}>
              {label}
            </Text>
          )
        })}
      </Text>
      {preview?.url ? (
        <Pressable
          onPress={() => void Linking.openURL(preview.url)}
          onLongPress={() => {
            setCopied(false)
            setFullLink(preview.url)
          }}
          delayLongPress={280}
          style={{
            marginTop: 8,
            borderWidth: 1,
            borderColor: line,
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: card,
          }}>
          {preview.image ? (
            <Image
              source={{uri: preview.image}}
              style={{width: '100%', height: 120}}
              resizeMode="cover"
            />
          ) : null}
          <View style={{paddingHorizontal: 10, paddingVertical: 8, gap: 2}}>
            <Text style={{color: muted, fontSize: 11}} numberOfLines={1}>
              {preview.site || truncateUrl(preview.url, 36)}
            </Text>
            {preview.title ? (
              <Text style={{color: ink, fontWeight: '600'}} numberOfLines={2}>
                {preview.title}
              </Text>
            ) : null}
            {preview.description ? (
              <Text style={{color: muted, fontSize: 12}} numberOfLines={2}>
                {preview.description}
              </Text>
            ) : null}
          </View>
        </Pressable>
      ) : null}

      <Modal
        visible={Boolean(fullLink)}
        transparent
        animationType="fade"
        onRequestClose={() => setFullLink(null)}>
        <Pressable
          style={{
            flex: 1,
            backgroundColor: 'rgba(15,23,42,0.45)',
            justifyContent: 'center',
            padding: 24,
          }}
          onPress={() => setFullLink(null)}>
          <Pressable
            onPress={event => event.stopPropagation()}
            style={{
              backgroundColor: card,
              borderRadius: 14,
              padding: 16,
              borderWidth: 1,
              borderColor: line,
              gap: 12,
            }}>
            <Text style={{color: ink, fontWeight: '600', fontSize: 16}}>
              Link
            </Text>
            <Text style={{color: muted, fontSize: 13}} selectable>
              {fullLink}
            </Text>
            <View style={{flexDirection: 'row', gap: 8, justifyContent: 'flex-end'}}>
              <Pressable
                onPress={() => setFullLink(null)}
                style={{paddingVertical: 10, paddingHorizontal: 12}}>
                <Text style={{color: muted}}>Close</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (fullLink) void Linking.openURL(fullLink)
                }}
                style={{paddingVertical: 10, paddingHorizontal: 12}}>
                <Text style={{color: accent, fontWeight: '600'}}>Open</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (fullLink) void copyLink(fullLink)
                }}
                style={{
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  borderRadius: 8,
                  backgroundColor: accent,
                }}>
                <Text style={{color: '#fff', fontWeight: '600'}}>
                  {copied ? 'Copied' : 'Copy'}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}
