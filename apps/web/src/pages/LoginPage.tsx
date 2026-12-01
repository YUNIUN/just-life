import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { useAuth } from '@/auth/AuthContext'
import background from '@/assets/background.jpg'

const inputClass =
  'w-full rounded-xl border border-white/40 bg-white/45 py-3 pl-4 text-[15px] text-ink outline-none backdrop-blur-sm transition-colors placeholder:text-ink/40 focus:border-white/70 focus:bg-white/55 dark:border-white/10 dark:bg-black/45 dark:focus:border-white/25 dark:focus:bg-black/55 supports-[backdrop-filter:blur(4px)]:bg-white/20 supports-[backdrop-filter:blur(4px)]:focus:bg-white/30 dark:supports-[backdrop-filter:blur(4px)]:bg-black/20 dark:supports-[backdrop-filter:blur(4px)]:focus:bg-black/30'

const textInputClass = `${inputClass} pr-4`
const passwordInputClass = `${inputClass} pr-12`

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
      aria-hidden="true"
    >
      {off ? (
        <>
          <path d="m3 3 18 18" />
          <path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.1 3.6" />
          <path d="M6.1 6.7A17 17 0 0 0 2 12s3.5 6 10 6c1.7 0 3.2-.4 4.5-1.1" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </>
      ) : (
        <>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
          <circle cx="12" cy="12" r="2.5" />
        </>
      )}
    </svg>
  )
}

export function LoginPage() {
  const navigate = useNavigate()
  const { user, login, register } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isRegister = mode === 'register'

  if (user) {
    return <Navigate to="/" replace />
  }

  const switchMode = () => {
    setMode(isRegister ? 'login' : 'register')
    setConfirmPassword('')
    setError('')
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')

    if (isRegister && password !== confirmPassword) {
      setError('两次输入的密码不一致')
      return
    }

    setSubmitting(true)
    try {
      const credentials = { username: username.trim(), password }
      if (isRegister) {
        await register(credentials)
      } else {
        await login(credentials)
      }
      navigate('/', { replace: true })
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '网络异常，请稍后重试',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="relative flex min-h-dvh flex-col bg-cover bg-center"
      style={{ backgroundImage: `url(${background})` }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/5 to-black/45" />

      <div className="relative mx-auto -mt-12.5 flex w-full max-w-md flex-1 flex-col justify-center px-4">
        <header className="px-3 pb-8">
          <span className="inline-flex items-center rounded-full border border-white/40 bg-white/30 px-3 py-1 text-[11px] tracking-[0.25em] text-white/85 backdrop-blur supports-[backdrop-filter:blur(4px)]:bg-white/15">
            JUST LIFE
          </span>
          <h1 className="mt-4 text-[32px] font-bold leading-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.25)]">
            生活而已
          </h1>
          <p className="mt-2 text-sm text-white/80">记录而已，不必深刻。</p>
        </header>

        <div className="relative rounded-[28px] border border-white/40 bg-paper/55 px-6 pt-6 pb-8 shadow-[0_16px_48px_rgba(0,0,0,0.25)] backdrop-blur-[24px] backdrop-saturate-150 supports-[backdrop-filter:blur(24px)]:bg-paper/10">
          <h2 className="mb-5 text-lg font-semibold text-white drop-shadow-sm">
            {isRegister ? '注册' : '登录'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <input
                type="text"
                autoComplete="username"
                aria-label="用户名"
                placeholder="请输入用户名"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className={textInputClass}
              />
            </label>

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                aria-label="密码"
                placeholder="请输入密码"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={passwordInputClass}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                aria-pressed={showPassword}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-ink/45 transition-colors hover:text-ink/75"
              >
                <EyeIcon off={showPassword} />
              </button>
            </div>

            {isRegister && (
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  aria-label="确认密码"
                  placeholder="请再次输入密码"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className={passwordInputClass}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((visible) => !visible)}
                  aria-label={showConfirmPassword ? '隐藏确认密码' : '显示确认密码'}
                  aria-pressed={showConfirmPassword}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-ink/45 transition-colors hover:text-ink/75"
                >
                  <EyeIcon off={showConfirmPassword} />
                </button>
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-red-500">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded-xl bg-linear-to-b from-[#f4e8c0] to-[#e9d69c] py-3.5 text-[15px] font-semibold text-[#1f2328] shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? '请稍候…' : isRegister ? '注册' : '登录'}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-ink/45">
            {isRegister ? '已有账号？' : '还没有账号？'}
            <button
              type="button"
              onClick={switchMode}
              className="ml-1 font-medium text-ink underline decoration-ink/20 underline-offset-4 transition-opacity hover:opacity-70"
            >
              {isRegister ? '登录' : '注册'}
            </button>
          </div>
        </div>
      </div>

      <p className="relative pb-[calc(1rem+env(safe-area-inset-bottom))] text-center text-[11px] tracking-wide text-white/70 drop-shadow-sm">
        你的记录，只属于你。
      </p>
    </div>
  )
}
