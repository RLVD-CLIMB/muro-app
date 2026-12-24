import { Navigate, useLocation } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthProvider.tsx'
import { AppRoutes } from './routes.tsx'
import { OfflineBanner } from './ui/OfflineBanner.tsx'
import { AskSheet } from './ui/AskSheet.tsx'
import { MudanzaAviso } from './ui/MudanzaAviso.tsx'
import { MotionRouter } from './ui/MotionRouter.tsx'
import { useSwipeBack } from './ui/useSwipeBack.ts'
import './styles.css'
import './maquetas.css'
import './cristal.css'
import './training/chat/chat.css' // después de las demás: cambia botones que ya tienen estilo

function Screens() {
  useSwipeBack()
  const { profile } = useAuth()
  const { pathname } = useLocation()
  // Con una contraseña provisional no se hace nada más hasta cambiarla
  if (profile?.must_change_password && pathname !== '/restablecer') {
    return <Navigate to="/restablecer" replace />
  }
  return (
    <>
      <MudanzaAviso />
      <OfflineBanner userId={profile?.id} />
      <AppRoutes />
      <AskSheet />
    </>
  )
}

export default function App() {
  return (
    <MotionRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <Screens />
      </AuthProvider>
    </MotionRouter>
  )
}
