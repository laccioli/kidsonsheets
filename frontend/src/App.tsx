import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { ApiVersionBanner } from './components/ApiVersionBanner'
import { AuthProvider, useAuth } from './features/auth/AuthContext'
import { LoginPage } from './features/auth/LoginPage'
import { ProtectedRoute } from './features/auth/ProtectedRoute'
import { BoardPage } from './features/board/BoardPage'
import { GuestSheetPage } from './features/guest/GuestSheetPage'
import { LandingPage } from './features/landing/LandingPage'
import { CampaignPage } from './features/campaigns/CampaignPage'
import { GmSheetEditPage } from './features/campaigns/GmSheetEditPage'
import { CampaignsListPage } from './features/campaigns/CampaignsListPage'
import { GmScreenPage } from './features/gmscreen/GmScreenPage'
import { AdminPage } from './features/admin/AdminPage'
import { ChangePasswordPage } from './features/auth/ChangePasswordPage'
import { SheetPage } from './features/sheet/SheetPage'
import { SheetsListPage } from './features/sheets/SheetsListPage'
import { UpdatesPage } from './features/updates/UpdatesPage'

/** Raiz: com sessão, o anuário (como antes); sem sessão, a apresentação. */
function HomeRoute() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1B0F2E] text-[#F3EADB] flex items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
        <span className="text-base font-medium">Verificando sessão...</span>
      </div>
    )
  }

  if (!user) return <LandingPage />
  if (user.must_change_password) return <Navigate to="/password" replace />
  return <SheetsListPage />
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ApiVersionBanner />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<HomeRoute />} />
          {/* Pública: com ou sem sessão, a ficha de convidado não grava nada. */}
          <Route path="/convidado" element={<GuestSheetPage />} />
          <Route
            path="/campaigns"
            element={
              <ProtectedRoute>
                <CampaignsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/campaigns/:id"
            element={
              <ProtectedRoute>
                <CampaignPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/campaigns/:id/escudo"
            element={
              <ProtectedRoute>
                <GmScreenPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/campaigns/:id/quadro"
            element={
              <ProtectedRoute>
                <BoardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/campaigns/:id/sheets/:sheetId"
            element={
              <ProtectedRoute>
                <GmSheetEditPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/campaigns/:id/sheets/:sheetId/edit"
            element={
              <ProtectedRoute>
                <GmSheetEditPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sheets/:id"
            element={
              <ProtectedRoute>
                <SheetPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/password"
            element={
              <ProtectedRoute allowPending>
                <ChangePasswordPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/atualizacoes"
            element={
              <ProtectedRoute>
                <UpdatesPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
