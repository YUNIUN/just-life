import { Link } from 'react-router-dom'
import iconCam from '@/assets/icon_cam.png'
import iconMenu from '@/assets/icon_menu.png'
import { ProfileBadge } from './ProfileBadge'

const toolbarIconButton = 'grid size-10 place-items-center'

type CoverHeaderProps = {
  onOpenSettings: () => void
  nickname?: string
  avatarUrl?: string | null
  coverUrl?: string | null
}

export function CoverHeader({
  onOpenSettings,
  nickname,
  avatarUrl,
  coverUrl,
}: CoverHeaderProps) {
  return (
    <header className="cover-surface relative h-[220px]">
      {/* 单独裁剪封面层，避免 header 的 overflow 把压在交界处的头像切掉 */}
      {coverUrl && (
        <div className="absolute inset-0 overflow-hidden">
          <img
            src={coverUrl}
            alt=""
            className="size-full object-cover"
          />
          {/* 深色衬底，保证顶部白色图标在浅色封面上也能看清 */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 to-transparent" />
        </div>
      )}
      <div className="absolute inset-x-4 top-[calc(1rem+var(--app-safe-top))] flex items-start justify-between">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="设置"
          className={toolbarIconButton}
        >
          <img src={iconMenu} alt="" className="size-7" />
        </button>
        <Link to="/publish" aria-label="发布" className={toolbarIconButton}>
          <img src={iconCam} alt="" className="size-6" />
        </Link>
      </div>
      <ProfileBadge nickname={nickname} avatarUrl={avatarUrl} />
    </header>
  )
}
