import {LeagueProvider} from '@/context/LeagueContext'
import {LiveCardScoresProvider} from '@/context/LiveCardScoresContext'
import {LayoutModeProvider} from '@/context/LayoutModeContext'
import {MatchProvider} from '@/context/MatchContext'
import MaintenanceScreen from '@/components/MaintenanceScreen'
import OTAUpdatePrompt from '@/components/OTAUpdatePrompt'
import StoreUpdatePrompt from '@/components/StoreUpdatePrompt'
import WelcomeGate from '@/components/WelcomeGate'
import {RootTabsAnchor} from '@/components/navigation/RootTabsAnchor'
import {SystemNavigationBar} from '@/components/SystemNavigationBar'
import {useAdaptiveOrientationLock} from '@/hooks/useAdaptiveOrientationLock'
import '@/i18n'
import {
  ensureAppWideChannel,
  getSupportTicketIdFromRemoteMessage,
  isAdminSupportTicketRemoteMessage,
  isSupportTicketRemoteMessage,
} from '@/lib/notifications'
import {peekOtaRestorePending} from '@/lib/otaNavigationRestore'
import {BottomSheetModalProvider} from '@expo/ui/community/bottom-sheet'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  AuthorizationStatus,
  getInitialNotification,
  getMessaging,
  onNotificationOpenedApp,
  requestPermission,
} from '@react-native-firebase/messaging'
import {DarkTheme, DefaultTheme, ThemeProvider} from "expo-router/react-navigation"
import * as Sentry from '@sentry/react-native'
import {useFonts} from 'expo-font'
import * as Notifications from 'expo-notifications'
import {enableLegacyHeaderAppearance, Stack, useRouter} from 'expo-router'
import {useEffect, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  Appearance,
  Linking,
  PermissionsAndroid,
  Platform,
  useColorScheme,
} from 'react-native'
import {GestureHandlerRootView} from 'react-native-gesture-handler'
import {SafeAreaProvider} from 'react-native-safe-area-context'
import '../../global.css'

// SDK 58 defaults to transparent Liquid Glass headers on iOS 26+.
// Keep opaque branding for now; re-test on Duo Device Hub — remove only if this
// blocks the system vertical side-rail nav bars on iPhone Duo.
enableLegacyHeaderAppearance()

// Deep links and reloads onto Settings/teams/etc. keep `(tabs)` underneath,
// so the back button still has a target. RootTabsAnchor covers the cases
// this anchor does not (a restore that replaced the root route).
export const unstable_settings = {
  anchor: '(tabs)',
}

const sentryDsn = process.env.EXPO_PUBLIC_SENTRY_DSN

const sentryIntegrations: Parameters<typeof Sentry.init>[0]['integrations'] =
  [Sentry.feedbackIntegration()]
if (!__DEV__ && sentryDsn) {
  sentryIntegrations.unshift(Sentry.mobileReplayIntegration())
}

if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    sendDefaultPii: true,
    enableLogs: true,
    // replaysSessionSampleRate: __DEV__ ? 0 : 0.1,
    // replaysOnErrorSampleRate: __DEV__ ? 0 : 1.0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    integrations: sentryIntegrations,
  })
}

function StartupGates() {
  const [updateChecksAllowed, setUpdateChecksAllowed] = useState(false)
  return (
    <>
      <WelcomeGate onReady={() => setUpdateChecksAllowed(true)} />
      <OTAUpdatePrompt enabled={updateChecksAllowed} />
      <StoreUpdatePrompt enabled={updateChecksAllowed} />
    </>
  )
}

function RootLayout() {
  const router = useRouter()
  const {t} = useTranslation()
  const colorScheme = useColorScheme()
  const [loaded] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    SairaExtraCondensed: require('../assets/fonts/SairaExtraCondensed-Bold.ttf'),
  })
  useAdaptiveOrientationLock()

  async function RequestUserPermission() {
    if (Platform.OS === 'ios') {
      const messaging = getMessaging()
      const authStatus = await requestPermission(messaging)
      const enabled =
        authStatus === AuthorizationStatus.AUTHORIZED ||
        authStatus === AuthorizationStatus.PROVISIONAL
      if (enabled) {
        console.log('Authorization status: ', authStatus)
      }
      await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      })
    } else if (Platform.OS === 'android') {
      await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      )
      await Notifications.requestPermissionsAsync()
    }
  }

  useEffect(() => {
    RequestUserPermission()
  }, [])

  useEffect(() => {
    if (Platform.OS !== 'web') {
      ;(async () => {
        const savedColorScheme = await AsyncStorage.getItem('theme')
        if (savedColorScheme === 'light' || savedColorScheme === 'dark') {
          Appearance.setColorScheme(savedColorScheme)
        }
      })()
    }
  }, [])

  async function CreateChannel() {
    await ensureAppWideChannel()
  }

  useEffect(() => {
    CreateChannel()
  }, [])

  // Handle notification taps
  useEffect(() => {
    if (Platform.OS !== 'web') {
      const messagingInstance = getMessaging()

      // Note: onMessage handler is handled in (tabs)/_layout.tsx to have access to context

      // Handle notification taps when app is in background/foreground
      const unsubscribe = onNotificationOpenedApp(
        messagingInstance,
        remoteMessage => {
          if (isAdminSupportTicketRemoteMessage(remoteMessage)) {
            const ticketId =
              getSupportTicketIdFromRemoteMessage(remoteMessage)
            if (ticketId) {
              setTimeout(() => {
                handleAdminSupportTicketNavigation(ticketId)
              }, 500)
              return
            }
          }

          if (isSupportTicketRemoteMessage(remoteMessage)) {
            const supportTicketId =
              getSupportTicketIdFromRemoteMessage(remoteMessage)
            if (supportTicketId) {
              setTimeout(() => {
                handleSupportTicketNavigation(supportTicketId)
              }, 500)
              return
            }
          }

          const senderId = remoteMessage?.data?.senderId || null
          if (senderId) {
            setTimeout(() => {
              handleNotificationNavigation(remoteMessage)
            }, 500)
          } else {
            const url = remoteMessage.data?.link
            if (url) {
              Linking.openURL(url as string)
            } else {
              setTimeout(() => {
                handleNotificationNavigation(remoteMessage)
              }, 500)
            }
          }
        },
      )

      // Check if app was opened from a notification (quit state).
      // Skip after OTA reload — that path restores the pre-reload route.
      getInitialNotification(messagingInstance)
        .then(async remoteMessage => {
          if (!remoteMessage) return
          if (await peekOtaRestorePending()) return

          if (isAdminSupportTicketRemoteMessage(remoteMessage)) {
            const ticketId =
              getSupportTicketIdFromRemoteMessage(remoteMessage)
            if (ticketId) {
              setTimeout(() => {
                handleAdminSupportTicketNavigation(ticketId)
              }, 1000)
              return
            }
          }

          if (isSupportTicketRemoteMessage(remoteMessage)) {
            const supportTicketId =
              getSupportTicketIdFromRemoteMessage(remoteMessage)
            if (supportTicketId) {
              setTimeout(() => {
                handleSupportTicketNavigation(supportTicketId)
              }, 1000)
              return
            }
          }

          const senderId = remoteMessage?.data?.senderId || null
          if (senderId) {
            setTimeout(() => {
              handleNotificationNavigation(remoteMessage)
            }, 1000)
          } else {
            const url = remoteMessage.data?.link
            if (url) {
              Linking.openURL(url as string)
            } else {
              setTimeout(() => {
                handleNotificationNavigation(remoteMessage)
              }, 1000)
            }
          }
        })
        .catch(error => {
          console.error('Error getting initial notification:', error)
        })

      return unsubscribe
    }
  }, [])

  function handleSupportTicketNavigation(ticketId: number) {
    AsyncStorage.getItem('jwt')
      .then(jwt => {
        if (!jwt) {
          return
        }
        try {
          router.push(`/Settings/Support/${ticketId}` as any)
        } catch (error) {
          console.error('Error handling support ticket notification:', error)
        }
      })
      .catch(error => {
        console.error('Error checking jwt:', error)
      })
  }

  function handleAdminSupportTicketNavigation(ticketId: number) {
    AsyncStorage.getItem('jwt')
      .then(jwt => {
        if (!jwt) {
          return
        }
        try {
          router.push(`/Settings/Admin/Support/${ticketId}` as any)
        } catch (error) {
          console.error(
            'Error handling admin support ticket notification:',
            error,
          )
        }
      })
      .catch(error => {
        console.error('Error checking jwt:', error)
      })
  }

  function handleNotificationNavigation(remoteMessage: any) {
    // Check if user is logged in by checking AsyncStorage for jwt
    AsyncStorage.getItem('jwt')
      .then(jwt => {
        if (!jwt) {
          return
        }

        try {
          if (isAdminSupportTicketRemoteMessage(remoteMessage)) {
            const ticketId =
              getSupportTicketIdFromRemoteMessage(remoteMessage)
            if (ticketId) {
              router.push(`/Settings/Admin/Support/${ticketId}` as any)
              return
            }
          }

          if (isSupportTicketRemoteMessage(remoteMessage)) {
            const supportTicketId =
              getSupportTicketIdFromRemoteMessage(remoteMessage)
            if (supportTicketId) {
              router.push(`/Settings/Support/${supportTicketId}` as any)
              return
            }
          }

          const claimType = String(remoteMessage?.data?.type || '')
          if (claimType === 'availability') {
            router.push('/(tabs)/(index)' as any)
            return
          }
          if (
            claimType === 'player_claim' ||
            claimType === 'player_claim_resolved'
          ) {
            router.push(
              (claimType === 'player_claim'
                ? '/Settings/Admin/PlayerClaims'
                : '/Settings/Preferences/ClaimProfile') as any,
            )
            return
          }

          // Extract sender name from notification
          const fromPlayerId = parseInt(
            remoteMessage?.data?.senderId || '0',
            10,
          )
          const senderName =
            remoteMessage?.data?.senderName ||
            remoteMessage?.notification?.title ||
            ''

          const conversationId = parseInt(
            String(remoteMessage?.data?.conversationId || '0'),
            10,
          )
          if (conversationId) {
            router.push('/messages' as any)
            setTimeout(() => {
              router.push(`/messages/c/${conversationId}` as any)
            }, 200)
            return
          }
          if (fromPlayerId) {
            // First navigate to messages tab to ensure it's in the stack
            // This ensures the messages list screen is in the navigation stack
            router.push('/messages' as any)

            // Then navigate to the specific thread after a short delay
            // This ensures the messages tab is mounted and the stack is properly set up
            setTimeout(() => {
              router.push({
                pathname: `/messages/${fromPlayerId}` as any,
                params: {from: senderName || fromPlayerId.toString()},
              })
            }, 200)
          } else {
            console.warn(
              'No threadId found in notification data. Available data:',
              remoteMessage?.data,
            )
            console.warn('Full notification object:', remoteMessage)
          }
        } catch (error) {
          console.error('Error handling notification navigation:', error)
        }
      })
      .catch(error => {
        console.error('Error checking jwt:', error)
      })
  }

  return (
    <GestureHandlerRootView style={{flex: 1}}>
      <SafeAreaProvider>
        <BottomSheetModalProvider>
          <ThemeProvider
            value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <LeagueProvider>
              <LiveCardScoresProvider>
              <SystemNavigationBar />
              <LayoutModeProvider>
                <MatchProvider>
                  <StartupGates />
                  <RootTabsAnchor />
                  <Stack>
                    <Stack.Screen
                      name="(tabs)"
                      options={{
                        headerTitle: t('bangkok_darts_league'),
                        headerShown: false,
                      }}
                    />
                    {/*
                      Stack nested in Stack: iOS only paints the outer header,
                      Android paints both. Show root chrome on iOS; nested owns
                      Android (see Settings/_layout and teams/_layout).
                    */}
                    <Stack.Screen
                      name="Settings"
                      options={{
                        headerShown: Platform.OS === 'ios',
                        title: t('settings'),
                        headerBackTitle: t('back'),
                      }}
                    />
                    <Stack.Screen
                      name="teams"
                      options={{
                        headerShown: Platform.OS === 'ios',
                        title: t('teams'),
                        headerBackTitle: t('back'),
                      }}
                    />
                    <Stack.Screen
                      name="history"
                      options={{title: t('history')}}
                    />
                    <Stack.Screen
                      name="player/[id]"
                      options={{
                        title: t('player_profile'),
                        headerBackTitle: t('back'),
                      }}
                    />
                  </Stack>
                </MatchProvider>
              </LayoutModeProvider>
              </LiveCardScoresProvider>
              <MaintenanceScreen />
            </LeagueProvider>
          </ThemeProvider>
        </BottomSheetModalProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

export default sentryDsn ? Sentry.wrap(RootLayout) : RootLayout
