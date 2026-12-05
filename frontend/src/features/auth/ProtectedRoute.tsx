import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from './AuthContext'

export function ProtectedRoute({
  children,
  allowPending = false,
}: {
  children: ReactNode
  /** A tela de troca de senha precisa abrir mesmo com a troca pendente. */
  allowPending?: boolean
}) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1B0F2E] text-[#F3EADB] flex items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
        <span className="text-base font-medium">Verificando sessão...</span>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (user.must_change_password && !allowPending) {
    return <Navigate to="/password" replace />
  }

  return <>{children}</>
}
