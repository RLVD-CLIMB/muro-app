import { Navigate, Route, Routes, useLocation, useParams } from 'react-router'
import { AdminPage } from './admin/AdminPage.tsx'
import { GradePointsPage } from './admin/GradePointsPage.tsx'
import { BadgesPage } from './admin/BadgesPage.tsx'
import { UserProgressPage } from './admin/UserProgressPage.tsx'
import { UsersPage } from './admin/UsersPage.tsx'
import { VersionsPage } from './admin/VersionsPage.tsx'
import { RequireAdmin, RequireMember, RequireNotMember } from './auth/guards.tsx'
import { JoinPage } from './auth/JoinPage.tsx'
import { CommunityPage } from './community/CommunityPage.tsx'
import { LoginPage } from './auth/LoginPage.tsx'
import { ResetPasswordPage } from './auth/ResetPasswordPage.tsx'
import { HomePage } from './problems/HomePage.tsx'
import { ProblemDetailPage } from './problems/ProblemDetailPage.tsx'
import { ProblemEditorPage } from './problems/ProblemEditorPage.tsx'
import { ProfilePage } from './profile/ProfilePage.tsx'
import { ClientPanel } from './training/ClientPanel.tsx'
import { PlanEditor } from './training/PlanEditor.tsx'
import { TrainingPage } from './training/TrainingPage.tsx'

/** Las direcciones de antes (lista y paredes anteriores) llevan a la principal. */
function Old({ ver }: { ver: 'lista' | 'filtros' }) {
  const { id } = useParams()
  const params = new URLSearchParams(useLocation().search)
  const wall = id ?? params.get('pared')
  params.delete('pared')
  if (wall) params.set('paredes', wall)
  if (!id) params.set('ver', ver)
  return <Navigate to={{ pathname: '/', search: params.toString() }} replace />
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Públicas */}
      <Route path="/" element={<HomePage />} />
      <Route path="/bloques" element={<Old ver="lista" />} />
      <Route path="/bloques/:id" element={<ProblemDetailPage />} />
      <Route path="/paredes" element={<Old ver="filtros" />} />
      <Route path="/paredes/:id" element={<Old ver="lista" />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/restablecer" element={<ResetPasswordPage />} />
      {/* Cuenta sin unirse todavía al grupo */}
      <Route path="/unirse" element={<RequireNotMember><JoinPage /></RequireNotMember>} />
      {/* Solo miembros (sin cuenta, llevan a entrar y vuelven) */}
      <Route path="/perfil" element={<RequireMember><ProfilePage /></RequireMember>} />
      <Route path="/comunidad" element={<RequireMember><CommunityPage /></RequireMember>} />
      <Route path="/entreno" element={<RequireMember><TrainingPage /></RequireMember>} />
      <Route path="/entreno/planes/:id" element={<RequireMember><PlanEditor /></RequireMember>} />
      <Route path="/entreno/clientes/:id" element={<RequireMember><ClientPanel /></RequireMember>} />
      <Route path="/bloques/nuevo" element={<RequireMember><ProblemEditorPage /></RequireMember>} />
      <Route path="/bloques/:id/editar" element={<RequireMember><ProblemEditorPage /></RequireMember>} />
      {/* Solo admin */}
      <Route path="/admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
      <Route path="/admin/paredes" element={<RequireAdmin><VersionsPage /></RequireAdmin>} />
      <Route path="/admin/insignias" element={<RequireAdmin><BadgesPage /></RequireAdmin>} />
      <Route path="/admin/puntos" element={<RequireAdmin><GradePointsPage /></RequireAdmin>} />
      <Route path="/admin/usuarios" element={<RequireAdmin><UsersPage /></RequireAdmin>} />
      <Route path="/admin/usuarios/:id" element={<RequireAdmin><UserProgressPage /></RequireAdmin>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
