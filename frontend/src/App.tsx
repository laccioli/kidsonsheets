import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ApiVersionBanner } from './components/ApiVersionBanner'
import { AuthProvider } from './features/auth/AuthContext'
import { LoginPage } from './features/auth/LoginPage'
import { ProtectedRoute } from './features/auth/ProtectedRoute'
import { CampaignPage } from './features/campaigns/CampaignPage'
import { CampaignSheetPage } from './features/campaigns/CampaignSheetPage'
import { GmSheetEditPage } from './features/campaigns/GmSheetEditPage'
import { CampaignsListPage } from './features/campaigns/CampaignsListPage'
import { AdminPage } from './features/admin/AdminPage'
import { ChangePasswordPage } from './features/auth/ChangePasswordPage'
import { SheetPage } from './features/sheet/SheetPage'
import { SheetsListPage } from './features/sheets/SheetsListPage'
import { UpdatesPage } from './features/updates/UpdatesPage'

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ApiVersionBanner />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <SheetsListPage />
              </ProtectedRoute>
            }
          />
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
            path="/campaigns/:id/sheets/:sheetId"
            element={
              <ProtectedRoute>
                <CampaignSheetPage />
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
