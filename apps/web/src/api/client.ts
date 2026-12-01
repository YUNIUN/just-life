const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4370/api'

export class ApiError extends Error {
  code: string
  status: number

  constructor(message: string, code: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

type ErrorBody = {
  error?: { code?: string; message?: string }
}

// 单飞刷新：多个请求同时 401 时只发一次 /auth/refresh
let refreshPromise: Promise<boolean> | null = null

function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

async function request<T>(
  path: string,
  init?: RequestInit,
  retryAuth = true,
): Promise<T> {
  const headers = new Headers(init?.headers)
  if (
    init?.body &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response

  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    })
  } catch {
    throw new ApiError('网络异常，请稍后重试', 'NETWORK_ERROR', 0)
  }

  if (response.status === 204) {
    return undefined as T
  }

  const body = (await response.json().catch(() => null)) as
    | ({ data?: T } & ErrorBody)
    | null

  if (!response.ok) {
    // access token 过期时自动用 refresh token 续期，并重试原请求一次
    if (
      response.status === 401 &&
      retryAuth &&
      !path.startsWith('/auth/')
    ) {
      const refreshed = await refreshSession()
      if (refreshed) return request<T>(path, init, false)
    }

    throw new ApiError(
      body?.error?.message ?? '请求失败',
      body?.error?.code ?? 'UNKNOWN_ERROR',
      response.status,
    )
  }

  return body?.data as T
}

export type AuthUser = {
  id: string
  username: string
  nickname: string
  avatarUrl: string | null
  coverUrl: string | null
}

export type Credentials = {
  username: string
  password: string
}

type UserResult = { user: AuthUser }

export const authApi = {
  register: (credentials: Credentials) =>
    request<UserResult>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),

  login: (credentials: Credentials) =>
    request<UserResult>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),

  me: () => request<UserResult>('/me'),

  refresh: () => request<void>('/auth/refresh', { method: 'POST' }),

  logout: () => request<void>('/auth/logout', { method: 'POST' }),
}

export const geoApi = {
  reverse: (lat: number, lng: number) =>
    request<{ location: string }>(`/geo/reverse?lat=${lat}&lng=${lng}`),
}

export const weatherApi = {
  current: (lat: number, lng: number) =>
    request<{ text: string }>(`/weather?lat=${lat}&lng=${lng}`),
}

export type UploadedImage = {
  key: string
  thumbKey: string
  url: string
  thumbUrl: string
  width: number
  height: number
}

export type UploadedVideo = {
  key: string
  posterKey: string
  url: string
  posterUrl: string
  width: number
  height: number
  durationMs: number
}

type VideoUploadHandlers = {
  onProgress?: (percent: number) => void
  onUploaded?: () => void
}

export const uploadsApi = {
  image: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<UploadedImage>('/uploads/image', {
      method: 'POST',
      body: form,
    })
  },

  // 用 XHR 才能拿到上传进度；上传完成后到服务端转码完成之间会有一段等待
  video: (file: File, handlers: VideoUploadHandlers = {}) => {
    const send = (canRetry: boolean): Promise<UploadedVideo> =>
      new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('POST', `${BASE_URL}/uploads/video`)
        xhr.withCredentials = true
        xhr.responseType = 'json'

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            handlers.onProgress?.(
              Math.round((event.loaded / event.total) * 100),
            )
          }
        }
        // 请求体发送完毕，接下来等待服务端转码
        xhr.upload.onload = () => handlers.onUploaded?.()

        xhr.onerror = () =>
          reject(new ApiError('网络异常，请稍后重试', 'NETWORK_ERROR', 0))
        xhr.onload = () => {
          const body = (xhr.response ?? null) as
            | ({ data?: UploadedVideo } & ErrorBody)
            | null

          if (xhr.status >= 200 && xhr.status < 300 && body?.data) {
            resolve(body.data)
            return
          }

          // access token 过期时自动续期并重传一次
          if (xhr.status === 401 && canRetry) {
            void refreshSession().then((refreshed) => {
              if (refreshed) {
                send(false).then(resolve, reject)
              } else {
                reject(
                  new ApiError(
                    body?.error?.message ?? '登录已失效，请重新登录',
                    body?.error?.code ?? 'UNAUTHORIZED',
                    xhr.status,
                  ),
                )
              }
            })
            return
          }

          reject(
            new ApiError(
              body?.error?.message ?? '视频上传失败',
              body?.error?.code ?? 'UNKNOWN_ERROR',
              xhr.status,
            ),
          )
        }

        const form = new FormData()
        form.append('file', file)
        xhr.send(form)
      })

    return send(true)
  },
}

export type EntryImage = {
  kind: 'image' | 'video'
  url: string
  thumbUrl: string | null
  width: number | null
  height: number | null
  durationMs: number | null
}

export type CommentDto = {
  id: string
  content: string
  createdAt: string
}

export type EntryDto = {
  id: string
  content: string
  entryDate: string
  mood: string
  weather: string | null
  location: string | null
  createdAt: string
  images: EntryImage[]
  comments: CommentDto[]
}

export type CreateEntryInput = {
  content: string
  mood: string
  weather?: string | null
  location?: string | null
  entryDate?: string
  images: {
    key: string
    kind?: 'image' | 'video'
    posterKey?: string
    width?: number
    height?: number
    durationMs?: number
  }[]
}

export const entriesApi = {
  list: (cursor?: string) =>
    request<{ entries: EntryDto[]; nextCursor: string | null }>(
      cursor ? `/entries?cursor=${encodeURIComponent(cursor)}` : '/entries',
    ),

  create: (input: CreateEntryInput) =>
    request<{ entry: EntryDto }>('/entries', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  remove: (id: string) =>
    request<void>(`/entries/${id}`, { method: 'DELETE' }),

  addComment: (entryId: string, content: string) =>
    request<{ comment: CommentDto }>(`/entries/${entryId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  removeComment: (entryId: string, commentId: string) =>
    request<void>(`/entries/${entryId}/comments/${commentId}`, {
      method: 'DELETE',
    }),
}

export const meApi = {
  update: (input: { nickname: string }) =>
    request<UserResult>('/me', {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  uploadAvatar: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<UserResult>('/uploads/avatar', {
      method: 'POST',
      body: form,
    })
  },

  uploadCover: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<UserResult>('/uploads/cover', {
      method: 'POST',
      body: form,
    })
  },
}
