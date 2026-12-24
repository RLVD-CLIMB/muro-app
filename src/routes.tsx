import { SetterPage } from './problems/SetterPage.tsx'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router'
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { useAuth } from './auth/AuthProvider.tsx'
import { GuestHome } from './problems/GuestHome.tsx'
import { GuestSitePicker } from './problems/GuestMap.tsx'
import { Loading, RequireAdmin, RequireMember, RequireNotMember, RequireSiteAdmin } from './auth/guards.tsx'
import { JoinPage } from './auth/JoinPage.tsx'
import { CommunityPage } from './community/CommunityPage.tsx'
import { FarewellPage } from './community/FarewellPage.tsx'
import { LoginPage } from './auth/LoginPage.tsx'
import { SiteInvitePage } from './auth/SiteInvitePage.tsx'
import { AppInvitePage } from './auth/AppInvitePage.tsx'
import { ChoosePlanPage } from './auth/ChoosePlanPage.tsx'
import { ResetPasswordPage } from './auth/ResetPasswordPage.tsx'
import { HomePage } from './problems/HomePage.tsx'
import { ProblemDetailPage } from './problems/ProblemDetailPage.tsx'
import { ProfilePage } from './profile/ProfilePage.tsx'
import { AccountPage } from './profile/AccountPage.tsx'
import { ClientPanel } from './training/ClientPanel.tsx'
import { PlanEditor } from './training/PlanEditor.tsx'
import { TrainingPage } from './training/TrainingPage.tsx'

// La administración y el editor de bloques van en ficheros aparte: un visitante no los descarga
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })))
const MySitePage = page(() => import('./sites/MySitePage.tsx'), 'MySitePage')
const SitePickerPage = page(() => import('./sites/SitePickerPage.tsx'), 'SitePickerPage')
/** Sin sesión, el inicio es la muestra de la pared del grupo */
function Home() {
  const { session, loading } = useAuth()
  if (loading) return <Loading />
  return session ? <HomePage /> : <GuestHome />
}

const AdminPage = page(() => import('./admin/AdminPage.tsx'), 'AdminPage')
const SitesPage = page(() => import('./admin/SitesPage.tsx'), 'SitesPage')
const SiteNewPage = page(() => import('./admin/SiteNewPage.tsx'), 'SiteNewPage')
const PosterPage = lazy(() => import('./admin/PosterPage.tsx'))
const SiteRequestPage = page(() => import('./admin/SiteRequestPage.tsx'), 'SiteRequestPage')
const VersionsPage = page(() => import('./admin/VersionsPage.tsx'), 'VersionsPage')
const BadgesPage = page(() => import('./admin/BadgesPage.tsx'), 'BadgesPage')
const GradePointsPage = page(() => import('./admin/GradePointsPage.tsx'), 'GradePointsPage')
const UsersPage = page(() => import('./admin/UsersPage.tsx'), 'UsersPage')
const UserProgressPage = page(() => import('./admin/UserProgressPage.tsx'), 'UserProgressPage')
const ProblemEditorPage = page(() => import('./problems/ProblemEditorPage.tsx'), 'ProblemEditorPage')

const Admin = ({ children }: { children: ReactNode }) => <RequireAdmin><Suspense fallback={<Loading />}>{children}</Suspense></RequireAdmin>
const SiteAdmin = ({ children }: { children: ReactNode }) => <RequireSiteAdmin><Suspense fallback={<Loading />}>{children}</Suspense></RequireSiteAdmin>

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
      <Route path="/" element={<Home />} />
      <Route path="/bloques" element={<Old ver="lista" />} />
      <Route path="/bloques/:id" element={<ProblemDetailPage />} />
      <Route path="/despedida/:id" element={<RequireMember><FarewellPage /></RequireMember>} />
      <Route path="/autor/:id" element={<RequireMember><SetterPage /></RequireMember>} />
      <Route path="/paredes" element={<Old ver="filtros" />} />
      <Route path="/paredes/:id" element={<Old ver="lista" />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/llevar-rocodromo" element={<SiteInvitePage />} />
      <Route path="/invitacion" element={<AppInvitePage />} />
      <Route path="/elegir-cuenta" element={<RequireMember><ChoosePlanPage /></RequireMember>} />
      <Route path="/restablecer" element={<ResetPasswordPage />} />
      {/* Cuenta sin unirse todavía al grupo */}
      <Route path="/unirse" element={<RequireNotMember><JoinPage /></RequireNotMember>} />
      {/* Solo miembros (sin cuenta, llevan a entrar y vuelven) */}
      <Route path="/rocodromo" element={<RequireMember guest={<GuestSitePicker />}><Suspense fallback={<Loading />}><SitePickerPage /></Suspense></RequireMember>} />
      <Route path="/mi-rocodromo/:id?" element={<RequireMember><Suspense fallback={<Loading />}><MySitePage /></Suspense></RequireMember>} />
      <Route path="/perfil" element={<RequireMember preview="perfil"><ProfilePage /></RequireMember>} />
      <Route path="/perfil/cuenta" element={<RequireMember><AccountPage /></RequireMember>} />
      <Route path="/comunidad" element={<RequireMember preview="comunidad"><CommunityPage /></RequireMember>} />
      <Route path="/entreno" element={<RequireMember preview="entreno"><TrainingPage /></RequireMember>} />
      <Route path="/entreno/planes/nuevo" element={<Navigate to="/entreno?tab=planes" replace />} />
      <Route path="/entreno/planes/:id" element={<RequireMember><PlanEditor /></RequireMember>} />
      <Route path="/entreno/clientes/:id" element={<RequireMember><ClientPanel /></RequireMember>} />
      <Route path="/bloques/nuevo" element={<RequireMember preview="crear"><Suspense fallback={<Loading />}><ProblemEditorPage /></Suspense></RequireMember>} />
      <Route path="/bloques/:id/editar" element={<RequireMember><Suspense fallback={<Loading />}><ProblemEditorPage /></Suspense></RequireMember>} />
      {/* Solo admin */}
      <Route path="/admin" element={<Admin><AdminPage /></Admin>} />
      <Route path="/admin/paredes" element={<Admin><SitesPage /></Admin>} />
      <Route path="/admin/solicitudes/:id" element={<Admin><SiteRequestPage /></Admin>} />
      <Route path="/admin/paredes/nuevo" element={<Admin><SiteNewPage /></Admin>} />
      <Route path="/admin/paredes/cartel/:versionId" element={<SiteAdmin><PosterPage /></SiteAdmin>} />
      <Route path="/admin/paredes/:siteId" element={<SiteAdmin><VersionsPage /></SiteAdmin>} />
      <Route path="/admin/insignias" element={<Admin><BadgesPage /></Admin>} />
      <Route path="/admin/puntos" element={<Admin><GradePointsPage /></Admin>} />
      <Route path="/admin/usuarios" element={<Admin><UsersPage /></Admin>} />
      <Route path="/admin/usuarios/:id" element={<Admin><UserProgressPage /></Admin>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
