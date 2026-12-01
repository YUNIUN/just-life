import { createBrowserRouter } from 'react-router-dom'
import { RequireAuth } from './components/auth/RequireAuth'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { PublishPage } from './pages/PublishPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: (
      <RequireAuth>
        <HomePage />
      </RequireAuth>
    ),
  },
  {
    path: '/publish',
    element: (
      <RequireAuth>
        <PublishPage />
      </RequireAuth>
    ),
  },
  {
    path: '/entry/:id',
    element: <PlaceholderPage title="日记详情" description="这里将是全文与大图浏览。" />,
  },
  {
    path: '/settings',
    element: <PlaceholderPage title="设置" description="这里将是封面、头像与昵称设置。" />,
  },
  { path: '/login', element: <LoginPage /> },
  {
    path: '*',
    element: <PlaceholderPage title="页面不存在" description="你走丢了。" />,
  },
])
