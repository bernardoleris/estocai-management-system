import { useCallback, useRef, useState, type PropsWithChildren } from 'react'
import { ApiError, apiRequest, apiStream, jsonBody } from '../api/http'
import type { AuthSession, AvailableCompany, CompanyRole, LoginResponse, SwitchCompanyResponse } from '../api/contracts'
import { AuthContext } from './AuthContext'

const STORAGE_KEY = 'estocai.session:v1'
const STORAGE_VERSION = 1
interface StoredSession { version: number; session: AuthSession }
function readSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const stored = JSON.parse(raw) as StoredSession
    return stored.version === STORAGE_VERSION && stored.session?.accessToken ? stored.session : null
  } catch { return null }
}

function roleFromCompanies(companies: AvailableCompany[], companyId: number): CompanyRole {
  const company = companies.find((item) => item.companyId === companyId)
  if (!company) throw new ApiError('Sua conta não tem acesso ativo à empresa selecionada.', 403)
  return company.role
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<AuthSession | null>(readSession)
  const sessionRef = useRef(session)
  const refreshInFlight = useRef<{ companyId: number; promise: Promise<AuthSession> } | null>(null)

  const persistSession = useCallback((next: AuthSession | null) => {
    sessionRef.current = next
    setSession(next)
    try {
      if (next) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, session: next }))
      else sessionStorage.removeItem(STORAGE_KEY)
    } catch { /* A aba mantém a sessão em memória se o armazenamento estiver indisponível. */ }
  }, [])
  const clearSession = useCallback(() => persistSession(null), [persistSession])

  const refreshSession = useCallback((expiredSession: AuthSession): Promise<AuthSession> => {
    const latest = sessionRef.current
    if (!latest || latest.companyId !== expiredSession.companyId) {
      return Promise.reject(new ApiError('Sua sessão mudou. Entre novamente para continuar.', 401))
    }
    if (latest.accessToken !== expiredSession.accessToken) return Promise.resolve(latest)

    const inFlight = refreshInFlight.current
    if (inFlight?.companyId === expiredSession.companyId) return inFlight.promise

    let promise: Promise<AuthSession>
    promise = apiRequest<LoginResponse>('/auth/refresh-token', {
      method: 'POST', body: jsonBody({ refreshToken: expiredSession.refreshToken, companyId: expiredSession.companyId }),
    }).then((refreshed) => {
      const current = sessionRef.current
      if (!current || current.companyId !== expiredSession.companyId) {
        throw new ApiError('Sua sessão mudou. Entre novamente para continuar.', 401)
      }
      if (current.accessToken !== expiredSession.accessToken) return current

      const next: AuthSession = {
        ...current,
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken || current.refreshToken,
        expiration: refreshed.expiration,
        companyName: refreshed.companyName || current.companyName,
      }
      persistSession(next)
      return next
    }).catch((reason: unknown) => {
      const current = sessionRef.current
      if (current?.companyId === expiredSession.companyId && current.accessToken !== expiredSession.accessToken) return current
      if (current?.companyId === expiredSession.companyId && current.accessToken === expiredSession.accessToken) clearSession()
      throw reason instanceof ApiError ? reason : new ApiError('Sua sessão expirou. Entre novamente.', 401)
    }).finally(() => {
      if (refreshInFlight.current?.promise === promise) refreshInFlight.current = null
    })

    refreshInFlight.current = { companyId: expiredSession.companyId, promise }
    return promise
  }, [clearSession, persistSession])

  const request = useCallback(async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
    const current = sessionRef.current
    if (!current) throw new ApiError('Sua sessão terminou. Entre novamente.', 401)
    try {
      return await apiRequest<T>(path, { ...options, token: current.accessToken })
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error
      const next = await refreshSession(current)
      return apiRequest<T>(path, { ...options, token: next.accessToken })
    }
  }, [refreshSession])

  const openStream = useCallback(async (path: string, options: RequestInit = {}): Promise<Response> => {
    const current = sessionRef.current
    if (!current) throw new ApiError('Sua sessão terminou. Entre novamente.', 401)

    const response = await apiStream(path, { ...options, token: current.accessToken })
    if (response.status !== 401) return response
    await response.body?.cancel().catch(() => undefined)

    const next = await refreshSession(current)
    return apiStream(path, { ...options, token: next.accessToken })
  }, [refreshSession])

  const loadCompanies = useCallback(() => request<AvailableCompany[]>('/auth/companies'), [request])

  const updateCurrentRole = useCallback((role: CompanyRole) => {
    const current = sessionRef.current
    if (current) persistSession({ ...current, role })
  }, [persistSession])

  const updateCurrentCompanyName = useCallback((name: string) => {
    const current = sessionRef.current
    if (current) persistSession({ ...current, companyName: name })
  }, [persistSession])

  const login = useCallback(async (loginName: string, password: string) => {
    const response = await apiRequest<LoginResponse>('/auth/login', {
      method: 'POST', body: jsonBody({ login: loginName.trim(), password }),
    })
    const companies = await apiRequest<AvailableCompany[]>('/auth/companies', { token: response.accessToken })
    persistSession({
      login: response.login,
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
      companyId: response.companyId,
      companyName: response.companyName,
      role: roleFromCompanies(companies, response.companyId),
      expiration: response.expiration,
    })
  }, [persistSession])

  const switchCompany = useCallback(async (companyId: number) => {
    const current = sessionRef.current
    if (!current) throw new ApiError('Sua sessão terminou. Entre novamente.', 401)
    const switched = await request<SwitchCompanyResponse>('/auth/switch-company', {
      method: 'POST', body: jsonBody({ companyId }),
    })
    const companies = await apiRequest<AvailableCompany[]>('/auth/companies', { token: switched.accessToken })
    persistSession({
      ...current,
      accessToken: switched.accessToken,
      companyId: switched.companyId,
      companyName: switched.companyName,
      expiration: switched.expiration,
      role: roleFromCompanies(companies, switched.companyId),
    })
  }, [persistSession, request])

  const logout = useCallback(async () => {
    const current = sessionRef.current
    if (current) {
      try {
        await apiRequest<void>('/auth/logout', {
          method: 'POST', body: jsonBody({ refreshToken: current.refreshToken }), token: current.accessToken,
        })
      } catch { /* Encerrar localmente mesmo se o servidor estiver indisponível. */ }
    }
    clearSession()
  }, [clearSession])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await request<void>('/auth/change-password', {
      method: 'POST', body: jsonBody({ currentPassword, newPassword }),
    })
    clearSession()
  }, [clearSession, request])

  return <AuthContext.Provider value={{ session, login, logout, request, openStream, loadCompanies, switchCompany, updateCurrentCompanyName, updateCurrentRole, changePassword }}>{children}</AuthContext.Provider>
}
