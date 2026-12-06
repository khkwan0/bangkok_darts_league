import React from 'react'
import {View} from 'react-native'

type Props = {
  level: number
  activeColor: string
  idleColor: string
  label?: string
  LabelComponent?: React.ComponentType<{
    style?: object
    children?: React.ReactNode
  }>
}

const THRESHOLDS = [0.15, 0.35, 0.55, 0.75, 0.95]

/** Compact live mic level bars for dictation / recording. */
export default function SpeechLevelMeter({
  level,
  activeColor,
  idleColor,
  label,
  LabelComponent,
}: Props) {
  const Text = LabelComponent
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 8,
        paddingHorizontal: 4,
      }}>
      <View
        style={{
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: activeColor,
        }}
      />
      {label && Text ? (
        <Text style={{color: idleColor, fontSize: 12, flexShrink: 1}}>
          {label}
        </Text>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: 3,
          height: 18,
          marginLeft: 'auto',
        }}>
        {THRESHOLDS.map((threshold, index) => (
          <View
            key={threshold}
            style={{
              width: 3,
              height: 6 + index * 3,
              borderRadius: 1.5,
              backgroundColor: level >= threshold ? activeColor : idleColor,
            }}
          />
        ))}
      </View>
    </View>
  )
}
