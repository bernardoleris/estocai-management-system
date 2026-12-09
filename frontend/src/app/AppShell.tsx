import { memo, startTransition, ViewTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, type PropsWithChildren } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/http'
import type { AvailableCompany, Sale, StockNotification } from '../api/contracts'
import { useAuth } from '../auth/useAuth'
import { applyPreferences, clearAppliedPreferences, readPreferences } from '../features/account/preferences'
import { NewSaleDialog } from '../features/sales/components/NewSaleDialog'
import { Dialog, DialogConfirmationIcon, DialogFooter } from '../shared/ui/Dialog'
import { ThemedSelect } from '../shared/ui/ThemedSelect'
import './notifications.css'

const notificationDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

type NavIconName = 'overview' | 'analytics' | 'products' | 'catalog' | 'sales' | 'movements' | 'alerts' | 'clients' | 'suppliers'

async function consumeNotificationStream(response: Response, signal: AbortSignal, onNotification: () => void) {
  if (!response.body) throw new Error('Notification stream response has no body.')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  const dispatchBlock = (block: string) => {
    let eventName = 'message'
    for (const line of block.split('\n')) {
      if (!line || line.startsWith(':')) continue
      const separator = line.indexOf(':')
      const field = separator < 0 ? line : line.slice(0, separator)
      const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '')
      if (field === 'event') eventName = value
    }
    if (eventName === 'notification') onNotification()
  }

  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        dispatchBlock(buffer.slice(0, boundary))
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf('\n\n')
      }
    }
    buffer += decoder.decode()
    if (buffer.trim()) dispatchBlock(buffer.replace(/\r\n/g, '\n'))
  } finally {
    reader.releaseLock()
  }
}

function waitToReconnect(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const finish = () => {
      window.clearTimeout(timeoutId)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const timeoutId = window.setTimeout(finish, delay)
    signal.addEventListener('abort', finish, { once: true })
    if (signal.aborted) finish()
  })
}

function NavIcon({ name }: { name: NavIconName }) {
  return <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {name === 'overview' && <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>}
    {name === 'analytics' && <><path d="M4 19.5h16" /><path d="M7 16V11m5 5V5m5 11V8" /><path d="m5.5 8.5 5-3 5 2 3-3" /></>}
    {name === 'products' && <><path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9L12 3Z" /><path d="m3.8 7.7 8.2 4.5 8.2-4.5M12 12.2V21" /></>}
    {name === 'catalog' && <><path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z" /><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5" /></>}
    {name === 'sales' && <><path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2v-17Z" /><path d="M9 8h6M9 12h6M9 16h3" /></>}
    {name === 'movements' && <><path d="M7 4v15m0 0-4-4m4 4 4-4M17 20V5m0 0-4 4m4-4 4 4" /></>}
    {name === 'alerts' && <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>}
    {name === 'clients' && <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20M16 5.2a3.2 3.2 0 0 1 0 6.2m1.2 3a5 5 0 0 1 3.3 4.7V20" /></>}
    {name === 'suppliers' && <><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z" /><circle cx="7" cy="18" r="1.8" /><circle cx="18" cy="18" r="1.8" /></>}
  </svg>
}

const GlobalOperationActions = memo(function GlobalOperationActions({ onNewSale, onNewMovement }: {
  onNewSale: () => void
  onNewMovement: () => void
}) {
  return <nav className="global-operation-actions" aria-label="Ações frequentes">
    <button className="global-sale-button" type="button" onClick={onNewSale}><span aria-hidden="true">＋</span> Nova venda</button>
    <button className="global-movement-action" type="button" onClick={onNewMovement}>Nova movimentação</button>
  </nav>
})

export function AppShell({ children }: PropsWithChildren) {
  const { session, logout, loadCompanies, switchCompany, request, openStream } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [saleOpen, setSaleOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [saleToResume, setSaleToResume] = useState<Sale | null>(null)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [companies, setCompanies] = useState<AvailableCompany[]>([])
  const [companyError, setCompanyError] = useState('')
  const [switching, setSwitching] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notificationsClosing, setNotificationsClosing] = useState(false)
  const [unreadAlerts, setUnreadAlerts] = useState(0)
  const [unreadAlertItems, setUnreadAlertItems] = useState<StockNotification[]>([])
  const [recentAlertIds, setRecentAlertIds] = useState<number[]>([])
  const [notificationsLoading, setNotificationsLoading] = useState(true)
  const [notificationError, setNotificationError] = useState('')
  const [busyAlertId, setBusyAlertId] = useState<number | null>(null)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [profileMenuClosing, setProfileMenuClosing] = useState(false)
  const notificationAnchorRef = useRef<HTMLDivElement>(null)
  const notificationButtonRef = useRef<HTMLButtonElement>(null)
  const notificationPopoverRef = useRef<HTMLElement>(null)
  const mobileNavToggleRef = useRef<HTMLButtonElement>(null)
  const profileAnchorRef = useRef<HTMLDivElement>(null)
  const notificationCloseTimeoutRef = useRef<number | null>(null)
  const profileMenuCloseTimeoutRef = useRef<number | null>(null)
  const alertHighlightTimeoutRef = useRef<number | null>(null)
  const lastPathnameRef = useRef(location.pathname)
  const locationRef = useRef(location)
  const navigateRef = useRef(navigate)

  useLayoutEffect(() => {
    locationRef.current = location
    navigateRef.current = navigate
  }, [location, navigate])

  const openNewSale = useCallback(() => setSaleOpen(true), [])
  const openNewMovement = useCallback(() => {
    const currentLocation = locationRef.current
    const searchParams = new URLSearchParams(currentLocation.pathname === '/stock-movements' ? currentLocation.search : '')
    searchParams.set('new', '1')
    navigateRef.current(`/stock-movements?${searchParams.toString()}`)
  }, [])

  useEffect(() => {
    if (lastPathnameRef.current === location.pathname) return
    lastPathnameRef.current = location.pathname
    if (mobileNavOpen && window.matchMedia('(max-width: 760px)').matches) {
      window.requestAnimationFrame(() => document.getElementById('main-content')?.focus())
    }
    setMobileNavOpen(false)
  }, [location.pathname, mobileNavOpen])

  useEffect(() => {
    if (!mobileNavOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMobileNavOpen(false)
      window.requestAnimationFrame(() => mobileNavToggleRef.current?.focus())
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [mobileNavOpen])

  const openNotifications = useCallback(() => {
    if (notificationCloseTimeoutRef.current !== null) {
      window.clearTimeout(notificationCloseTimeoutRef.current)
      notificationCloseTimeoutRef.current = null
    }
    setNotificationsClosing(false)
    setNotificationsOpen(true)
  }, [])

  const closeNotifications = useCallback((restoreFocus = false) => {
    if (notificationCloseTimeoutRef.current !== null) window.clearTimeout(notificationCloseTimeoutRef.current)
    setNotificationsOpen(false)
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reducedMotion === 'true'
    const exitDelay = prefersReducedMotion ? 0 : 150
    setNotificationsClosing(exitDelay > 0)
    notificationCloseTimeoutRef.current = window.setTimeout(() => {
      setNotificationsClosing(false)
      notificationCloseTimeoutRef.current = null
    }, exitDelay)
    if (restoreFocus) window.requestAnimationFrame(() => notificationButtonRef.current?.focus())
  }, [])

  const toggleNotifications = useCallback(() => {
    if (notificationsOpen) closeNotifications()
    else openNotifications()
  }, [closeNotifications, notificationsOpen, openNotifications])

  useLayoutEffect(() => {
    if (!notificationsOpen || !window.matchMedia('(max-width: 760px)').matches) return

    const updatePopoverPosition = () => {
      const button = notificationButtonRef.current
      const popover = notificationPopoverRef.current
      if (!button || !popover) return
      popover.style.setProperty('--notification-popover-top', `${Math.round(button.getBoundingClientRect().bottom + 8)}px`)
    }

    updatePopoverPosition()
    window.addEventListener('resize', updatePopoverPosition)
    window.addEventListener('scroll', updatePopoverPosition, true)
    return () => {
      window.removeEventListener('resize', updatePopoverPosition)
      window.removeEventListener('scroll', updatePopoverPosition, true)
    }
  }, [mobileNavOpen, notificationsOpen])

  const openProfileMenu = useCallback(() => {
    if (profileMenuCloseTimeoutRef.current !== null) window.clearTimeout(profileMenuCloseTimeoutRef.current)
    profileMenuCloseTimeoutRef.current = null
    setProfileMenuClosing(false)
    setProfileMenuOpen(true)
  }, [])

  const closeProfileMenu = useCallback((restoreFocus = false) => {
    if (profileMenuCloseTimeoutRef.current !== null) window.clearTimeout(profileMenuCloseTimeoutRef.current)
    setProfileMenuOpen(false)
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reducedMotion === 'true'
    const exitDelay = prefersReducedMotion ? 0 : 110
    setProfileMenuClosing(exitDelay > 0)
    profileMenuCloseTimeoutRef.current = window.setTimeout(() => {
      setProfileMenuClosing(false)
      profileMenuCloseTimeoutRef.current = null
    }, exitDelay)
    if (restoreFocus) window.requestAnimationFrame(() => profileAnchorRef.current?.querySelector<HTMLButtonElement>('.profile-trigger')?.focus())
  }, [])

  useEffect(() => () => {
    if (notificationCloseTimeoutRef.current !== null) window.clearTimeout(notificationCloseTimeoutRef.current)
    if (profileMenuCloseTimeoutRef.current !== null) window.clearTimeout(profileMenuCloseTimeoutRef.current)
    if (alertHighlightTimeoutRef.current !== null) window.clearTimeout(alertHighlightTimeoutRef.current)
  }, [])

  useEffect(() => {
    let active = true
    loadCompanies().then((items) => { if (active) setCompanies(items) }).catch(() => undefined)
    return () => { active = false }
  }, [loadCompanies])

  useLayoutEffect(() => {
    if (!session) return
    applyPreferences(readPreferences(session.login))
    return clearAppliedPreferences
  }, [session])

  useEffect(() => {
    let active = true
    let knownAlertIds: Set<number> | null = null
    const refreshAlerts = async () => {
      try {
        const items = await request<StockNotification[]>('/notifications/unread')
        if (!active) return
        const newAlerts = knownAlertIds === null ? [] : items.filter((item) => !knownAlertIds?.has(item.id))
        const shouldOpen = knownAlertIds === null ? items.length > 0 : newAlerts.length > 0
        knownAlertIds = new Set(items.map((item) => item.id))
        setUnreadAlertItems([...items].sort((first, second) => new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()))
        setUnreadAlerts(items.length)
        setNotificationError('')
        if (newAlerts.length) {
          setRecentAlertIds(newAlerts.map((item) => item.id))
          if (alertHighlightTimeoutRef.current !== null) window.clearTimeout(alertHighlightTimeoutRef.current)
          alertHighlightTimeoutRef.current = window.setTimeout(() => {
            setRecentAlertIds([])
            alertHighlightTimeoutRef.current = null
          }, 1800)
        }
        if (shouldOpen) openNotifications()
      } catch {
        if (active) {
          setNotificationError('Não foi possível carregar os alertas.')
        }
      } finally {
        if (active) setNotificationsLoading(false)
      }
    }
    void refreshAlerts()
    const controller = new AbortController()
    let reconnectAttempt = 0
    const reconnect = async () => {
      while (active && !controller.signal.aborted) {
        const connectedAt = Date.now()
        try {
          const response = await openStream('/notifications/stream', { signal: controller.signal })
          if (!response.ok) {
            await response.body?.cancel()
            throw new ApiError('Notification stream connection failed.', response.status)
          }
          await refreshAlerts()
          await consumeNotificationStream(response, controller.signal, () => { void refreshAlerts() })
        } catch {
          if (!active || controller.signal.aborted) return
          if (Date.now() - connectedAt > 30_000) reconnectAttempt = 0
          const delay = Math.min(1_000 * (2 ** reconnectAttempt), 15_000)
          reconnectAttempt = Math.min(reconnectAttempt + 1, 4)
          await waitToReconnect(delay, controller.signal)
        }
      }
    }
    void reconnect()

    const onAlertsChanged = () => { void refreshAlerts() }
    window.addEventListener('estocai:alerts-changed', onAlertsChanged)
    return () => {
      active = false
      controller.abort()
      window.removeEventListener('estocai:alerts-changed', onAlertsChanged)
    }
  }, [openNotifications, openStream, request, session?.accessToken, session?.companyId])

  useEffect(() => {
    if (!notificationsOpen) return
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !notificationAnchorRef.current?.contains(event.target)) closeNotifications()
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeNotifications(true)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [closeNotifications, notificationsOpen])

  useEffect(() => {
    if (!profileMenuOpen) return
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !profileAnchorRef.current?.contains(event.target)) closeProfileMenu()
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closeProfileMenu(true)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [closeProfileMenu, profileMenuOpen])

  useEffect(() => {
    const openSale = () => { setSaleToResume(null); setSaleOpen(true) }
    const resumeSale = (event: Event) => {
      const sale = (event as CustomEvent<Sale>).detail
      if (sale?.status !== 'PENDING') return
      setSaleToResume(sale)
      setSaleOpen(true)
    }
    window.addEventListener('estocai:open-sale', openSale)
    window.addEventListener('estocai:resume-sale', resumeSale)
    return () => { window.removeEventListener('estocai:open-sale', openSale); window.removeEventListener('estocai:resume-sale', resumeSale) }
  }, [])

  async function onCompanyChange(companyId: number) {
    if (companyId === session?.companyId) return
    setCompanyError('')
    setNotificationsLoading(true)
    setUnreadAlertItems([])
    setUnreadAlerts(0)
    setNotificationError('')
    closeProfileMenu()
    setSwitching(true)
    try {
      await switchCompany(companyId)
      navigate('/', { replace: true })
    } catch (error) {
      setCompanyError(error instanceof ApiError ? error.message : 'Não foi possível trocar de empresa.')
    } finally {
      setSwitching(false)
    }
  }

  async function onLogout() {
    setLoggingOut(true)
    await logout()
    setLoggingOut(false)
    setLogoutConfirmOpen(false)
    navigate('/login', { replace: true })
  }

  const roleLabel = session?.role === 'COMPANY_OWNER' ? 'Proprietário' : session?.role === 'ADMIN' ? 'Administrador' : 'Operador'
  const companyOptions = companies.map((company) => ({ value: String(company.companyId), label: company.companyId === session?.companyId ? session.companyName : company.companyName }))

  async function markAlertRead(alert: StockNotification) {
    setBusyAlertId(alert.id)
    setNotificationError('')
    try {
      await request<StockNotification>(`/notifications/${alert.id}/read`, { method: 'PATCH' })
      setUnreadAlertItems((items) => items.filter((item) => item.id !== alert.id))
      setUnreadAlerts((count) => Math.max(0, count - 1))
      window.dispatchEvent(new Event('estocai:alerts-changed'))
    } catch (error) {
      setNotificationError(error instanceof ApiError ? error.message : 'Não foi possível marcar o alerta como lido.')
    } finally {
      setBusyAlertId(null)
    }
  }

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">{"Pular para o conte\u00fado"}</a>
      <aside className={`sidebar${mobileNavOpen ? ' sidebar-navigation-open' : ''}`}>
        <NavLink className="brand" to="/" aria-label="Estocaí, início">
          <span className="brand-mark" aria-hidden="true">e</span><span>estocaí</span>
        </NavLink>
        <label className="company-switcher-label" htmlFor="company-switcher">Empresa ativa</label>
        <button ref={mobileNavToggleRef} className="mobile-nav-toggle" type="button" aria-label={mobileNavOpen ? 'Fechar navega\u00e7\u00e3o' : 'Abrir navega\u00e7\u00e3o'} aria-expanded={mobileNavOpen} aria-controls="sidebar-navigation" onClick={() => setMobileNavOpen((open) => !open)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={mobileNavOpen ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
        </button>
        <ThemedSelect id="company-switcher" className="company-switcher" label="Empresa ativa" value={String(session?.companyId ?? '')} disabled={switching || companies.length < 2} onChange={(value) => void onCompanyChange(Number(value))} options={companies.length === 0 ? [{ value: String(session?.companyId ?? ''), label: session?.companyName ?? '' }] : companyOptions} />
        {companyError && <p className="switch-error" role="alert">{companyError}</p>}
        <nav id="sidebar-navigation" className="sidebar-navigation" aria-label="Navegação principal">
          <div className="nav-group">
            <div className="nav-caption">OPERAÇÃO</div>
            {session?.role !== 'OPERATOR' && <NavLink className="nav-link" to="/overview"><NavIcon name="overview" /> Visão geral</NavLink>}
            {session?.role !== 'OPERATOR' && <NavLink className="nav-link" to="/analytics"><NavIcon name="analytics" /> Análises</NavLink>}
            <NavLink className="nav-link" to="/sales"><NavIcon name="sales" /> Vendas</NavLink>
            <NavLink className="nav-link" to="/products"><NavIcon name="products" /> Produtos</NavLink>
            <NavLink className="nav-link" to="/stock-movements"><NavIcon name="movements" /> Movimentações</NavLink>
            <NavLink className="nav-link" to="/alerts"><NavIcon name="alerts" /> Alertas</NavLink>
          </div>
          <div className="nav-group">
            <div className="nav-caption">CADASTROS</div>
            <NavLink className="nav-link" to="/clients"><NavIcon name="clients" /> Clientes</NavLink>
            {session?.role !== 'OPERATOR' && <NavLink className="nav-link" to="/suppliers"><NavIcon name="suppliers" /> Fornecedores</NavLink>}
            {session?.role !== 'OPERATOR' && <NavLink className="nav-link" to="/catalog-data"><NavIcon name="catalog" /> Categorias e marcas</NavLink>}
          </div>
        </nav>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark">e</span> estocaí</div>
          <div className="topbar-company">{session?.companyName}</div>
          <div className="notification-anchor" ref={notificationAnchorRef}>
            <button ref={notificationButtonRef} className={`notification-button${recentAlertIds.length ? ' notification-button-new' : ''}`} aria-label={`Alertas${unreadAlerts ? `, ${unreadAlerts} não lidos` : ''}`} aria-expanded={notificationsOpen} aria-controls="notification-popover" onClick={toggleNotifications}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                <path d="M10 21h4" />
              </svg>
              {unreadAlerts > 0 && <i aria-label={`${unreadAlerts} alertas não lidos`} />}
            </button>
            {(notificationsOpen || notificationsClosing) && <section ref={notificationPopoverRef} id="notification-popover" className={`notification-popover${notificationsClosing ? ' notification-popover-closing' : ''}`} aria-label="Central de alertas" aria-live="polite" aria-hidden={notificationsClosing}>
              <div className="notification-popover-header">
                <strong>Alertas de estoque</strong>
                <button className="icon-button" aria-label="Fechar alertas" onClick={() => closeNotifications(true)}>×</button>
              </div>
              {notificationError && <p className="notification-error" role="alert">{notificationError}</p>}
              {notificationsLoading ? <p role="status">Carregando alertas…</p> : unreadAlertItems.length ? <>
                <p className="notification-summary">{unreadAlerts} {unreadAlerts === 1 ? 'alerta não lido' : 'alertas não lidos'}</p>
                <ul className="notification-list">
                  {unreadAlertItems.slice(0, 5).map((alert) => <li className={recentAlertIds.includes(alert.id) ? 'notification-item-new' : undefined} key={alert.id}>
                    <div className="notification-item-heading"><strong>{alert.productName}</strong><span className={alert.type === 'OUT_OF_STOCK' ? 'notification-kind notification-kind-empty' : 'notification-kind'}>{alert.type === 'OUT_OF_STOCK' ? 'Sem estoque' : 'Estoque baixo'}</span></div>
                    <p>{alert.message}</p>
                    <small>{alert.type === 'OUT_OF_STOCK' ? 'Estoque zerado' : `${alert.quantityAtTrigger} un. no estoque (limite: ${alert.minimumQuantity} un.)`} · {notificationDate.format(new Date(alert.createdAt))}</small>
                    <button className="notification-mark-read" disabled={busyAlertId === alert.id} onClick={() => void markAlertRead(alert)}>{busyAlertId === alert.id ? 'Salvando…' : 'Marcar como lido'}</button>
                  </li>)}
                </ul>
                {unreadAlerts > 5 && <small className="notification-more">Mais {unreadAlerts - 5} alertas não lidos</small>}
              </> : <p>Não há alertas não lidos.</p>}
              <button className="notification-link" onClick={() => { closeNotifications(); navigate('/alerts') }}>Abrir central de alertas</button>
            </section>}
          </div>
          <div className="profile-anchor" ref={profileAnchorRef}>
            <button className="profile-trigger" type="button" aria-label={`Conta de ${session?.login ?? 'usuário'}`} aria-expanded={profileMenuOpen} aria-controls="profile-menu" onClick={() => profileMenuOpen ? closeProfileMenu() : openProfileMenu()}>
              <span className="profile-avatar" aria-hidden="true">{session?.login.slice(0, 1).toLocaleUpperCase('pt-BR')}</span>
              <span className="profile-chevron" aria-hidden="true">⌄</span>
            </button>
            {(profileMenuOpen || profileMenuClosing) && <section className={`profile-menu${profileMenuClosing ? ' profile-menu-closing' : ''}`} id="profile-menu" aria-label="Menu da conta" aria-hidden={profileMenuClosing}>
              <div className="profile-menu-heading">
                <span className="profile-avatar" aria-hidden="true">{session?.login.slice(0, 1).toLocaleUpperCase('pt-BR')}</span>
                <span><strong>{session?.login}</strong><small>{roleLabel} · {session?.companyName}</small></span>
              </div>
              <NavLink className="profile-menu-link" to="/account/profile" onClick={() => closeProfileMenu()}>
                <strong>Minha conta</strong><small>Perfil, segurança e acessibilidade</small>
              </NavLink>
              {session?.role === 'COMPANY_OWNER' && <>
                <NavLink className="profile-menu-link" to="/company-settings" onClick={() => closeProfileMenu()}>
                  <strong>Configurações da empresa</strong><small>Dados da empresa ativa</small>
                </NavLink>
                <NavLink className="profile-menu-link" to="/members" onClick={() => closeProfileMenu()}>
                  <strong>Membros e acessos</strong><small>Equipe e permissões</small>
                </NavLink>
              </>}
              <button className="profile-menu-logout" type="button" onClick={() => { closeProfileMenu(); setLogoutConfirmOpen(true) }}>Sair da conta</button>
            </section>}
          </div>
        </header>
        <div className="page-content" id="main-content" tabIndex={-1}><ViewTransition default="none" update="page-change"><div className="route-view">{children}</div></ViewTransition></div>
      </main>
      <GlobalOperationActions onNewSale={openNewSale} onNewMovement={openNewMovement} />
      {saleOpen && <NewSaleDialog saleToResume={saleToResume} onClose={() => startTransition(() => { setSaleOpen(false); setSaleToResume(null) })} onCompleted={() => { startTransition(() => { setSaleOpen(false); setSaleToResume(null) }); window.dispatchEvent(new Event('estocai:sale-created')); if (location.pathname !== '/sales') navigate('/sales') }} />}
      {logoutConfirmOpen && <Dialog labelledBy="logout-confirm-title" describedBy="logout-confirm-description" role="alertdialog" variant="confirmation" closeOnBackdrop={!loggingOut} closeOnEscape={!loggingOut} onClose={() => setLogoutConfirmOpen(false)}>
        <DialogConfirmationIcon>↪</DialogConfirmationIcon>
        <h2 id="logout-confirm-title">Sair da conta?</h2>
        <p id="logout-confirm-description">Sua sessão será encerrada. Você poderá entrar novamente quando quiser.</p>
        <DialogFooter>
          <button className="button-secondary" type="button" disabled={loggingOut} onClick={() => setLogoutConfirmOpen(false)}>Continuar conectado</button>
          <button className="button-primary logout-confirm-button" type="button" disabled={loggingOut} onClick={() => void onLogout()}>{loggingOut ? 'Saindo…' : 'Sair da conta'}</button>
        </DialogFooter>
      </Dialog>}
    </div>
  )
}
