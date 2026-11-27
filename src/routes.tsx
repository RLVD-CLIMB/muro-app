import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from './auth/AuthProvider.tsx'
import { RequireAdmin, RequireMember, RequireNotMember, RequireSignedOut } from './auth/guards.tsx'
import { JoinPage } from './auth/JoinPage.tsx'
import { LoginPage } from './auth/LoginPage.tsx'

// Provisional hasta la tarea 12 (pantalla principal con el muro)
function HomePlaceholder() {
  const { profile, signOut } = useAuth()
  return (
    <main className="narrow">
      <h1>Muro</h1>
      <p>Hola, {profile?.display_name}</p>
      <button type="button" onClick={signOut}>Cerrar sesión</button>
    </main>
  )
}

// Provisional hasta la tarea 8 (admin de versiones)
function AdminPlaceholder() {
  return (
    <main className="narrow">
      <h1>Administración</h1>
    </main>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<RequireSignedOut><LoginPage /></RequireSignedOut>} />
      <Route path="/unirse" element={<RequireNotMember><JoinPage /></RequireNotMember>} />
      <Route path="/admin" element={<RequireAdmin><AdminPlaceholder /></RequireAdmin>} />
      <Route path="/" element={<RequireMember><HomePlaceholder /></RequireMember>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
