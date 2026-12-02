import { createContext } from 'react'
import type { AuthSession, AvailableCompany, CompanyRole } from '../api/contracts'

export interface AuthContextValue {
  session: AuthSession | null
  login: (login: string, password: string) => Promise<void>
  logout: () => Promise<void>
  request: <T>(path: string, options?: RequestInit) => Promise<T>
  openStream: (path: string, options?: RequestInit) => Promise<Response>
  loadCompanies: () => Promise<AvailableCompany[]>
  switchCompany: (companyId: number) => Promise<void>
  updateCurrentCompanyName: (name: string) => void
  updateCurrentRole: (role: CompanyRole) => void
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
