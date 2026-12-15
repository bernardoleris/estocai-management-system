import { startTransition, useEffect, useState, type FormEvent } from 'react'
import { ApiError, jsonBody } from '../../api/http'
import type { AlertAssignee, AlertRequest, AlertType, Product, StockAlert } from '../../api/contracts'
import { useAuth } from '../../auth/useAuth'
import { formatShortDateTime } from '../../shared/formatters'
import { Dialog, DialogConfirmationIcon, DialogFooter, DialogHeader } from '../../shared/ui/Dialog'
import { DialogActionError } from '../../shared/ui/DialogActionError'
import { ThemedSelect } from '../../shared/ui/ThemedSelect'
import { useApiResource } from '../../shared/useApiResource'
import { fetchAllPages } from '../../shared/fetchAllPages'
import { textLimits } from '../../shared/textLimits'
import { CharacterLimitedField } from '../../shared/ui/CharacterLimitedField'
import { TextPreview } from '../../shared/ui/TextPreview'
import styles from '../inventory/operations.module.css'

type AlertView = 'active' | 'all'

function alertActionFailure(reason: unknown, fallback: string): string {
  if (!(reason instanceof ApiError)) return fallback
  if (reason.status === 403) return 'Você não tem permissão para realizar esta ação.'
  if (reason.status === 404) return 'Esta regra não está mais disponível. Atualize a lista.'
  if (reason.status === 409) return 'A regra mudou durante a operação. Atualize a lista e tente novamente.'
  return fallback
}

export function AlertsPage() {
  const { request, session } = useAuth()
  const canManageRules = session?.role === 'COMPANY_OWNER' || session?.role === 'ADMIN'
  const [view, setView] = useState<AlertView>('active')
  const [actionError, setActionError] = useState('')
  const [deactivateError, setDeactivateError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState<StockAlert | null | undefined>(undefined)
  const [deactivate, setDeactivate] = useState<StockAlert | null>(null)
  const [removeRule, setRemoveRule] = useState<StockAlert | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const alertPath = view === 'active' ? '/alerts/active' : '/alerts'
  const { data: loadedAlerts, error: loadError, loading, refresh } = useApiResource<StockAlert[]>(
    request,
    alertPath,
    session?.companyId,
    'Não foi possível carregar os alertas.',
  )
  const alerts = loadedAlerts ?? []
  const error = loadError

  function retryLoad() {
    setActionError('')
    refresh()
  }

  async function deactivateAlert() {
    if (!deactivate) return
    setBusyId(deactivate.id)
    setDeactivateError('')
    try {
      await request<void>(`/alerts/${deactivate.id}/deactivate`, { method: 'PATCH' })
      setNotice('Alerta desativado.')
      setDeactivate(null)
      refresh()
      window.dispatchEvent(new Event('estocai:alerts-changed'))
    } catch (reason) {
      setDeactivateError(alertActionFailure(reason, 'Não foi possível desativar a regra. Tente novamente.'))
    } finally {
      setBusyId(null)
    }
  }

  async function deleteAlertRule() {
    if (!removeRule) return
    setBusyId(removeRule.id)
    setDeleteError('')
    try {
      await request<void>(`/alerts/${removeRule.id}`, { method: 'DELETE' })
      setNotice('Regra excluída. As notificações já geradas foram mantidas no histórico.')
      setRemoveRule(null)
      refresh()
      window.dispatchEvent(new Event('estocai:alerts-changed'))
    } catch (reason) {
      setDeleteError(alertActionFailure(reason, 'Não foi possível excluir a regra. Atualize a lista e tente novamente.'))
    } finally {
      setBusyId(null)
    }
  }

  async function reactivateAlert(alert: StockAlert) {
    setBusyId(alert.id)
    setActionError('')
    try {
      await request<StockAlert>(`/alerts/${alert.id}/activate`, { method: 'PATCH' })
      setNotice('Regra reativada. A condição atual do estoque foi reavaliada.')
      refresh()
      window.dispatchEvent(new Event('estocai:alerts-changed'))
    } catch (reason) {
      setActionError(alertActionFailure(reason, 'Não foi possível reativar a regra. Atualize a lista e tente novamente.'))
    } finally {
      setBusyId(null)
    }
  }

  return <section className={`page-section ${styles.featureScope}`}>
    <header className="page-heading operations-heading">
      <div><span className="eyebrow">ACOMPANHAMENTO</span><h1>Alertas de estoque</h1><p>Gerencie regras de estoque para os produtos de {session?.companyName}.</p></div>
      {canManageRules && <button className="button-primary" onClick={() => setForm(null)}>＋ Novo alerta</button>}
    </header>
    {notice && <div className="operations-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Fechar aviso">×</button></div>}
    {error && <div className="form-alert" role="alert">{error}<button type="button" onClick={() => { retryLoad() }}>Tentar novamente</button></div>}
    {actionError && <div className="form-alert" role="alert">{actionError}<button type="button" onClick={() => retryLoad()}>Atualizar lista</button></div>}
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
            <div className="alert-title-line"><h3>{alert.productName}</h3><span className={`alert-kind ${alert.type === 'OUT_OF_STOCK' ? 'alert-kind-empty' : ''}`}>{alert.type === 'OUT_OF_STOCK' ? 'Fora de estoque' : 'Estoque baixo'}</span>{!alert.active && <span className="alert-disabled-tag status-pill status-inactive">Desativado</span>}</div>
            <TextPreview as="p" text={alert.message} lines={2} />
            <small>{alert.type === 'OUT_OF_STOCK' ? 'Dispara quando o estoque chega a zero' : `Limite de ${alert.minimumQuantity} un.`} · {alert.assignedAdminName ? `Responsável: ${alert.assignedAdminName}` : 'Toda a equipe'} · Criado por {alert.createdByAdminName || alert.createdByAdminLogin || 'membro da empresa'} · {formatShortDateTime.format(new Date(alert.createdAt))}</small>
          </div>
          <div className="alert-actions">
            {canManageRules && alert.active && <button className="text-action" disabled={busyId === alert.id} onClick={() => setForm(alert)}>Editar</button>}
            {alert.active && (canManageRules || alert.createdByAdminLogin === session?.login) && <button className="text-action text-action-warning" disabled={busyId === alert.id} onClick={() => { setDeactivate(alert); setDeactivateError('') }}>Desativar</button>}
            {!alert.active && canManageRules && <button className="text-action" type="button" aria-busy={busyId === alert.id || undefined} disabled={busyId === alert.id} onClick={() => void reactivateAlert(alert)}>Reativar</button>}
            {canManageRules && <button className="text-action text-action-danger" type="button" disabled={busyId === alert.id} onClick={() => { setRemoveRule(alert); setDeleteError('') }}>Excluir</button>}
          </div>
        </article>)}
      </div> : <div className="operations-state"><span className="operations-empty-icon">⌁</span><h3>{view === 'active' ? 'Nenhuma regra ativa' : 'Nenhum alerta cadastrado'}</h3><p>{view === 'active' ? 'As regras desativadas continuam acessíveis em Todas.' : 'Crie uma regra para acompanhar o nível de estoque de um produto.'}</p>{view === 'all' && canManageRules && <button className="button-secondary" onClick={() => setForm(null)}>Criar alerta</button>}</div>}
    </section>
    {form !== undefined && <AlertForm alert={form} onClose={() => setForm(undefined)} onSaved={(message) => { startTransition(() => { setForm(undefined); setNotice(message); retryLoad() }); window.dispatchEvent(new Event('estocai:alerts-changed')) }} />}
    {deactivate && <Dialog labelledBy="alert-deactivate-title" role="alertdialog" variant="confirmation" closeOnBackdrop={false} onClose={() => { setDeactivate(null); setDeactivateError('') }}><DialogConfirmationIcon>!</DialogConfirmationIcon><h2 id="alert-deactivate-title">Desativar regra?</h2><p>A regra de <strong>{deactivate.productName}</strong> deixará de gerar novas notificações. As notificações existentes continuarão no histórico.</p>{deactivateError && <DialogActionError message={deactivateError} />}<DialogFooter><button className="button-secondary" disabled={busyId === deactivate.id} onClick={() => { setDeactivate(null); setDeactivateError('') }}>Cancelar</button><button className="button-primary button-warning" aria-busy={busyId === deactivate.id || undefined} disabled={busyId === deactivate.id} onClick={() => void deactivateAlert()}>{busyId === deactivate.id ? 'Desativando…' : deactivateError ? 'Tentar novamente' : 'Desativar regra'}</button></DialogFooter></Dialog>}
    {removeRule && <Dialog labelledBy="alert-delete-title" role="alertdialog" variant="confirmation" closeOnBackdrop={false} onClose={() => { setRemoveRule(null); setDeleteError('') }}><DialogConfirmationIcon>!</DialogConfirmationIcon><h2 id="alert-delete-title">Excluir regra definitivamente?</h2><p>A regra de <strong>{removeRule.productName}</strong> será removida permanentemente e não poderá ser reativada. As notificações já geradas e o status de leitura de cada usuário serão preservados no histórico, sem vínculo com esta regra.</p>{deleteError && <DialogActionError message={deleteError} />}<DialogFooter><button className="button-secondary" disabled={busyId === removeRule.id} onClick={() => { setRemoveRule(null); setDeleteError('') }}>Cancelar</button><button className="button-primary button-danger movement-delete-button" aria-busy={busyId === removeRule.id || undefined} disabled={busyId === removeRule.id} onClick={() => void deleteAlertRule()}>{busyId === removeRule.id ? 'Excluindo…' : deleteError ? 'Tentar novamente' : 'Excluir definitivamente'}</button></DialogFooter></Dialog>}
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
    if (!message.trim()) {
      setError('Informe uma mensagem para a regra de alerta.')
      window.requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[name="message"]')?.focus())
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
        <CharacterLimitedField className="product-form-wide" label="Mensagem" name="message" required maxLength={textLimits.alertMessage} rows={3} value={message} onChange={setMessage} placeholder="Ex.: Repor antes do próximo pedido" />
      </div>
      <DialogFooter><button className="button-secondary" type="button" onClick={onClose} disabled={saving}>Cancelar</button><button className="button-primary" type="submit" aria-busy={saving || undefined} disabled={saving || productListLoading || (!products.length && !alert)}>{saving ? 'Salvando…' : alert ? 'Salvar alterações' : 'Criar regra'}</button></DialogFooter>
    </form>
  </Dialog>
}
