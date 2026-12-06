import React, {useEffect, useRef, useState} from 'react'
import {
  Dimensions,
  FlatList,
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  Text,
  View,
} from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'

export type MessageImageItem = {
  id: string | number
  uri: string
}

const GAP = 4
const GRID_WIDTH = 200
const SINGLE_SIZE = 140

function cellSize(count: number) {
  if (count <= 1) return SINGLE_SIZE
  return Math.floor((GRID_WIDTH - GAP) / 2)
}

export default function MessageImageGrid({
  images,
  headers,
  hasCaption,
}: {
  images: MessageImageItem[]
  headers?: Record<string, string>
  hasCaption?: boolean
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  if (!images.length) return null

  const size = cellSize(images.length)
  const columns = images.length === 1 ? 1 : 2

  return (
    <>
      <View
        style={{
          width: images.length === 1 ? SINGLE_SIZE : GRID_WIDTH,
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: GAP,
          marginBottom: hasCaption ? 8 : 0,
        }}>
        {images.map((image, index) => (
          <Pressable
            key={String(image.id)}
            onPress={() => setOpenIndex(index)}
            style={{width: size, height: size, borderRadius: 8, overflow: 'hidden'}}>
            <Image
              source={{uri: image.uri, headers}}
              style={{width: size, height: size}}
              resizeMode="cover"
            />
          </Pressable>
        ))}
        {columns === 2 && images.length % 2 === 1 ? (
          <View style={{width: size, height: 0}} />
        ) : null}
      </View>
      <ImageCarousel
        images={images}
        headers={headers}
        index={openIndex}
        onClose={() => setOpenIndex(null)}
        onIndexChange={setOpenIndex}
      />
    </>
  )
}

function ImageCarousel({
  images,
  headers,
  index,
  onClose,
  onIndexChange,
}: {
  images: MessageImageItem[]
  headers?: Record<string, string>
  index: number | null
  onClose: () => void
  onIndexChange: (index: number) => void
}) {
  const listRef = useRef<FlatList<MessageImageItem>>(null)
  const width = Dimensions.get('window').width
  const open = index != null

  useEffect(() => {
    if (index == null) return
    const handle = requestAnimationFrame(() => {
      listRef.current?.scrollToIndex({index, animated: false})
    })
    return () => cancelAnimationFrame(handle)
  }, [index, open])

  function onMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = Math.round(event.nativeEvent.contentOffset.x / width)
    if (next >= 0 && next < images.length) onIndexChange(next)
  }

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{flex: 1, backgroundColor: 'rgba(15,23,42,0.94)'}}>
        <Pressable
          onPress={onClose}
          hitSlop={12}
          style={{
            position: 'absolute',
            top: 54,
            right: 18,
            zIndex: 2,
            width: 36,
            height: 36,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(255,255,255,0.12)',
          }}>
          <Ionicons name="close" size={22} color="#fff" />
        </Pressable>
        {open ? (
          <FlatList
            ref={listRef}
            data={images}
            keyExtractor={item => String(item.id)}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={index ?? 0}
            getItemLayout={(_, i) => ({
              length: width,
              offset: width * i,
              index: i,
            })}
            onMomentumScrollEnd={onMomentumEnd}
            onScrollToIndexFailed={({index: failed}) => {
              requestAnimationFrame(() => {
                listRef.current?.scrollToIndex({index: failed, animated: false})
              })
            }}
            renderItem={({item}) => (
              <Pressable
                onPress={onClose}
                style={{
                  width,
                  height: '100%',
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingVertical: 72,
                  paddingHorizontal: 12,
                }}>
                <Image
                  source={{uri: item.uri, headers}}
                  style={{width: '100%', height: '100%'}}
                  resizeMode="contain"
                />
              </Pressable>
            )}
          />
        ) : null}
        {open && images.length > 1 ? (
          <Text
            style={{
              position: 'absolute',
              bottom: 36,
              alignSelf: 'center',
              color: '#e2e8f0',
              fontSize: 13,
              fontWeight: '600',
            }}>
            {(index ?? 0) + 1} / {images.length}
          </Text>
        ) : null}
      </View>
    </Modal>
  )
}
