import { startTransition, useEffect, useState, type FormEvent } from 'react'
import { ApiError, jsonBody } from '../../api/http'
import type { AlertAssignee, AlertRequest, AlertType, Page, Product, StockAlert } from '../../api/contracts'
import { useAuth } from '../../auth/useAuth'
import { Dialog, DialogConfirmationIcon, DialogFooter, DialogHeader } from '../../shared/ui/Dialog'
import { ThemedSelect } from '../../shared/ui/ThemedSelect'
import styles from '../inventory/operations.module.css'

const createdDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
type AlertView = 'active' | 'all'

export function AlertsPage() {
  const { request, session } = useAuth()
  const [view, setView] = useState<AlertView>('active')
  const [alerts, setAlerts] = useState<StockAlert[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const [form, setForm] = useState<StockAlert | null | undefined>(undefined)
  const [deactivate, setDeactivate] = useState<StockAlert | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const path = view === 'active' ? '/alerts/active' : '/alerts'
    request<StockAlert[]>(path).then((data) => { if (active) setAlerts(data) })
      .catch((reason: unknown) => { if (active) setError(reason instanceof ApiError ? reason.message : 'Não foi possível carregar os alertas.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [request, reload, session?.companyId, view])

  async function deactivateAlert() {
    if (!deactivate) return
    setBusyId(deactivate.id)
    setError('')
    try {
      await request<void>(`/alerts/${deactivate.id}`, { method: 'DELETE' })
      setNotice('Alerta desativado.')
      setDeactivate(null)
      setReload((value) => value + 1)
      window.dispatchEvent(new Event('estocai:alerts-changed'))
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Não foi possível desativar o alerta.')
    } finally {
      setBusyId(null)
    }
  }

  return <section className={`page-section ${styles.featureScope}`}>
    <header className="page-heading operations-heading">
      <div><span className="eyebrow">ACOMPANHAMENTO</span><h1>Alertas de estoque</h1><p>Gerencie regras de estoque para os produtos de {session?.companyName}.</p></div>
      <button className="button-primary" onClick={() => setForm(null)}>＋ Novo alerta</button>
    </header>
    {notice && <div className="operations-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Fechar aviso">×</button></div>}
    {error && <div className="form-alert" role="alert">{error}<button type="button" onClick={() => { setError(''); setReload((value) => value + 1) }}>Tentar novamente</button></div>}
    <section className="data-card">
      <div className="data-card-header operations-card-header">
        <div><h2>Regras configuradas</h2><p>As notificações geradas por estas regras são lidas por usuário.</p></div>
        <div className="alert-view-tabs" role="tablist" aria-label="Filtrar regras">
          <button role="tab" aria-selected={view === 'active'} className={view === 'active' ? 'selected' : ''} onClick={() => setView('active')}>Ativas</button>
          <button role="tab" aria-selected={view === 'all'} className={view === 'all' ? 'selected' : ''} onClick={() => setView('all')}>Todas</button>
        </div>
      </div>
      {loading ? <div className="operations-state" role="status">Carregando regras…</div> : alerts.length ? <div className="alert-list">
        {alerts.map((alert) => <article className={`alert-row ${!alert.active ? 'alert-inactive' : ''}`} key={alert.id}>
          <span className={`alert-symbol ${alert.type === 'OUT_OF_STOCK' ? 'alert-symbol-empty' : ''}`} aria-hidden="true">{alert.type === 'OUT_OF_STOCK' ? '!' : '↘'}</span>
          <div className="alert-main">
            <div className="alert-title-line"><h3>{alert.productName}</h3><span className={`alert-kind ${alert.type === 'OUT_OF_STOCK' ? 'alert-kind-empty' : ''}`}>{alert.type === 'OUT_OF_STOCK' ? 'Fora de estoque' : 'Estoque baixo'}</span>{!alert.active && <span className="alert-disabled-tag">Desativado</span>}</div>
            <p>{alert.message}</p>
            <small>Limite de {alert.minimumQuantity} un. · {alert.assignedAdminName ? `Responsável: ${alert.assignedAdminName}` : 'Toda a equipe'} · Criado por {alert.createdByAdminName || alert.createdByAdminLogin || 'membro da empresa'} · {createdDate.format(new Date(alert.createdAt))}</small>
          </div>
          <div className="alert-actions">
            {alert.active && <button className="text-action text-action-muted" onClick={() => setForm(alert)}>Editar</button>}
            {alert.active && <button className="text-action text-action-danger" onClick={() => setDeactivate(alert)}>Desativar</button>}
          </div>
        </article>)}
      </div> : <div className="operations-state"><span className="operations-empty-icon">⌁</span><h3>Nenhum alerta encontrado</h3><p>Crie uma regra para acompanhar o nível de estoque de um produto.</p>{view === 'all' && <button className="button-secondary" onClick={() => setForm(null)}>Criar alerta</button>}</div>}
    </section>
    {form !== undefined && <AlertForm alert={form} onClose={() => setForm(undefined)} onSaved={(message) => { startTransition(() => { setForm(undefined); setNotice(message); setReload((value) => value + 1) }); window.dispatchEvent(new Event('estocai:alerts-changed')) }} />}
    {deactivate && <Dialog labelledBy="alert-deactivate-title" role="alertdialog" variant="confirmation" closeOnBackdrop={false} onClose={() => setDeactivate(null)}><DialogConfirmationIcon>!</DialogConfirmationIcon><h2 id="alert-deactivate-title">Desativar regra?</h2><p>A regra de <strong>{deactivate.productName}</strong> deixará de gerar novas notificações. As notificações existentes continuarão no histórico.</p><DialogFooter><button className="button-secondary" disabled={busyId === deactivate.id} onClick={() => setDeactivate(null)}>Cancelar</button><button className="button-primary button-danger movement-delete-button" disabled={busyId === deactivate.id} onClick={() => void deactivateAlert()}>{busyId === deactivate.id ? 'Desativando…' : 'Desativar regra'}</button></DialogFooter></Dialog>}
  </section>
}

function AlertForm({ alert, onClose, onSaved }: { alert: StockAlert | null; onClose: () => void; onSaved: (message: string) => void }) {
  const { request, session } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [productsCompanyId, setProductsCompanyId] = useState<number | null>(null)
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [assignees, setAssignees] = useState<AlertAssignee[]>([])
  const [assignedAdminId, setAssignedAdminId] = useState(String(alert?.assignedAdminId ?? ''))
  const [productId, setProductId] = useState(alert ? String(alert.productId) : '')
  const [type, setType] = useState<AlertType>(alert?.type ?? 'LOW_STOCK')
  const [minimumQuantity, setMinimumQuantity] = useState(String(alert?.minimumQuantity ?? 5))
  const [message, setMessage] = useState(alert?.message ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const productListLoading = loadingProducts || productsCompanyId !== session?.companyId
  const canAssign = session?.role === 'COMPANY_OWNER' || session?.role === 'ADMIN'

  useEffect(() => {
    let active = true
    request<Page<Product>>('/products/active?page=0&size=100&sort=name,asc').then(async (first) => {
      const pages = await Promise.all(Array.from({ length: Math.max(first.totalPages - 1, 0) }, (_, index) => request<Page<Product>>(`/products/active?page=${index + 1}&size=100&sort=name,asc`)))
      if (active) setProducts([...first.content, ...pages.flatMap((page) => page.content)])
    }).catch((reason: unknown) => { if (active) { setProducts([]); setLoadError(reason instanceof ApiError ? reason.message : 'Não foi possível carregar os produtos.') } }).finally(() => {
      if (!active) return
      setProductsCompanyId(session?.companyId ?? null)
      setLoadingProducts(false)
    })
    return () => { active = false }
  }, [request, session?.companyId])

  useEffect(() => {
    if (!canAssign) return
    let active = true
    request<AlertAssignee[]>('/alerts/assignees').then((data) => { if (active) setAssignees(data) })
      .catch((reason: unknown) => { if (active) setLoadError((current) => current || (reason instanceof ApiError ? reason.message : 'Não foi possível carregar os responsáveis.')) })
    return () => { active = false }
  }, [canAssign, request, session?.companyId])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const payload: AlertRequest = {
      productId: Number(productId),
      assignedAdminId: canAssign ? (assignedAdminId ? Number(assignedAdminId) : null) : (alert?.assignedAdminId ?? null),
      type,
      minimumQuantity: Number(minimumQuantity),
      message: message.trim(),
    }
    setSaving(true)
    try {
      await request<StockAlert>(alert ? `/alerts/${alert.id}` : '/alerts', { method: alert ? 'PUT' : 'POST', body: jsonBody(payload) })
      onSaved(alert ? 'Regra de alerta atualizada.' : 'Regra de alerta criada.')
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Não foi possível salvar a regra de alerta.')
    } finally {
      setSaving(false)
    }
  }

  const assigneeOptions = [{ value: '', label: 'Toda a equipe' }, ...assignees.map((assignee) => ({ value: String(assignee.id), label: `${assignee.name} · ${assignee.login}` }))]

  return <Dialog labelledBy="alert-form-title" className="movement-form-dialog" onClose={onClose} closeOnEscape={!saving} closeOnBackdrop={!saving}>
    <DialogHeader><div><span className="eyebrow">ALERTAS DE ESTOQUE</span><h2 id="alert-form-title">{alert ? 'Editar regra' : 'Nova regra'}</h2><p>Escolha quando a equipe deve ser notificada.</p></div><button className="icon-button" aria-label="Fechar formulário" onClick={onClose}>×</button></DialogHeader>
    <form className="product-form" onSubmit={(event) => void submit(event)}>
      {error && <div className="form-alert" role="alert">{error}</div>}
      {loadError && <div className="form-alert" role="alert">{loadError}</div>}
      {productListLoading && <div className="product-form-message" role="status">Carregando produtos…</div>}
      <div className="product-form-grid">
        <label className="product-form-wide">Produto<select required value={productId} onChange={(event) => setProductId(event.target.value)} disabled={productListLoading || (!products.length && !alert)}><option value="">{loadError ? 'Falha ao carregar produtos' : productListLoading ? 'Carregando produtos…' : !products.length && !alert ? 'Nenhum produto ativo disponível' : 'Selecione um produto'}</option>{alert && !products.some((product) => product.id === alert.productId) && <option value={alert.productId}>{alert.productName} · produto inativo</option>}{products.map((product) => <option value={product.id} key={product.id}>{product.name} · {product.quantity} un. em estoque</option>)}</select></label>
        <label>Tipo de alerta<ThemedSelect className="movement-form-select" label="Tipo de alerta" value={type} onChange={(value) => setType(value as AlertType)} options={[{ value: 'LOW_STOCK', label: 'Estoque baixo' }, { value: 'OUT_OF_STOCK', label: 'Fora de estoque' }]} /></label>
        <label>Quantidade mínima<input type="number" min="1" step="1" required value={minimumQuantity} onChange={(event) => setMinimumQuantity(event.target.value)} /><small className="field-hint">O limite precisa ser maior que zero.</small></label>
        {canAssign && <label className="product-form-wide">Responsável pelas notificações<ThemedSelect className="movement-form-select" label="Responsável pelas notificações" value={assignedAdminId} onChange={setAssignedAdminId} options={assigneeOptions} /></label>}
        <label className="product-form-wide">Mensagem<textarea required maxLength={255} rows={3} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ex.: Repor antes do próximo pedido" /></label>
      </div>
      <DialogFooter><button className="button-secondary" type="button" onClick={onClose} disabled={saving}>Cancelar</button><button className="button-primary" type="submit" disabled={saving || productListLoading || (!products.length && !alert)}>{saving ? 'Salvando…' : alert ? 'Salvar alterações' : 'Criar regra'}</button></DialogFooter>
    </form>
  </Dialog>
}
