import { Navigate, Route, Routes } from 'react-router'
import { VersionsPage } from './admin/VersionsPage.tsx'
import { RequireAdmin, RequireMember, RequireNotMember } from './auth/guards.tsx'
import { JoinPage } from './auth/JoinPage.tsx'
import { LoginPage } from './auth/LoginPage.tsx'
import { ResetPasswordPage } from './auth/ResetPasswordPage.tsx'
import { HomePage } from './problems/HomePage.tsx'
import { ProblemEditorPage } from './problems/ProblemEditorPage.tsx'
import { ProblemListPage } from './problems/ProblemListPage.tsx'

export function AppRoutes() {
  return (
    <Routes>
      {/* Públicas */}
      <Route path="/" element={<HomePage />} />
      <Route path="/bloques" element={<ProblemListPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/restablecer" element={<ResetPasswordPage />} />
      {/* Cuenta sin unirse todavía al grupo */}
      <Route path="/unirse" element={<RequireNotMember><JoinPage /></RequireNotMember>} />
      {/* Solo miembros (sin cuenta, llevan a entrar y vuelven) */}
      <Route path="/bloques/nuevo" element={<RequireMember><ProblemEditorPage /></RequireMember>} />
      <Route path="/bloques/:id/editar" element={<RequireMember><ProblemEditorPage /></RequireMember>} />
      {/* Solo admin */}
      <Route path="/admin" element={<RequireAdmin><VersionsPage /></RequireAdmin>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
