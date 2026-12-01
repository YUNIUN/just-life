import { Link } from 'react-router-dom'

type PlaceholderPageProps = {
  title: string
  description: string
}

export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface px-4">
      <div className="w-full max-w-sm rounded-2xl border border-ink/10 bg-lilac p-8 text-center shadow-lg">
        <p className="text-xs tracking-[0.2em] text-ink/50">生活而已</p>
        <h1 className="mt-2 text-xl font-semibold">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-ink/60">{description}</p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-lg border border-ink/15 bg-white px-4 py-2 text-sm font-medium"
        >
          返回主页
        </Link>
      </div>
    </div>
  )
}
