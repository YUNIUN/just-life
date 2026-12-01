import { config } from '../config.js'

export const ACCESS_COOKIE = 'jl_access'
export const REFRESH_COOKIE = 'jl_refresh'

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: config.COOKIE_SECURE,
  path: '/',
}
