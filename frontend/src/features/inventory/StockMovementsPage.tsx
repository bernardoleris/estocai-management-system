import { startTransition, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ApiError, jsonBody } from '../../api/http'
import type { MovementType, Page, Product, StockMovement, StockMovementRequest, ExitReason } from '../../api/contracts'
import { useAuth } from '../../auth/useAuth'
import { formatShortDateTime } from '../../shared/formatters'
import { Dialog, DialogConfirmationIcon, DialogFooter, DialogHeader } from '../../shared/ui/Dialog'
import { ThemedSelect } from '../../shared/ui/ThemedSelect'
import { fetchAllPages } from '../../shared/fetchAllPages'
import { useApiResource } from '../../shared/useApiResource'
import styles from './operations.module.css'

const movementNames: Record<MovementType, string> = { ENTRY: 'Entrada', EXIT: 'Saída', ADJUSTMENT: 'Ajuste', SALE: 'Venda', REVERSAL: 'Estorno' }
const exitNames: Record<ExitReason, string> = { DAMAGED: 'Danificado', EXPIRED: 'Vencido', DONATED: 'Brinde ou doação', LOST: 'Perda ou furto', OTHER: 'Outro' }
export function StockMovementsPage() {
  const { request, session } = useAuth()
  const canManageDestructiveActions = session?.role === 'COMPANY_OWNER' || session?.role === 'ADMIN'
  const [searchParams, setSearchParams] = useSearchParams()
  const pageNumber = Math.max(0, Number.parseInt(searchParams.get('page') ?? '0', 10) || 0)
  const filterValue = searchParams.get('type') ?? ''
  const filter: MovementType | '' = ['ENTRY', 'EXIT', 'ADJUSTMENT', 'SALE', 'REVERSAL'].includes(filterValue) ? filterValue as MovementType : ''
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const formOpen = searchParams.get('new') === '1'
  const [detail, setDetail] = useState<StockMovement | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<StockMovement | null>(null)
  const [busy, setBusy] = useState(false)

  const base = filter ? `/stock-movements/type/${filter}` : '/stock-movements'
  const { data: page, error: loadError, loading, refresh } = useApiResource<Page<StockMovement>>(
    request,
    `${base}?page=${pageNumber}&size=20&sort=date,desc`,
    session?.companyId,
    'Não foi possível carregar as movimentações.',
  )
  const error = actionError || loadError

  function retryLoad() {
    setActionError('')
    refresh()
  }

  function updateListParams(updates: { page?: number; type?: MovementType | ''; newForm?: boolean }) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if ('page' in updates) {
        if (updates.page === undefined || updates.page === 0) next.delete('page')
        else next.set('page', String(Math.max(0, updates.page)))
      }
      if ('type' in updates) {
        if (updates.type === undefined || updates.type === '') next.delete('type')
        else next.set('type', updates.type)
      }
      if ('newForm' in updates) {
        if (updates.newForm) next.set('new', '1')
        else next.delete('new')
      }
      return next
    })
  }

  function changePage(update: number | ((current: number) => number)) {
    updateListParams({ page: typeof update === 'function' ? update(pageNumber) : update })
  }

  function changeFilter(value: MovementType | '') { updateListParams({ type: value, page: 0 }) }

  function movementQuantity(movement: StockMovement) {
    return movement.items.reduce((total, item) => total + (movement.type === 'ADJUSTMENT' || movement.type === 'REVERSAL'
      ? Math.abs(item.quantityDifference ?? 0)
      : item.quantity), 0)
  }

  function movementReference(movement: StockMovement) {
    if (movement.reversesMovementId) return `Estorno de #${movement.reversesMovementId}`
    if (movement.supplierTradeName) return movement.supplierTradeName
    if (movement.saleId) return `Venda #${movement.saleNumber ?? '—'}`
    return '—'
  }

  function itemQuantityLabel(movement: StockMovement, item: StockMovement['items'][number]) {
    if (movement.type === 'ADJUSTMENT' || movement.type === 'REVERSAL') {
      const difference = item.quantityDifference ?? 0
      const finalQuantity = (item.quantityBefore ?? 0) + difference
      return `${item.quantityBefore ?? 0} → ${finalQuantity} un. (${difference > 0 ? '+' : ''}${difference})`
    }
    return `${item.quantity} un.`
  }

  async function deleteMovement() {
    if (!deleteTarget) return
    setBusy(true); setActionError('')
    try {
      await request<void>(`/stock-movements/${deleteTarget.id}`, { method: 'DELETE' })
      setNotice('Movimentação removida e estoque atualizado.')
      setDeleteTarget(null); refresh()
    } catch (reason) {
      setActionError(reason instanceof ApiError ? reason.message : 'Não foi possível remover a movimentação.')
    } finally { setBusy(false) }
  }

  return <section className={`page-section ${styles.featureScope}`}>
    <header className="page-heading operations-heading">
      <div><span className="eyebrow">ESTOQUE</span><h1>Movimentações</h1><p>Entradas, saídas, ajustes e vendas registradas em {session?.companyName}.</p></div>
      <button className="button-primary" onClick={() => updateListParams({ newForm: true })}>＋ Registrar movimentação</button>
    </header>
    {notice && <div className="operations-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Fechar aviso">×</button></div>}
    {error && <div className="form-alert" role="alert">{error}<button type="button" onClick={() => { retryLoad() }}>Tentar novamente</button></div>}
    <section className="data-card">
      <div className="data-card-header operations-card-header"><div><h2>Histórico de estoque</h2><p>Ordenado da movimentação mais recente para a mais antiga.</p></div><label className="operation-filter">Tipo<ThemedSelect className="stock-movement-filter-trigger" label="Tipo" value={filter} onChange={(value) => changeFilter(value as MovementType | '')} options={[{ value: '', label: 'Todos' }, { value: 'ENTRY', label: 'Entrada' }, { value: 'EXIT', label: 'Saída' }, { value: 'ADJUSTMENT', label: 'Ajuste' }, { value: 'SALE', label: 'Venda' }, { value: 'REVERSAL', label: 'Estorno' }]} /></label></div>
      {loading ? <div className="operations-state" role="status">Carregando movimentações…</div> : page?.content.length ? <>
        <div className="operations-table-wrap"><table className="operations-table"><thead><tr><th>Data</th><th>Tipo</th><th>Itens</th><th>Responsável</th><th>Referência</th><th></th></tr></thead><tbody>
          {page.content.map((movement) => <tr key={movement.id}><td>{formatShortDateTime.format(new Date(movement.date))}</td><td><span className={`operation-type operation-${movement.type.toLowerCase()}`}>{movement.typeLabel || movementNames[movement.type]}</span></td><td>{movementQuantity(movement)} un. <small>em {movement.items.length} {movement.items.length === 1 ? 'produto' : 'produtos'}</small></td><td>{movement.adminName || movement.adminLogin || '—'}</td><td>{movementReference(movement)}</td><td className="operation-actions"><button className="text-action" onClick={() => setDetail(movement)}>Detalhes</button>{canManageDestructiveActions && movement.type !== 'SALE' && movement.type !== 'REVERSAL' && <button className="text-action text-action-danger" onClick={() => setDeleteTarget(movement)}>Remover</button>}</td></tr>)}
        </tbody></table></div>
        <ul className="operations-mobile-list" aria-label="Movimentações recentes">{page.content.map((movement) => <li className="operations-mobile-card" key={movement.id}>
          <div className="operations-mobile-card-heading"><span className={`operation-type operation-${movement.type.toLowerCase()}`}>{movement.typeLabel || movementNames[movement.type]}</span><time dateTime={movement.date}>{formatShortDateTime.format(new Date(movement.date))}</time></div>
          <div className="operations-mobile-card-main"><strong>{movementQuantity(movement)} un.</strong><span>em {movement.items.length} {movement.items.length === 1 ? 'produto' : 'produtos'}</span></div>
          <dl><div><dt>Responsável</dt><dd>{movement.adminName || movement.adminLogin || '—'}</dd></div><div><dt>Referência</dt><dd>{movementReference(movement)}</dd></div></dl>
          <div className="operations-mobile-actions"><button className="text-action" onClick={() => setDetail(movement)}>Detalhes</button>{canManageDestructiveActions && movement.type !== 'SALE' && movement.type !== 'REVERSAL' && <button className="text-action text-action-danger" onClick={() => setDeleteTarget(movement)}>Remover</button>}</div>
        </li>)}</ul>
        <div className="movement-pagination"><span>{page.totalElements} movimentações · Página {page.number + 1} de {Math.max(page.totalPages, 1)}</span><div><button className="button-secondary" disabled={page.first || loading} onClick={() => changePage((n) => Math.max(0, n - 1))}>Anterior</button><button className="button-secondary" disabled={page.last || loading} onClick={() => changePage((n) => n + 1)}>Próxima</button></div></div>
      </> : <div className="operations-state"><span className="operations-empty-icon">↕</span><h3>Nenhuma movimentação encontrada</h3><p>Registre uma entrada, saída ou ajuste para atualizar o estoque.</p></div>}
    </section>

    {formOpen && <MovementForm onClose={() => updateListParams({ newForm: false })} onSaved={() => { startTransition(() => { updateListParams({ page: 0, type: '', newForm: false }); setNotice('Movimentação registrada e estoque atualizado.'); refresh() }); window.dispatchEvent(new Event('estocai:stock-changed')) }} />}
    {detail && <Dialog labelledBy="movement-detail-title" variant="details" onClose={() => setDetail(null)}><DialogHeader><div><span className="eyebrow">MOVIMENTAÇÃO #{detail.id}</span><h2 id="movement-detail-title">{detail.typeLabel || movementNames[detail.type]}</h2><p>{formatShortDateTime.format(new Date(detail.date))} · {detail.adminName || detail.adminLogin || 'Responsável não informado'}</p></div><button className="icon-button" aria-label="Fechar detalhes" onClick={() => setDetail(null)}>×</button></DialogHeader><div className="movement-detail-content">{detail.reason && <p><strong>Motivo:</strong> {detail.reason}</p>}{detail.exitReasonLabel && <p><strong>Motivo da saída:</strong> {detail.exitReasonLabel}</p>}{detail.observation && <p><strong>Observação:</strong> {detail.observation}</p>}{detail.supplierTradeName && <p><strong>Fornecedor:</strong> {detail.supplierTradeName}</p>}{detail.saleId && <p><strong>Venda:</strong> #{detail.saleNumber ?? '—'}</p>}{detail.reversesMovementId && <p><strong>Movimentação original:</strong> #{detail.reversesMovementId}</p>}<h3>Produtos</h3><ul>{detail.items.map((item) => <li key={item.id}><span>{item.productName}</span><strong>{itemQuantityLabel(detail, item)}</strong></li>)}</ul></div><DialogFooter><button className="button-secondary" onClick={() => setDetail(null)}>Fechar</button></DialogFooter></Dialog>}
    {deleteTarget && <Dialog labelledBy="movement-delete-title" role="alertdialog" variant="confirmation" closeOnBackdrop={false} onClose={() => setDeleteTarget(null)}><DialogConfirmationIcon>!</DialogConfirmationIcon><h2 id="movement-delete-title">Remover movimentação?</h2><p>A ação será desfeita no estoque e esta movimentação será excluída. Vendas não podem ser removidas por aqui.</p><DialogFooter><button className="button-secondary" disabled={busy} onClick={() => setDeleteTarget(null)}>Cancelar</button><button className="button-primary button-danger movement-delete-button" aria-busy={busy || undefined} disabled={busy} onClick={() => void deleteMovement()}>{busy ? 'Removendo…' : 'Remover e reverter estoque'}</button></DialogFooter></Dialog>}
  </section>
}

function MovementForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { request, session } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [productsCompanyId, setProductsCompanyId] = useState<number | null>(null)
  const [loadError, setLoadError] = useState('')
  const [type, setType] = useState<'ENTRY' | 'EXIT' | 'ADJUSTMENT'>('ENTRY')
  const [exitReason, setExitReason] = useState<ExitReason>('OTHER')
  const [reason, setReason] = useState('')
  const [observation, setObservation] = useState('')
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [items, setItems] = useState<Array<{ product: Product; quantity: number }>>([])
  const [recentlyAddedProductId, setRecentlyAddedProductId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const addItemAnimationTimeout = useRef<number | null>(null)
  const productListLoading = productsCompanyId !== session?.companyId

  useEffect(() => () => {
    if (addItemAnimationTimeout.current !== null) window.clearTimeout(addItemAnimationTimeout.current)
  }, [])

  useEffect(() => {
    let active = true
    fetchAllPages<Product>(request, (page, size) => `/products/active?page=${page}&size=${size}&sort=name,asc`).then((allProducts) => {
      if (!active) return
      setProducts(allProducts)
      setLoadError('')
    }).catch((failure: unknown) => { if (active) { setProducts([]); setLoadError(failure instanceof ApiError ? failure.message : 'Não foi possível carregar os produtos.') } }).finally(() => {
      if (!active) return
      setProductsCompanyId(session?.companyId ?? null)
    })
    return () => { active = false }
  }, [request, session?.companyId])

  function addItem() {
    const product = products.find((item) => item.id === Number(productId))
    const amount = Number(quantity)
    if (!product || !Number.isInteger(amount) || amount < 1) return
    setItems((current) => [...current.filter((item) => item.product.id !== product.id), { product, quantity: amount }])
    setRecentlyAddedProductId(product.id)
    if (addItemAnimationTimeout.current !== null) window.clearTimeout(addItemAnimationTimeout.current)
    addItemAnimationTimeout.current = window.setTimeout(() => {
      setRecentlyAddedProductId(null)
      addItemAnimationTimeout.current = null
    }, 1400)
    setProductId(''); setQuantity('1')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('')
    if (!items.length) {
      setError('Adicione ao menos um produto à movimentação.')
      window.requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.movement-product-select')?.focus())
      return
    }
    if (type === 'ADJUSTMENT' && !reason.trim()) {
      setError('Informe o motivo do ajuste.')
      window.requestAnimationFrame(() => document.getElementById('movement-reason')?.focus())
      return
    }
    setSaving(true)
    const payload: StockMovementRequest = { type, exitReason: type === 'EXIT' ? exitReason : null, reason: reason.trim() || null, observation: observation.trim() || null, supplierId: null, items: items.map(({ product, quantity: amount }) => ({ productId: product.id, quantity: amount })) }
    try { await request<StockMovement>('/stock-movements', { method: 'POST', body: jsonBody(payload) }); onSaved() }
    catch (failure) { setError(failure instanceof ApiError ? failure.message : 'Não foi possível registrar a movimentação.') }
    finally { setSaving(false) }
  }

  return <Dialog labelledBy="movement-form-title" className="movement-form-dialog" onClose={onClose} closeOnEscape={!saving} closeOnBackdrop={!saving}><DialogHeader><div><span className="eyebrow">CONTROLE DE ESTOQUE</span><h2 id="movement-form-title">Registrar movimentação</h2><p>O estoque será atualizado assim que salvar.</p></div><button className="icon-button" aria-label="Fechar formulário" onClick={onClose}>×</button></DialogHeader><form className="product-form" onSubmit={(event) => void submit(event)}>
    {error && <div className="form-alert" role="alert">{error}</div>}{loadError && <div className="form-alert" role="alert">{loadError}</div>}{productListLoading && <div className="product-form-message" role="status">Carregando produtos…</div>}
    <div className="product-form-grid">
      <fieldset className="movement-type-choices product-form-wide">
        <legend>Tipo de movimentação</legend>
        <div className="movement-type-options">
          <label><input type="radio" name="movement-type" value="ENTRY" checked={type === 'ENTRY'} onChange={() => setType('ENTRY')} /><span><strong>Entrada</strong><small>Adicionar ao estoque</small></span></label>
          <label><input type="radio" name="movement-type" value="EXIT" checked={type === 'EXIT'} onChange={() => setType('EXIT')} /><span><strong>Saída</strong><small>Retirar do estoque</small></span></label>
          <label><input type="radio" name="movement-type" value="ADJUSTMENT" checked={type === 'ADJUSTMENT'} onChange={() => setType('ADJUSTMENT')} /><span><strong>Ajuste</strong><small>Definir saldo real</small></span></label>
        </div>
      </fieldset>
      {type === 'EXIT' && <label>Motivo da saída<ThemedSelect className="movement-form-select" label="Motivo da saída" value={exitReason} onChange={(value) => setExitReason(value as ExitReason)} options={Object.entries(exitNames).map(([value, label]) => ({ value, label }))} /></label>}
      <div className="movement-add-step product-form-wide"><div className="movement-add-step-heading"><strong>Adicionar produtos</strong><small>Escolha um produto, informe a quantidade e adicione à lista.</small></div><label>Produto<ThemedSelect className="movement-form-select movement-product-select" label="Produto" value={productId} onChange={(value) => { setProductId(value); setError('') }} disabled={productListLoading || Boolean(loadError) || !products.length} options={[{ value: '', label: loadError ? 'Falha ao carregar produtos' : productListLoading ? 'Carregando produtos…' : products.length ? 'Selecione um produto' : 'Nenhum produto ativo disponível' }, ...products.map((product) => ({ value: String(product.id), label: `${product.name} · ${product.quantity} un. disponíveis` }))]} /></label><div className="movement-add-step-controls"><label>{type === 'ADJUSTMENT' ? 'Saldo real após a contagem' : 'Quantidade'}<input name="quantity" type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label><button className="button-primary" type="button" disabled={!productId || productListLoading || Boolean(loadError) || !Number.isInteger(Number(quantity)) || Number(quantity) < 1} onClick={() => { addItem(); setError('') }}>Adicionar item</button></div></div>
      {items.length > 0 && <div className="movement-cart product-form-wide" aria-live="polite" aria-relevant="additions removals"><strong>Itens desta movimentação</strong>{items.map(({ product, quantity: amount }) => <div className={recentlyAddedProductId === product.id ? 'movement-cart-item-added' : undefined} key={product.id}><span>{product.name}<small>Estoque atual: {product.quantity} un.</small></span><strong>{type === 'ADJUSTMENT' ? `Novo saldo: ${amount} un.` : `${amount} un.`}</strong><button className="text-action text-action-danger" type="button" aria-label={`Remover ${product.name}`} onClick={() => setItems((current) => current.filter((item) => item.product.id !== product.id))}>Remover</button></div>)}</div>}
      {type === 'ADJUSTMENT' && <label>Motivo do ajuste<textarea id="movement-reason" name="reason" required maxLength={255} rows={2} value={reason} onChange={(event) => { setReason(event.target.value); setError('') }} placeholder="Ex.: contagem física do estoque" /></label>}
      {type !== 'ADJUSTMENT' && <label>Motivo (opcional)<textarea name="reason" maxLength={255} rows={2} value={reason} onChange={(event) => { setReason(event.target.value); setError('') }} /></label>}
      <label>Observação (opcional)<textarea name="observation" maxLength={255} rows={2} value={observation} onChange={(event) => setObservation(event.target.value)} /></label>
    </div><DialogFooter><button className="button-secondary" type="button" onClick={onClose} disabled={saving}>Cancelar</button><button className="button-primary" type="submit" disabled={saving || productListLoading || Boolean(loadError) || !products.length} aria-busy={saving || undefined}>{saving ? 'Salvando…' : 'Registrar movimentação'}</button></DialogFooter>
  </form></Dialog>
}
