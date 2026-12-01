import iconDefaultAvatar from '@/assets/icon_default_avator.png'

type ProfileBadgeProps = {
  nickname?: string
  avatarUrl?: string | null
}

export function ProfileBadge({
  nickname = '未设置用户名',
  avatarUrl,
}: ProfileBadgeProps) {
  return (
    <div className="absolute right-3 bottom-0 flex translate-y-[35%] items-start gap-4">
      <span className="mt-3 text-base font-bold text-white">{nickname}</span>

      <div className="size-20 overflow-hidden rounded-xl border-2 border-white bg-white shadow-lg">
        <img
          src={avatarUrl ?? iconDefaultAvatar}
          alt="头像"
          className="size-full object-cover"
        />
      </div>
    </div>
  )
}
