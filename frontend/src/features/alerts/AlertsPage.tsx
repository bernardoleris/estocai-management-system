import { startTransition, useEffect, useState, type FormEvent } from 'react'
import { ApiError, jsonBody } from '../../api/http'
import type { AlertAssignee, AlertRequest, AlertType, Product, StockAlert } from '../../api/contracts'
import { useAuth } from '../../auth/useAuth'
import { formatShortDateTime } from '../../shared/formatters'
import { Dialog, DialogConfirmationIcon, DialogFooter, DialogHeader } from '../../shared/ui/Dialog'
import { ThemedSelect } from '../../shared/ui/ThemedSelect'
import { useApiResource } from '../../shared/useApiResource'
import { fetchAllPages } from '../../shared/fetchAllPages'
import styles from '../inventory/operations.module.css'

type AlertView = 'active' | 'all'

export function AlertsPage() {
  const { request, session } = useAuth()
  const [view, setView] = useState<AlertView>('active')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState<StockAlert | null | undefined>(undefined)
  const [deactivate, setDeactivate] = useState<StockAlert | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const alertPath = view === 'active' ? '/alerts/active' : '/alerts'
  const { data: loadedAlerts, error: loadError, loading, refresh } = useApiResource<StockAlert[]>(
    request,
    alertPath,
    session?.companyId,
    'Não foi possível carregar os alertas.',
  )
  const alerts = loadedAlerts ?? []
  const error = actionError || loadError

  function retryLoad() {
    setActionError('')
    refresh()
  }

  async function deactivateAlert() {
    if (!deactivate) return
    setBusyId(deactivate.id)
    setActionError('')
    try {
      await request<void>(`/alerts/${deactivate.id}`, { method: 'DELETE' })
      setNotice('Alerta desativado.')
      setDeactivate(null)
      refresh()
      window.dispatchEvent(new Event('estocai:alerts-changed'))
    } catch (reason) {
      setActionError(reason instanceof ApiError ? reason.message : 'Não foi possível desativar o alerta.')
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
    {error && <div className="form-alert" role="alert">{error}<button type="button" onClick={() => { retryLoad() }}>Tentar novamente</button></div>}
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
            <small>{alert.type === 'OUT_OF_STOCK' ? 'Dispara quando o estoque chega a zero' : `Limite de ${alert.minimumQuantity} un.`} · {alert.assignedAdminName ? `Responsável: ${alert.assignedAdminName}` : 'Toda a equipe'} · Criado por {alert.createdByAdminName || alert.createdByAdminLogin || 'membro da empresa'} · {formatShortDateTime.format(new Date(alert.createdAt))}</small>
          </div>
          <div className="alert-actions">
            {alert.active && <button className="text-action text-action-muted" onClick={() => setForm(alert)}>Editar</button>}
            {alert.active && <button className="text-action text-action-danger" onClick={() => setDeactivate(alert)}>Desativar</button>}
          </div>
        </article>)}
      </div> : <div className="operations-state"><span className="operations-empty-icon">⌁</span><h3>Nenhum alerta encontrado</h3><p>Crie uma regra para acompanhar o nível de estoque de um produto.</p>{view === 'all' && <button className="button-secondary" onClick={() => setForm(null)}>Criar alerta</button>}</div>}
    </section>
    {form !== undefined && <AlertForm alert={form} onClose={() => setForm(undefined)} onSaved={(message) => { startTransition(() => { setForm(undefined); setNotice(message); retryLoad() }); window.dispatchEvent(new Event('estocai:alerts-changed')) }} />}
    {deactivate && <Dialog labelledBy="alert-deactivate-title" role="alertdialog" variant="confirmation" closeOnBackdrop={false} onClose={() => setDeactivate(null)}><DialogConfirmationIcon>!</DialogConfirmationIcon><h2 id="alert-deactivate-title">Desativar regra?</h2><p>A regra de <strong>{deactivate.productName}</strong> deixará de gerar novas notificações. As notificações existentes continuarão no histórico.</p><DialogFooter><button className="button-secondary" disabled={busyId === deactivate.id} onClick={() => setDeactivate(null)}>Cancelar</button><button className="button-primary button-danger movement-delete-button" aria-busy={busyId === deactivate.id || undefined} disabled={busyId === deactivate.id} onClick={() => void deactivateAlert()}>{busyId === deactivate.id ? 'Desativando…' : 'Desativar regra'}</button></DialogFooter></Dialog>}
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
    fetchAllPages<Product>(request, (page, size) => `/products/active?page=${page}&size=${size}&sort=name,asc`).then((allProducts) => {
      if (active) setProducts(allProducts)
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
    if (!productId) {
      setError('Selecione um produto para criar a regra de alerta.')
      window.requestAnimationFrame(() => document.getElementById('alert-product')?.focus())
      return
    }
    const payload: AlertRequest = {
      productId: Number(productId),
      assignedAdminId: canAssign ? (assignedAdminId ? Number(assignedAdminId) : null) : (alert?.assignedAdminId ?? null),
      type,
      minimumQuantity: type === 'OUT_OF_STOCK' ? 1 : Number(minimumQuantity),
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
  const productOptions = [
    { value: '', label: loadError ? 'Falha ao carregar produtos' : productListLoading ? 'Carregando produtos…' : !products.length && !alert ? 'Nenhum produto ativo disponível' : 'Selecione um produto', disabled: true },
    ...(alert && !products.some((product) => product.id === alert.productId) ? [{ value: String(alert.productId), label: `${alert.productName} · produto inativo` }] : []),
    ...products.map((product) => ({ value: String(product.id), label: `${product.name} · ${product.quantity} un. em estoque` })),
  ]

  return <Dialog labelledBy="alert-form-title" className="movement-form-dialog" onClose={onClose} closeOnEscape={!saving} closeOnBackdrop={!saving}>
    <DialogHeader><div><span className="eyebrow">ALERTAS DE ESTOQUE</span><h2 id="alert-form-title">{alert ? 'Editar regra' : 'Nova regra'}</h2><p>Escolha quando a equipe deve ser notificada.</p></div><button className="icon-button" aria-label="Fechar formulário" onClick={onClose}>×</button></DialogHeader>
    <form className="product-form" onSubmit={(event) => void submit(event)}>
      {error && <div className="form-alert" role="alert">{error}</div>}
      {loadError && <div className="form-alert" role="alert">{loadError}</div>}
      {productListLoading && <div className="product-form-message" role="status">Carregando produtos…</div>}
      <div className="product-form-grid">
        <label className="product-form-wide">Produto<ThemedSelect id="alert-product" className="movement-form-select" label="Produto" required value={productId} onChange={(value) => { setProductId(value); setError('') }} disabled={productListLoading || (!products.length && !alert)} options={productOptions} /></label>
        <label>Tipo de alerta<ThemedSelect className="movement-form-select" label="Tipo de alerta" value={type} onChange={(value) => setType(value as AlertType)} options={[{ value: 'LOW_STOCK', label: 'Estoque baixo' }, { value: 'OUT_OF_STOCK', label: 'Fora de estoque' }]} /></label>
        <div className="alert-minimum-slot" aria-hidden={type === 'OUT_OF_STOCK'}><label>Quantidade mínima<input name="minimumQuantity" type="number" min="1" step="1" required={type === 'LOW_STOCK'} disabled={type === 'OUT_OF_STOCK'} value={minimumQuantity} onChange={(event) => setMinimumQuantity(event.target.value)} /><small className="field-hint">O limite precisa ser maior que zero.</small></label></div>
        {canAssign && <label className="product-form-wide">Responsável pelas notificações<ThemedSelect className="movement-form-select" label="Responsável pelas notificações" value={assignedAdminId} onChange={setAssignedAdminId} options={assigneeOptions} /></label>}
        <label className="product-form-wide">Mensagem<textarea name="message" required maxLength={255} rows={3} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ex.: Repor antes do próximo pedido" /></label>
      </div>
      <DialogFooter><button className="button-secondary" type="button" onClick={onClose} disabled={saving}>Cancelar</button><button className="button-primary" type="submit" aria-busy={saving || undefined} disabled={saving || productListLoading || (!products.length && !alert)}>{saving ? 'Salvando…' : alert ? 'Salvar alterações' : 'Criar regra'}</button></DialogFooter>
    </form>
  </Dialog>
}
