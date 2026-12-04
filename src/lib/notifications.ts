import {
  AuthorizationStatus,
  getAPNSToken,
  getMessaging,
  getToken,
  hasPermission,
  isDeviceRegisteredForRemoteMessages,
  registerDeviceForRemoteMessages,
  requestPermission,
} from '@react-native-firebase/messaging'
import * as Notifications from 'expo-notifications'
import {Platform} from 'react-native'

Notifications.setNotificationHandler({
  handleNotification: async notification => {
    const data = notification.request.content.data
    const isAnnouncement =
      data != null &&
      typeof data === 'object' &&
      'type' in data &&
      data.type === 'announcement'

    return {
      shouldShowBanner: !isAnnouncement,
      shouldShowList: !isAnnouncement,
      shouldPlaySound: !isAnnouncement,
      shouldSetBadge: true,
    }
  },
})

const CHANNELS = [
  {id: 'General', name: 'General'},
  {id: 'Admin', name: 'Admin'},
  {id: 'App Wide', name: 'General'},
  {id: 'match_confirmation', name: 'Match Confirmation'},
  {id: 'match_availability', name: 'Match Availability'},
  // Fresh id so heads-up importance applies. Android will not raise the
  // importance of a channel that Notifee or an older build already created.
  {id: 'bkk-alerts', name: 'Alerts'},
] as const

export async function setAppBadgeCount(count: number | null | undefined) {
  if (Platform.OS === 'web') {
    return false
  }
  try {
    const badgeCount = Math.max(0, Math.floor(Number(count) || 0))
    return await Notifications.setBadgeCountAsync(badgeCount)
  } catch (e) {
    console.error('Error setting app badge count:', e)
    return false
  }
}

async function createChannel(id: string, name: string) {
  if (Platform.OS !== 'android') {
    return
  }
  // Never delete an existing channel: deleting cancels every notification
  // showing on it, and Android restores the old settings when the same id is
  // recreated, so it would not raise importance anyway.
  if (await Notifications.getNotificationChannelAsync(id)) {
    return
  }
  await Notifications.setNotificationChannelAsync(id, {
    name,
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    enableLights: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    sound: 'default',
    showBadge: true,
  })
}

/** Create every channel the backend may target. Safe to call repeatedly. */
export async function ensureAllNotificationChannels() {
  if (Platform.OS !== 'android') {
    return
  }
  await Promise.all(CHANNELS.map(channel => createChannel(channel.id, channel.name)))
}

export async function ensureAppWideChannel() {
  await ensureAllNotificationChannels()
}

export async function ensureUserChannels(options?: {includeAdmin?: boolean}) {
  await ensureAllNotificationChannels()
  if (options?.includeAdmin) {
    await createChannel('Admin', 'Admin')
  }
}

function parseBadge(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value))
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.floor(parsed))
    }
  }
  return null
}

export function getBadgeFromRemoteMessage(remoteMessage: {
  data?: Record<string, unknown> | null
  notification?: {android?: {count?: number | string} | null} | null
}): number | null {
  const fromData =
    parseBadge(remoteMessage?.data?.badge) ??
    parseBadge(remoteMessage?.data?.unreadCount)
  if (fromData != null) {
    return fromData
  }
  return parseBadge(remoteMessage?.notification?.android?.count)
}

export function isAnnouncementRemoteMessage(remoteMessage: {
  data?: Record<string, unknown> | null
}): boolean {
  return remoteMessage?.data?.type === 'announcement'
}

/** Clear announcement pushes from the tray; leave every other notification. */
export async function dismissAnnouncementNotifications() {
  if (Platform.OS === 'web') {
    return
  }
  try {
    const presented = await Notifications.getPresentedNotificationsAsync()
    await Promise.all(
      presented
        .filter(n => n.request.content.data?.type === 'announcement')
        .map(n => Notifications.dismissNotificationAsync(n.request.identifier)),
    )
  } catch (e) {
    console.error('Error dismissing announcement notifications:', e)
  }
}

export function isSupportTicketRemoteMessage(remoteMessage: {
  data?: Record<string, unknown> | null
}): boolean {
  return remoteMessage?.data?.type === 'support_ticket'
}

export function isAdminSupportTicketRemoteMessage(remoteMessage: {
  data?: Record<string, unknown> | null
}): boolean {
  return remoteMessage?.data?.type === 'admin_support_ticket'
}

export function getSupportTicketIdFromRemoteMessage(remoteMessage: {
  data?: Record<string, unknown> | null
}): number | null {
  const raw = remoteMessage?.data?.ticketId
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    return null
  }
  const id = parseInt(String(raw), 10)
  return Number.isFinite(id) && id > 0 ? id : null
}

export async function applyBadgeFromRemoteMessage(remoteMessage: {
  data?: Record<string, unknown> | null
  notification?: {android?: {count?: number | string} | null} | null
}) {
  const badge = getBadgeFromRemoteMessage(remoteMessage)
  if (badge == null) {
    return false
  }
  return setAppBadgeCount(badge)
}

function foregroundInterruptionLevel(
  data: Record<string, unknown> | null | undefined,
): 'active' | 'timeSensitive' {
  const level = data?.interruptionLevel
  const channelId = data?.channelId
  if (
    level === 'time-sensitive' ||
    level === 'timeSensitive' ||
    channelId === 'match_confirmation'
  ) {
    return 'timeSensitive'
  }
  return 'active'
}

/**
 * FCM does not show a system banner while the app is in the foreground.
 * Present a local notification so the user still sees the message.
 */
export async function presentRemoteNotification(remoteMessage: {
  notification?: {
    title?: string | null
    body?: string | null
    android?: {channelId?: string | null} | null
  } | null
  data?: Record<string, unknown> | null
}) {
  if (Platform.OS === 'web') {
    return
  }

  const title =
    remoteMessage.notification?.title ||
    (typeof remoteMessage.data?.title === 'string'
      ? remoteMessage.data.title
      : 'Bangkok Darts League')
  const body =
    remoteMessage.notification?.body ||
    (typeof remoteMessage.data?.body === 'string'
      ? remoteMessage.data.body
      : typeof remoteMessage.data?.message === 'string'
        ? remoteMessage.data.message
        : '')

  if (!title && !body) {
    return
  }

  const channelId = Platform.OS === 'android' ? 'bkk-alerts' : 'General'

  if (Platform.OS === 'android') {
    await ensureAllNotificationChannels()
  }

  const badge = getBadgeFromRemoteMessage(remoteMessage)
  const data: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(remoteMessage.data ?? {})) {
    if (value == null) continue
    data[key] = typeof value === 'string' ? value : String(value)
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: title || 'Bangkok Darts League',
      body: body || undefined,
      data,
      sound: 'default',
      interruptionLevel: foregroundInterruptionLevel(remoteMessage.data),
      priority: Notifications.AndroidNotificationPriority.MAX,
      ...(badge != null ? {badge} : {}),
    },
    trigger: Platform.OS === 'android' ? {channelId} : null,
  })
}

/**
 * FCM token that can actually receive a push while the app is closed.
 * On iOS that requires an APNs device token first. Saving the FCM token
 * before Apple registration succeeds is why Android delivers and iPhone does not.
 */
export async function getPushToken({
  prompt = true,
}: {prompt?: boolean} = {}): Promise<string | null> {
  const messaging = getMessaging()
  if (Platform.OS === 'ios') {
    const authStatus = prompt
      ? await requestPermission(messaging)
      : await hasPermission(messaging)
    const allowed =
      authStatus === AuthorizationStatus.AUTHORIZED ||
      authStatus === AuthorizationStatus.PROVISIONAL
    if (!allowed) return null
    if (!isDeviceRegisteredForRemoteMessages(messaging)) {
      await registerDeviceForRemoteMessages(messaging)
    }
    let apnsToken = await getAPNSToken(messaging)
    for (let attempt = 0; attempt < 10 && !apnsToken; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 300))
      apnsToken = await getAPNSToken(messaging)
    }
    if (!apnsToken) return null
  }
  const token = await getToken(messaging)
  return token || null
}
