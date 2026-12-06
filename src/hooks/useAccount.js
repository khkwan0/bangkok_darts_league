import {isLeagueAdmin} from '@/lib/isLeagueAdmin'
import config from '@/config'
import {leagueRequestHeaders} from '@/lib/leagueRequest'
import {useLeagueContext} from '@/context/LeagueContext'
import {useNetwork} from '@/hooks/useNetwork'
import {ensureUserChannels} from '@/lib/notifications'
import {registerPushToken} from '@/lib/pushTokenRegistration'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {File} from 'expo-file-system'
import {manipulateAsync, SaveFormat} from 'expo-image-manipulator'
import {useEffect, useRef} from 'react'
import {Platform} from 'react-native'

export const useAccount = () => {
  const {dispatch, state} = useLeagueContext()
  const {Get, Post} = useNetwork()
  // Prefer ref reads in async/gesture callbacks — closures over `state` can
  // break when invoked via Reanimated scheduleOnRN / runOnJS.
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  const LoadUser = async () => {
    try {
      const user = await AsyncStorage.getItem('user')
      return user
    } catch (e) {
      console.log(e)
    }
  }

  // uses jwt — always refresh so isAdmin matches the current host league
  const FetchUser = async () => {
    try {
      const jwt = await AsyncStorage.getItem('jwt')
      if (!jwt) {
        return null
      }

      // Hydrate quickly from cache so cold start does not flash "logged out"
      // while /user is in flight.
      try {
        const cached = await AsyncStorage.getItem('user')
        if (cached) {
          const parsed = JSON.parse(cached)
          if (parsed?.id) {
            dispatch({type: 'SET_USER', payload: parsed})
          }
        }
      } catch {
        // ignore bad cache
      }

      const userData = await Get('/user')
      if (userData?.id) {
        dispatch({type: 'SET_USER', payload: userData})
        try {
          await AsyncStorage.setItem('user', JSON.stringify(userData))
        } catch (e) {
          console.log(e)
        }
      } else if (
        userData?.httpStatus === 401 ||
        userData?.httpStatus === 404
      ) {
        // Server rejected the session — clear local auth.
        await AsyncStorage.removeItem('jwt')
        await AsyncStorage.removeItem('user')
        dispatch({type: 'DEL_USER'})
        return null
      } else {
        // Network / transient failure — keep cached session if present.
        console.log(
          'FetchUser: /user failed, keeping cached session',
          userData?.error,
        )
      }

      try {
        await registerPushToken(Post, userData?.id)
        await ensureUserChannels({
          includeAdmin: isLeagueAdmin(userData?.id ? userData : null),
        })
      } catch (tokenError) {
        console.error('Error registering FCM token:', tokenError)
      }

      return userData?.id ? userData : null
    } catch (e) {
      console.log(e)
      console.log('no user')
    }
  }

  /** options: {playerId, force, prompt} — see registerPushToken. Defaults keep launch behaviour. */
  const RefreshPushToken = async ({playerId, ...options} = {}) => {
    try {
      return await registerPushToken(
        Post,
        playerId ?? stateRef.current.user?.id,
        options,
      )
    } catch (e) {
      console.error('Error refreshing FCM token:', e)
    }
  }

  const UpdateUser = async (userId, user) => {
    try {
    } catch (e) {
      console.log(e)
    }
  }

  async function UserLogin(email, password) {
    try {
      if (email && password) {
        const res = await Post('/login', {email, password}, false)
        if (typeof res.status !== 'undefined' && res.status === 'ok') {
          if (typeof res.data !== 'undefined' && res.data) {
            await AsyncStorage.setItem('jwt', res.data.token)
            if (res.data.user) {
              try {
                await AsyncStorage.setItem('user', JSON.stringify(res.data.user))
              } catch (e) {
                console.log(e)
              }
            }
            await registerPushToken(Post, res.data.user?.id)
            dispatch({type: 'SET_USER', payload: res.data.user})
            return {status: 'ok'}
          }
        } else {
          return res
        }
      }
    } catch (e) {
      console.log(e)
    }
  }

  async function AdminLogin(playerId) {
    try {
      if (playerId) {
        const res = await Post('/admin/login', {playerId}, false)
        if (typeof res.status !== 'undefined' && res.status === 'ok') {
          if (typeof res.data !== 'undefined' && res.data) {
            await AsyncStorage.setItem('jwt', res.data.token)
            if (res.data.user) {
              try {
                await AsyncStorage.setItem('user', JSON.stringify(res.data.user))
              } catch (e) {
                console.log(e)
              }
            }
            dispatch({type: 'SET_USER', payload: res.data.user})
            return {status: 'ok'}
          }
        } else {
          return res
        }
      }
    } catch (e) {
      console.log(e)
    }
  }

  async function Logout(network = true) {
    await AsyncStorage.removeItem('user')
    dispatch({type: 'DEL_USER'})
    if (network) {
      await Get('/logout')
    }
    await AsyncStorage.removeItem('jwt')
  }

  async function SocialLogin(platform, data) {
    try {
      const res = await Post('/login/social/' + platform, {data})
      if (typeof res.status !== 'undefined' && res.status === 'ok') {
        if (typeof res.data !== 'undefined' && res.data) {
          await AsyncStorage.setItem('jwt', res.data.token)
          if (res.data.user) {
            try {
              await AsyncStorage.setItem('user', JSON.stringify(res.data.user))
            } catch (e) {
              console.log(e)
            }
          }
          dispatch({type: 'SET_USER', payload: res.data.user})
          return {status: 'ok'}
        }
      }
      return res
    } catch (e) {
      console.log(e)
      return null
    }
  }

  async function Register(
    email,
    password1,
    password2,
    nickname,
    firstName,
    lastName,
  ) {
    try {
      const res = await Post('/login/register', {
        email,
        password1,
        password2,
        nickname,
        firstName,
        lastName,
      })
      if (res.status === 'ok') {
        await AsyncStorage.setItem('jwt', res.data.token)
      }
      return res
    } catch (e) {
      console.log(e)
    }
  }

  async function Recover(email) {
    try {
      const res = await Post('/login/recover', {email: email})
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function Verify(code, pw1, pw2) {
    try {
      const res = await Post('/login/recover/verify', {
        code: code,
        password: pw1,
        passwordConfirm: pw2,
      })
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function DeleteAccount() {
    try {
      const res = await Get('/account/delete')
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function SetFirstName(text) {
    try {
      const res = await Post('/account/first_name', {name: text})
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function SetLastName(text) {
    try {
      const res = await Post('/account/last_name', {name: text})
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function SetNickName(text) {
    try {
      const res = await Post('/account/nick_name', {name: text})
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function SaveAvatar(path, _mimeType = 'image/jpeg') {
    try {
      const token = await AsyncStorage.getItem('jwt')
      if (!token) {
        return {status: 'error', error: 'unauthorized'}
      }
      if (!path) {
        return {status: 'error', error: 'no_file_provided'}
      }

      // Match Get/Post: prefer persisted api_url (stage) over compiled config.apiUrl
      let apiDomain = (config.apiUrl || '').replace(/\/$/, '')
      try {
        const saved = await AsyncStorage.getItem('api_url')
        if (saved && saved.trim()) {
          apiDomain = saved.replace(/\/$/, '')
        }
      } catch {
        // ignore
      }

      // Normalize to JPEG (HEIC etc.) and use expo-file-system File — Expo winter
      // fetch rejects RN `{uri,name,type}` FormData parts with FormDataPart error.
      const jpeg = await manipulateAsync(path, [], {
        compress: 0.9,
        format: SaveFormat.JPEG,
      })
      const data = new FormData()
      data.append('photo', new File(jpeg.uri))

      const res = await fetch(apiDomain + '/avatar', {
        method: 'POST',
        body: data,
        headers: {
          ...leagueRequestHeaders(),
          Authorization: 'Bearer ' + token,
        },
      })
      const json = await res.json().catch(() => ({
        status: 'error',
        error: 'invalid_response',
      }))
      if (!res.ok && !json?.status) {
        return {
          status: 'error',
          error: json?.error || 'request_failed',
          httpStatus: res.status,
        }
      }
      return json
    } catch (e) {
      console.log(e)
      return {
        status: 'error',
        error: e?.message || 'server_error',
      }
    }
  }

  async function GetAvatarHistory() {
    try {
      const res = await Get('/avatar')
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function RestoreAvatar(filename) {
    try {
      const res = await Post('/avatar/restore', {filename})
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  const CheckVersion = async () => {
    try {
      const url =
        Platform.OS === 'ios'
          ? `https://itunes.apple.com/lookup?lang=en&bundleId=com.bangkok-darts-league&country=us&_=${new Date().valueOf()}`
          : 'https://play.google.com/store/apps/details?id=com.bangkok_darts_league&hl=us'
      const res = await fetch(url)
      if (typeof res.ok !== 'undefined' && res.ok) {
        if (Platform.OS === 'ios') {
          const json = await res.json()
          if (
            typeof json.results !== 'undefined' &&
            Array.isArray(json.results)
          ) {
            return json.results[0].version > config.version
          } else {
            return false
          }
        } else {
          const text = await res.text()
          const version = text.match(/\[\[\[['"]((\d+\.)+\d+)['"]\]\],/)[1]
          console.log(version, config.version)
          if (version) {
            return version > config.version
          } else {
            return false
          }
        }
      } else {
        return false
      }
    } catch (e) {
      console.log(e)
      return false
    }
  }

  async function GetMessageConversation(userId) {
    try {
      const res = await Get('/message/conversation/' + userId)
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function GetMessageThreads() {
    try {
      const res = await Get('/message/threads')
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function GetMessages(userId) {
    try {
      const res = await Get('/messages/' + userId)
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function GetMessageHistory(threadId) {
    try {
      const res = await Get('/message/history/' + threadId)
      return res
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function MarkMessageAsRead(messageId) {
    try {
      const res = await Post('/message/read', {messageId})
      return res
    } catch (e) {
      console.log(e)
    }
  }

  async function DeleteMessage(messageId) {
    try {
      const res = await Post('/message/delete', {messageId})
      return res
    } catch (e) {
      console.log(e)
    }
  }

  async function DeleteThread(otherPlayerId) {
    try {
      const res = await Post('/message/thread/delete', {otherPlayerId})
      return res
    } catch (e) {
      console.log(e)
    }
  }

  async function GetUnreadMessageCount() {
    try {
      const res = await Get('/message/unread/count')
      if (typeof res.status !== 'undefined' && res.status === 'ok') {
        if (typeof res.data === 'number') {
          return res.data
        }
        if (typeof res.data !== 'undefined' && res.data !== null) {
          const count = Number(res.data)
          if (Number.isFinite(count)) {
            return count
          }
        }
      }
    } catch (e) {
      console.log(e)
    }
  }

  async function SavePreferences(preferences) {
    try {
      const res = await Post('/user/preferences', {preferences})
      return res
    } catch (e) {
      console.error(e)
    }
  }

  async function MarkAllMessagesAsRead() {
    try {
      const res = await Post('/message/read/all', {})
      return res
    } catch (e) {
      console.error(e)
    }
  }

  async function ReactToMessage(messageId, emoji) {
    try {
      const res = await Post('/message/reactions', {messageId, emoji})
      return res
    } catch (e) {
      console.error(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function GetConversations(archived = false) {
    try {
      return await Get(`/message/conversations?archived=${archived ? '1' : '0'}`)
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function OpenConversation(conversationId, before, after) {
    try {
      const params = new URLSearchParams()
      if (before) params.set('before', String(before))
      if (after) params.set('after', String(after))
      const query = params.toString() ? `?${params}` : ''
      return await Get(`/message/conversations/${conversationId}${query}`)
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function PostConversation(conversationId, body) {
    try {
      return await Post(`/message/conversations/${conversationId}`, body)
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function UploadChatFile(uri, name, mime, onProgress) {
    try {
      const token = await AsyncStorage.getItem('jwt')
      if (!token || !uri) return {status: 'error'}
      let apiDomain = (config.apiUrl || '').replace(/\/$/, '')
      try {
        const saved = await AsyncStorage.getItem('api_url')
        if (saved && saved.trim()) apiDomain = saved.replace(/\/$/, '')
      } catch {
        // ignore
      }
      const looksImage =
        String(mime || '').startsWith('image/') ||
        /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(String(name || uri))
      let uploadUri = uri
      // Chat attachments require a jpeg/png/gif/webp name+type; normalize photos
      // (including HEIC) the same way avatar upload does.
      if (looksImage) {
        const jpeg = await manipulateAsync(uri, [], {
          compress: 0.9,
          format: SaveFormat.JPEG,
        })
        uploadUri = jpeg.uri
      }
      const data = new FormData()
      data.append('file', new File(uploadUri))
      const headers = {
        ...leagueRequestHeaders(),
        Authorization: 'Bearer ' + token,
      }
      if (typeof onProgress !== 'function') {
        const res = await fetch(apiDomain + '/message/attachments', {
          method: 'POST',
          body: data,
          headers,
        })
        const json = await res.json().catch(() => ({status: 'error'}))
        if (!res.ok && !json?.status) {
          return {status: 'error', error: json?.error || 'request_failed'}
        }
        return json
      }
      onProgress(0)
      return await new Promise(resolve => {
        const xhr = new XMLHttpRequest()
        xhr.open('POST', apiDomain + '/message/attachments')
        Object.entries(headers).forEach(([key, value]) => {
          if (value != null && value !== '') xhr.setRequestHeader(key, String(value))
        })
        xhr.upload.onprogress = event => {
          if (!event.lengthComputable) return
          onProgress(Math.max(0, Math.min(1, event.loaded / event.total)))
        }
        xhr.onload = () => {
          try {
            const json = JSON.parse(xhr.responseText || '{}')
            if (xhr.status >= 200 && xhr.status < 300) {
              onProgress(1)
              resolve(json)
              return
            }
            resolve({
              status: 'error',
              error: json?.error || 'request_failed',
            })
          } catch {
            resolve({status: 'error'})
          }
        }
        xhr.onerror = () => resolve({status: 'error'})
        xhr.send(data)
      })
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function TranscribeChatAudio(uri, name = 'voice.m4a', mime = 'audio/mp4') {
    try {
      const token = await AsyncStorage.getItem('jwt')
      if (!token || !uri) return {status: 'error', error: 'missing_audio'}
      let apiDomain = (config.apiUrl || '').replace(/\/$/, '')
      try {
        const saved = await AsyncStorage.getItem('api_url')
        if (saved && saved.trim()) apiDomain = saved.replace(/\/$/, '')
      } catch {
        // ignore
      }
      const data = new FormData()
      // Same upload path as voice-note attachments (proven working).
      data.append('file', new File(uri), name || 'voice.m4a')
      const headers = {
        ...leagueRequestHeaders(),
        Authorization: 'Bearer ' + token,
      }
      const res = await fetch(apiDomain + '/message/transcribe', {
        method: 'POST',
        body: data,
        headers,
      })
      const json = await res.json().catch(() => ({status: 'error'}))
      if (!res.ok) {
        return {
          status: 'error',
          error: json?.error || 'request_failed',
          detail: json?.detail,
        }
      }
      return json
    } catch (e) {
      console.log(e)
      return {status: 'error', error: 'request_failed'}
    }
  }

  async function EnsureDirectConversation(playerId) {
    try {
      return await Post('/message/conversations', {kind: 'direct', playerId})
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function CreateGroupConversation(title, memberIds) {
    try {
      return await Post('/message/conversations', {kind: 'group', title, memberIds})
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function SearchChatPlayers(query) {
    try {
      return await Get(`/message/players?q=${encodeURIComponent(query)}`)
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function GetBlockedPlayers() {
    try {
      return await Get('/message/blocks')
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function BlockPlayer(playerId) {
    try {
      return await Post('/message/blocks', {action: 'block', playerId})
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function UnblockPlayer(playerId) {
    try {
      return await Post('/message/blocks', {action: 'unblock', playerId})
    } catch (e) {
      console.log(e)
      return {status: 'error'}
    }
  }

  async function SendMessage(
    senderId,
    recipientId,
    title,
    message,
    root_id = null,
  ) {
    try {
      const res = await Post('/message/send', {
        senderId,
        recipientId,
        title,
        message,
        root_id,
      })
      return res
    } catch (e) {
      console.error(e)
      return {status: 'error', message: e.message}
    }
  }

  async function SaveLanguage(lang) {
    try {
      const res = await Post('/user/language', {language: lang})
      dispatch({type: 'SET_LANGUAGE', payload: lang})
      return res
    } catch (e) {
      console.error(e)
    }
  }

  async function SetPushNotifications(enabled) {
    try {
      dispatch({
        type: 'SET_PREFERENCES',
        payload: {enabledPushNotifications: enabled},
      })
    } catch (e) {
      console.error(e)
    }
  }

  async function SetSoundNotifications(enabled) {
    try {
      dispatch({
        type: 'SET_PREFERENCES',
        payload: {soundNotifications: enabled},
      })
    } catch (e) {
      console.error(e)
    }
  }

  async function SetHabitNotifications(enabled) {
    try {
      const next = Boolean(enabled)
      const preferences = {
        ...(stateRef.current.user?.preferences || {}),
        enabledHabitNotifications: next,
      }
      dispatch({
        type: 'SET_PREFERENCES',
        payload: {enabledHabitNotifications: next},
      })
      await SavePreferences(preferences)
    } catch (e) {
      console.error(e)
    }
  }

  async function SetFavoriteVenues(favoriteVenues) {
    try {
      const next = Array.isArray(favoriteVenues)
        ? favoriteVenues.map(Number).filter(id => id > 0)
        : []
      const preferences = {
        ...(stateRef.current.user?.preferences || {}),
        favorite_venues: next,
      }
      dispatch({
        type: 'SET_PREFERENCES',
        payload: {favorite_venues: next},
      })
      await SavePreferences(preferences)
      return {status: 'ok'}
    } catch (e) {
      console.error(e)
      return {status: 'error'}
    }
  }

  /**
   * Persists fab_quick_actions on the player_preferences JSON blob via
   * POST /user/preferences (full replace). Same last-write-wins race as
   * SetFavoriteVenues if two saves overlap with different keys — acceptable
   * for single-device use; not fixed.
   */
  async function SetFabQuickActions(fabQuickActions) {
    try {
      const next =
        fabQuickActions == null
          ? null
          : Array.isArray(fabQuickActions)
            ? fabQuickActions
            : null
      const preferences = {
        ...(stateRef.current.user?.preferences || {}),
        fab_quick_actions: next,
      }
      dispatch({
        type: 'SET_PREFERENCES',
        payload: {fab_quick_actions: next},
      })
      await SavePreferences(preferences)
      return {status: 'ok'}
    } catch (e) {
      console.error(e)
      return {status: 'error'}
    }
  }

  async function SetOtaAutoReload(enabled) {
    try {
      const next = Boolean(enabled)
      const preferences = {
        ...(stateRef.current.user?.preferences || {}),
        ota_auto_reload: next,
      }
      dispatch({
        type: 'SET_PREFERENCES',
        payload: {ota_auto_reload: next},
      })
      await SavePreferences(preferences)
      return {status: 'ok'}
    } catch (e) {
      console.error(e)
      return {status: 'error'}
    }
  }

  async function SetTimezone(timezone) {
    try {
      if (typeof timezone !== 'string' || !timezone.trim()) {
        return {status: 'error'}
      }
      const next = timezone.trim()
      const preferences = {
        ...(stateRef.current.user?.preferences || {}),
        timezone: next,
      }
      dispatch({
        type: 'SET_PREFERENCES',
        payload: {timezone: next},
      })
      await SavePreferences(preferences)
      return {status: 'ok'}
    } catch (e) {
      console.error(e)
      return {status: 'error'}
    }
  }

  async function ToggleFavoriteVenue(venueId) {
    try {
      const id = Number(venueId)
      if (!(id > 0)) return {status: 'error'}
      const current = Array.isArray(
        stateRef.current.user?.preferences?.favorite_venues,
      )
        ? stateRef.current.user.preferences.favorite_venues
            .map(Number)
            .filter(n => n > 0)
        : []
      const next = current.includes(id)
        ? current.filter(n => n !== id)
        : [...current, id]
      return await SetFavoriteVenues(next)
    } catch (e) {
      console.error(e)
      return {status: 'error'}
    }
  }

  async function GetUserEmailLogin() {
    try {
      const res = await Get('/user/email/login')
      return res
    } catch (e) {
      console.error(e)
      return null
    }
  }

  async function UpdateEmail(email) {
    try {
      const res = await Post('/user/email/update', {email})
      return res
    } catch (e) {
      console.error(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function UpdatePassword(currentPassword, newPassword) {
    try {
      const res = await Post('/user/password/update', {
        currentPassword,
        newPassword,
      })
      return res
    } catch (e) {
      console.error(e)
      return {status: 'error', error: 'server_error'}
    }
  }

  async function SetUpEmail(email, password, confirmPassword) {
    try {
      const res = await Post('/user/email/setup', {
        email,
        password,
        confirmPassword,
      })
      return res
    } catch (e) {
      console.error(e)
    }
  }

  async function SetNationality(nationality) {
    try {
      const res = await Post('/user/nationality', {nationality})
      return res
    } catch (e) {
      console.error(e)
    }
  }

  return {
    AdminLogin,
    CheckVersion,
    DeleteAccount,
    DeleteMessage,
    DeleteThread,
    FetchUser,
    GetMessageConversation,
    GetConversations,
    OpenConversation,
    PostConversation,
    EnsureDirectConversation,
    CreateGroupConversation,
    SearchChatPlayers,
    GetBlockedPlayers,
    BlockPlayer,
    UnblockPlayer,
    UploadChatFile,
    TranscribeChatAudio,
    GetMessageThreads,
    GetMessages,
    GetMessageHistory,
    GetUnreadMessageCount,
    GetUserEmailLogin,
    LoadUser,
    Logout,
    MarkAllMessagesAsRead,
    MarkMessageAsRead,
    ReactToMessage,
    Register,
    Recover,
    RefreshPushToken,
    SaveAvatar,
    GetAvatarHistory,
    RestoreAvatar,
    SendMessage,
    SetFirstName,
    SetLastName,
    SetNickName,
    SetNationality,
    SetPushNotifications,
    SetSoundNotifications,
    SetHabitNotifications,
    SetFavoriteVenues,
    SetFabQuickActions,
    SetOtaAutoReload,
    SetTimezone,
    ToggleFavoriteVenue,
    SetUpEmail,
    SaveLanguage,
    SavePreferences,
    SocialLogin,
    UpdateUser,
    UpdateEmail,
    UpdatePassword,
    UserLogin,
    Verify,
  }
}
