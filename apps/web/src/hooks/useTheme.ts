import { useEffect, useState } from 'react'

const STORAGE_KEY = 'just-life-theme'

export type Theme = 'light' | 'dark'

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try {
      localStorage.setItem(STORAGE_KEY, theme)
    } catch {
      // 隐私模式下 localStorage 不可用，忽略即可
    }
  }, [theme])

  return [theme, setTheme] as const
}
