import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { meApi } from '@/api/client'
import { useAuth } from '@/auth/AuthContext'
import defaultAvatar from '@/assets/icon_default_avator.png'
import type { Theme } from '@/hooks/useTheme'
import { pushBackHandler } from '@/native/androidBack'
import { ImageCropper } from './ImageCropper'

type SettingsDrawerProps = {
  open: boolean
  onClose: () => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onExport: () => void
  onImport: (file: File) => void
}

const themeOptions = [
  { value: 'light', label: '浅色', hint: '纸白' },
  { value: 'dark', label: '深色', hint: '墨夜' },
] as const

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/35 focus-visible:ring-offset-2 focus-visible:ring-offset-surface'

const rowClass = `group flex w-full items-center gap-3 rounded-2xl border border-ink/10 bg-surface px-4 py-3.5 text-left transition-[transform,background-color] duration-200 ease-out hover:-translate-y-px hover:bg-ink/3 active:translate-y-0 active:scale-[0.99] ${focusRing}`

function ArrowLeftIcon() {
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
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

function CameraIcon({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2a1 1 0 0 0 .8-.4l.9-1.2a1 1 0 0 1 .8-.4h3.6a1 1 0 0 1 .8.4l.9 1.2a1 1 0 0 0 .8.4h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5Z" />
      <circle cx="12" cy="12.5" r="3.2" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4.5"
      aria-hidden="true"
    >
      <path d="M12 4v10m0 0 4-4m-4 4-4-4" />
      <path d="M4 17v1.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V17" />
    </svg>
  )
}

function UploadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4.5"
      aria-hidden="true"
    >
      <path d="M12 15V5m0 0 4 4m-4-4-4 4" />
      <path d="M4 17v1.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V17" />
    </svg>
  )
}

function LogoutIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4.5"
      aria-hidden="true"
    >
      <path d="M15 5.5V4.8A1.8 1.8 0 0 0 13.2 3H6.8A1.8 1.8 0 0 0 5 4.8v14.4A1.8 1.8 0 0 0 6.8 21h6.4a1.8 1.8 0 0 0 1.8-1.8v-.7" />
      <path d="M10 12h10m0 0-3-3m3 3-3 3" />
    </svg>
  )
}

function ChevronIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 text-ink/25 transition-transform duration-200 group-hover:translate-x-0.5"
      aria-hidden="true"
    >
      <path d="M9 5l7 7-7 7" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-3.5"
      aria-hidden="true"
    >
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 px-1 text-[11px] font-medium tracking-[0.16em] text-ink/40">
      {children}
    </p>
  )
}

export function SettingsDrawer({
  open,
  onClose,
  theme,
  onThemeChange,
  onExport,
  onImport,
}: SettingsDrawerProps) {
  const navigate = useNavigate()
  const { user, logout, refreshUser } = useAuth()
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const [nickname, setNickname] = useState(user?.nickname ?? '')
  const [nameSaving, setNameSaving] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'cover' | null>(null)
  const [cropTarget, setCropTarget] = useState<'avatar' | 'cover' | null>(null)
  const [cropFile, setCropFile] = useState<File | null>(null)
  const [profileError, setProfileError] = useState('')
  const [savedTip, setSavedTip] = useState('')

  useEffect(() => {
    setNickname(user?.nickname ?? '')
  }, [user?.nickname])

  useEffect(() => {
    if (!savedTip) return
    const timer = window.setTimeout(() => setSavedTip(''), 2000)
    return () => window.clearTimeout(timer)
  }, [savedTip])

  // 安卓返回：裁剪层优先关闭，其次关闭抽屉
  useEffect(() => {
    if (!open) return
    return pushBackHandler(() => {
      if (cropFile) {
        setCropFile(null)
      } else {
        onClose()
      }
    })
  }, [open, cropFile, onClose])

  const handleFileChange = (
    target: 'avatar' | 'cover',
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setProfileError('')
    setCropTarget(target)
    setCropFile(file)
  }

  const handleCropConfirm = async (file: File) => {
    if (!cropTarget) return
    setProfileError('')
    setUploading(cropTarget)
    try {
      if (cropTarget === 'avatar') {
        await meApi.uploadAvatar(file)
      } else {
        await meApi.uploadCover(file)
      }
      await refreshUser()
      setCropFile(null)
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : cropTarget === 'avatar'
            ? '头像上传失败'
            : '封面上传失败',
      )
    } finally {
      setUploading(null)
    }
  }

  const handleSaveNickname = async () => {
    const value = nickname.trim()
    if (!value) return

    setProfileError('')
    setSavedTip('')
    setNameSaving(true)
    try {
      await meApi.update({ nickname: value })
      await refreshUser()
      setSavedTip('已保存')
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : '保存失败')
    } finally {
      setNameSaving(false)
    }
  }

  const nicknameDirty =
    !!nickname.trim() && nickname.trim() !== user?.nickname

  return (
    <div
      className={`fixed inset-0 z-50 ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
      aria-hidden={!open}
    >
      <div
        className={`absolute inset-0 bg-ink/30 backdrop-blur-[2px] transition-opacity duration-300 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="设置"
        className={`absolute inset-y-0 left-0 flex w-full flex-col bg-surface shadow-2xl transition-transform duration-300 ease-out sm:max-w-140 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <header className="border-b border-ink/10 px-2 pb-3 pt-[calc(0.5rem+var(--app-safe-top))]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onClose}
              aria-label="返回"
              className={`grid size-11 place-items-center rounded-full text-ink/70 transition-colors hover:bg-ink/5 hover:text-ink active:scale-95 ${focusRing}`}
            >
              <ArrowLeftIcon />
            </button>
            <div className="min-w-0">
              <h2 className="text-[17px] font-semibold leading-tight">设置</h2>
              <p className="mt-0.5 text-[11px] text-ink/40">
                生活而已 · 资料与偏好
              </p>
            </div>
          </div>
        </header>

        <div className="flex-1 space-y-7 overflow-y-auto px-4 pb-6 pt-5">
          {/* 个人资料：封面、头像、昵称合成一张卡片 */}
          <section aria-labelledby="settings-profile">
            <SectionLabel>
              <span id="settings-profile">个人资料</span>
            </SectionLabel>
            <div className="overflow-hidden rounded-2xl border border-ink/10 bg-surface">
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                disabled={uploading !== null}
                aria-label="更换封面"
                className={`cover-surface group relative block h-36 w-full overflow-hidden ${focusRing}`}
              >
                {user?.coverUrl ? (
                  <img
                    src={user.coverUrl}
                    alt=""
                    className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                  />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-[11px] tracking-[0.2em] text-[#1f2328]/35">
                    还没有封面
                  </span>
                )}
                <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-[11px] text-white backdrop-blur-sm transition-colors group-hover:bg-black/60">
                  <CameraIcon className="size-3.5" />
                  更换封面
                </span>
                {uploading === 'cover' && (
                  <span className="absolute inset-0 grid place-items-center bg-black/55 text-xs tracking-widest text-white">
                    上传中
                  </span>
                )}
              </button>

              <div className="px-4 pb-4">
                <div className="-mt-9 flex items-end justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploading !== null}
                    aria-label="更换头像"
                    className={`group relative size-20 overflow-hidden rounded-2xl border-4 border-surface bg-surface shadow-md transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 ${focusRing}`}
                  >
                    <img
                      src={user?.avatarUrl ?? defaultAvatar}
                      alt="当前头像"
                      className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                    <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      <CameraIcon className="size-5" />
                    </span>
                    {uploading === 'avatar' && (
                      <span className="absolute inset-0 grid place-items-center bg-black/55 text-[10px] text-white">
                        上传中
                      </span>
                    )}
                  </button>
                  <p className="pb-1 text-right text-[11px] leading-relaxed text-ink/35">
                    点击封面或头像
                    <br />
                    即可更换
                  </p>
                </div>

                <div className="mt-4">
                  <label
                    htmlFor="settings-nickname"
                    className="text-xs text-ink/50"
                  >
                    昵称
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="settings-nickname"
                      value={nickname}
                      onChange={(event) => {
                        setNickname(event.target.value)
                        setSavedTip('')
                      }}
                      maxLength={30}
                      placeholder="未设置用户名"
                      className="min-w-0 flex-1 rounded-xl border border-ink/10 bg-transparent px-3.5 py-2.5 text-sm transition-colors placeholder:text-ink/30 hover:border-ink/20 focus-visible:border-ink/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
                    />
                    <button
                      type="button"
                      onClick={handleSaveNickname}
                      disabled={nameSaving || !nicknameDirty}
                      className={`shrink-0 rounded-xl bg-cream px-4 py-2.5 text-sm font-medium text-[#1f2328] transition-[transform,filter,background-color,color] duration-200 hover:brightness-105 active:scale-[0.97] disabled:bg-ink/10 disabled:text-ink/35 disabled:hover:brightness-100 ${focusRing}`}
                    >
                      {nameSaving ? '保存中' : '保存'}
                    </button>
                  </div>
                  {profileError && (
                    <p role="alert" className="mt-2 text-xs text-red-500">
                      {profileError}
                    </p>
                  )}
                  {savedTip && (
                    <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
                      {savedTip}
                    </p>
                  )}
                </div>
              </div>
            </div>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => handleFileChange('cover', event)}
            />
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => handleFileChange('avatar', event)}
            />
          </section>

          {/* 外观 */}
          <section aria-labelledby="settings-appearance">
            <SectionLabel>
              <span id="settings-appearance">外观</span>
            </SectionLabel>
            <div className="grid grid-cols-2 gap-3" role="group" aria-label="选择外观">
              {themeOptions.map((option) => {
                const active = theme === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onThemeChange(option.value)}
                    aria-pressed={active}
                    className={`rounded-2xl border p-2.5 text-left transition-[transform,border-color,background-color] duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.99] ${focusRing} ${
                      active
                        ? 'border-ink/35 bg-ink/3'
                        : 'border-ink/10 hover:border-ink/20'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`block h-16 overflow-hidden rounded-xl border ${
                        option.value === 'light'
                          ? 'border-ink/10 bg-paper'
                          : 'border-white/10 bg-[#141416]'
                      }`}
                    >
                      <span
                        className={`block h-5 w-full ${
                          option.value === 'light' ? 'bg-cream' : 'bg-cream'
                        }`}
                      />
                      <span className="block px-2.5 pt-2">
                        <span
                          className={`block h-1.5 w-3/4 rounded-full ${
                            option.value === 'light'
                              ? 'bg-ink/20'
                              : 'bg-white/25'
                          }`}
                        />
                        <span
                          className={`mt-1.5 block h-1.5 w-1/2 rounded-full ${
                            option.value === 'light'
                              ? 'bg-ink/10'
                              : 'bg-white/15'
                          }`}
                        />
                      </span>
                    </span>
                    <span className="mt-2.5 flex items-center justify-between px-0.5">
                      <span>
                        <span className="block text-sm font-medium">
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-ink/40">
                          {option.hint}
                        </span>
                      </span>
                      <span
                        className={`grid size-5 place-items-center rounded-full transition-colors ${
                          active
                            ? 'bg-ink text-surface'
                            : 'border border-ink/15 text-transparent'
                        }`}
                      >
                        <CheckIcon />
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 数据 */}
          <section aria-labelledby="settings-data">
            <SectionLabel>
              <span id="settings-data">数据</span>
            </SectionLabel>
            <div className="space-y-2">
              <button type="button" onClick={onExport} className={rowClass}>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cream/60 text-ink">
                  <DownloadIcon />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">导出数据</span>
                  <span className="mt-0.5 block text-xs text-ink/45">
                    把全部日记下载为 JSON 文件
                  </span>
                </span>
                <ChevronIcon />
              </button>

              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className={rowClass}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cream/60 text-ink">
                  <UploadIcon />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">导入数据</span>
                  <span className="mt-0.5 block text-xs text-ink/45">
                    从导出文件恢复日记列表
                  </span>
                </span>
                <ChevronIcon />
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) onImport(file)
                  event.target.value = ''
                }}
              />
            </div>
          </section>

          {/* 账号 */}
          <section aria-labelledby="settings-account">
            <SectionLabel>
              <span id="settings-account">账号</span>
            </SectionLabel>
            <button
              type="button"
              onClick={() => {
                onClose()
                void logout().finally(() => navigate('/login'))
              }}
              className={`group flex w-full items-center gap-3 rounded-2xl border border-red-500/15 bg-surface px-4 py-3.5 text-left transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-red-500/4 active:translate-y-0 active:scale-[0.99] ${focusRing}`}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-red-500/10 text-red-500">
                <LogoutIcon />
              </span>
              <span className="flex-1 text-sm font-medium text-red-500">
                退出登录
              </span>
            </button>
          </section>

          <p className="pb-1 text-center text-[11px] tracking-wide text-ink/30">
            你的记录，只属于你。
          </p>
        </div>
      </aside>

      {open && cropFile && cropTarget && (
        <ImageCropper
          file={cropFile}
          aspect={cropTarget === 'avatar' ? 1 : 16 / 9}
          outputWidth={cropTarget === 'avatar' ? 512 : 1280}
          title={cropTarget === 'avatar' ? '裁剪头像' : '裁剪封面'}
          busy={uploading !== null}
          onCancel={() => setCropFile(null)}
          onConfirm={handleCropConfirm}
        />
      )}
    </div>
  )
}
