import {useTabBarVisibility} from '@/context/TabBarVisibilityContext'
import {useFocusEffect} from 'expo-router/react-navigation'
import {useCallback} from 'react'

/** Hide the native tab bar while this screen is focused. */
export function useHideTabBar() {
  const {setHidden} = useTabBarVisibility()
  useFocusEffect(
    useCallback(() => {
      setHidden(true)
      return () => setHidden(false)
    }, [setHidden]),
  )
}
