import { Navigate, useLocation } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthProvider.tsx'
import { AppRoutes } from './routes.tsx'
import { Loading } from './auth/guards.tsx'
import { withReturn } from './auth/LoginPage.tsx'
import { usePaidOn } from './auth/usePaid.ts'
import { RequestsWatch } from './admin/RequestsWatch.tsx'
import { ManageAlert } from './sites/ManageAlert.tsx'
import { OfflineBanner } from './ui/OfflineBanner.tsx'
import { AskSheet } from './ui/AskSheet.tsx'
import { MudanzaAviso } from './ui/MudanzaAviso.tsx'
import { MotionRouter } from './ui/MotionRouter.tsx'
import { useSwipeBack } from './ui/useSwipeBack.ts'
import './styles.css'
import './maquetas.css'
import './cristal.css'
import './training/chat/chat.css' // después de las demás: cambia botones que ya tienen estilo

export function Screens() {
  useSwipeBack()
  const { profile } = useAuth()
  const { pathname } = useLocation()
  // Recién creada la cuenta y con el cobro encendido, antes de nada se elige cuál se quiere
  const paid = usePaidOn(Boolean(profile?.choose_plan))
  // Con una contraseña provisional no se hace nada más hasta cambiarla
  if (profile?.must_change_password && pathname !== '/restablecer') {
    return <Navigate to="/restablecer" replace />
  }
  if (profile?.choose_plan && !['/elegir-cuenta', '/restablecer'].includes(pathname)) {
    if (paid === null) return <Loading />
    if (paid) return <Navigate to={withReturn('/elegir-cuenta', pathname === '/login' || pathname === '/invitacion' ? '/' : pathname)} replace />
  }
  return (
    <>
      <MudanzaAviso />
      <OfflineBanner userId={profile?.id} />
      <AppRoutes />
      <AskSheet />
      {profile && <ManageAlert key={profile.id} />}
      {profile?.is_owner && <RequestsWatch />}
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
