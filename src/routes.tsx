import { Link, Navigate, Route, Routes } from 'react-router'
import { useAuth } from './auth/AuthProvider.tsx'
import { RequireAdmin, RequireNotMember } from './auth/guards.tsx'
import { JoinPage } from './auth/JoinPage.tsx'
import { LoginPage } from './auth/LoginPage.tsx'
import { ResetPasswordPage } from './auth/ResetPasswordPage.tsx'

// Provisional hasta la tarea 12 (pantalla principal con el muro). Es pública:
// cualquiera ve los bloques; la cuenta solo hace falta para crear o apuntar repeticiones.
function HomePlaceholder() {
  const { profile, signOut } = useAuth()
  return (
    <main className="narrow">
      <h1>Muro</h1>
      {profile ? (
        <>
          <p>Hola, {profile.display_name}</p>
          <button type="button" onClick={signOut}>Cerrar sesión</button>
        </>
      ) : (
        <p>
          <Link to="/login">Entrar</Link> para crear bloques o apuntar tus repeticiones.
        </p>
      )}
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
      {/* Públicas */}
      <Route path="/" element={<HomePlaceholder />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/restablecer" element={<ResetPasswordPage />} />
      {/* Cuenta sin unirse todavía al grupo */}
      <Route path="/unirse" element={<RequireNotMember><JoinPage /></RequireNotMember>} />
      {/* Solo admin */}
      <Route path="/admin" element={<RequireAdmin><AdminPlaceholder /></RequireAdmin>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
