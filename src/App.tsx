import { BrowserRouter } from 'react-router'
import { AuthProvider } from './auth/AuthProvider.tsx'
import { AppRoutes } from './routes.tsx'
import { useSwipeBack } from './ui/useSwipeBack.ts'
import './styles.css'

function Screens() {
  useSwipeBack()
  return <AppRoutes />
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <Screens />
      </AuthProvider>
    </BrowserRouter>
  )
}
