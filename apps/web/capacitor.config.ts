import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'top.yuniun.justlife',
  appName: '生活而已',
  webDir: 'dist',
  server: {
    // 壳内直接加载线上站点，登录 Cookie、图片上传、定位保持与网页一致
    url: 'https://www.example.com:5350',
  },
}

export default config
