import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ApiVersionBanner } from './components/ApiVersionBanner'
import { AuthProvider } from './features/auth/AuthContext'
import { LoginPage } from './features/auth/LoginPage'
import { ProtectedRoute } from './features/auth/ProtectedRoute'
import { SheetPage } from './features/sheet/SheetPage'
import { SheetsListPage } from './features/sheets/SheetsListPage'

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
            path="/sheets/:id"
            element={
              <ProtectedRoute>
                <SheetPage />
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
