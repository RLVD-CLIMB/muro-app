import { BrowserRouter, Navigate, useLocation } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthProvider.tsx'
import { AppRoutes } from './routes.tsx'
import { useSwipeBack } from './ui/useSwipeBack.ts'
import './styles.css'

function Screens() {
  useSwipeBack()
  const { profile } = useAuth()
  const { pathname } = useLocation()
  // Con una contraseña provisional no se hace nada más hasta cambiarla
  if (profile?.must_change_password && pathname !== '/perfil' && pathname !== '/restablecer') {
    return <Navigate to="/perfil" replace />
  }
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
