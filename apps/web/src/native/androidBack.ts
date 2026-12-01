import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

// 安卓返回手势（或返回键）的统一分发：
// 先交给最上层打开中的覆盖层（抽屉、裁剪等），其次回退路由，最后最小化应用。
const handlers: Array<() => void> = []

export function pushBackHandler(handler: () => void) {
  handlers.push(handler)
  return () => {
    const index = handlers.lastIndexOf(handler)
    if (index >= 0) handlers.splice(index, 1)
  }
}

export function installAndroidBackHandler() {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('App')) {
    return
  }

  void App.addListener('backButton', () => {
    const handler = handlers[handlers.length - 1]
    if (handler) {
      handler()
      return
    }

    const historyIndex = (window.history.state as { idx?: number } | null)?.idx
    if (typeof historyIndex === 'number' && historyIndex > 0) {
      window.history.back()
      return
    }

    void App.minimizeApp()
  })
}
