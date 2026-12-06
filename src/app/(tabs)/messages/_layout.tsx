import {Stack} from 'expo-router'
import {CompetitionSwitcher} from '@/components/navigation/CompetitionSwitcher'
import {SettingsButton} from '@/components/navigation/SettingsButton'
import {
  MessageSocketDot,
  MessageSocketProvider,
} from '@/components/Messages/MessageSocketStatus'
import {useStackContentSafeStyle} from '@/hooks/useStackContentSafeStyle'
import {useTranslation} from 'react-i18next'
import {View} from 'react-native'

function MessagesHeaderRight() {
  return (
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
      <MessageSocketDot />
      <SettingsButton />
    </View>
  )
}

export default function MessagesLayout() {
  const {t} = useTranslation()
  const contentStyle = useStackContentSafeStyle()
  return (
    <MessageSocketProvider>
      <Stack
        screenOptions={{
          headerRight: () => <MessagesHeaderRight />,
          contentStyle,
        }}>
        <Stack.Screen
          name="index"
          options={{
            headerShown: true,
            headerTitle: () => <CompetitionSwitcher />,
            // Custom headerTitle leaves iOS with the route name ("index") otherwise.
            title: t('messages'),
            headerBackTitle: t('messages'),
          }}
        />
        <Stack.Screen
          name="[playerId]/index"
          options={{headerShown: true, title: t('messages')}}
        />
        <Stack.Screen
          name="c/[conversationId]"
          options={{headerShown: true, title: t('messages')}}
        />
        <Stack.Screen
          name="new-group"
          options={{headerShown: true, title: 'Create a group'}}
        />
        <Stack.Screen
          name="blocked"
          options={{headerShown: true, title: 'Blocked'}}
        />
        <Stack.Screen
          name="threadId/index"
          options={{headerShown: true, title: t('messages')}}
        />
      </Stack>
    </MessageSocketProvider>
  )
}
