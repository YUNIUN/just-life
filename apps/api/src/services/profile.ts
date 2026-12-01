import type { User } from '../db/schema.js'
import { getObjectUrl } from '../storage.js'
import { toPublicUser, type PublicUser } from './auth.js'

export type Profile = PublicUser & {
  avatarUrl: string | null
  coverUrl: string | null
}

export async function toProfile(user: User): Promise<Profile> {
  return {
    ...toPublicUser(user),
    avatarUrl: user.avatarKey ? await getObjectUrl(user.avatarKey) : null,
    coverUrl: user.coverKey ? await getObjectUrl(user.coverKey) : null,
  }
}
