import { ApiError } from '../../api/http'
import { useEffect, useState } from 'react'
import type { CompanyReceiptData, Page, Sale } from '../../api/contracts'
import { useAuth } from '../../auth/useAuth'
import { formatCurrency, formatDocument, formatMediumDateTime } from '../../shared/formatters'
import { useApiResource } from '../../shared/useApiResource'
import { useSearchParams } from 'react-router-dom'
import { Dialog, DialogFooter, DialogHeader } from '../../shared/ui/Dialog'
import { DialogActionError } from '../../shared/ui/DialogActionError'
import { textLimits } from '../../shared/textLimits'
import { CharacterLimitedField } from '../../shared/ui/CharacterLimitedField'
import { TextPreview } from '../../shared/ui/TextPreview'
import styles from './SalesPage.module.css'

const statusLabel = { PENDING: 'Pendente', COMPLETED: 'Concluída', CANCELED: 'Cancelada' }
const paymentLabel = { CASH: 'Dinheiro', PIX: 'Pix', CREDIT_CARD: 'Crédito', DEBIT_CARD: 'Débito' }

function saleStatusClass(sale: Sale) { return `status-${sale.status.toLowerCase()}` }

export function SalesPage() {
  const { request, session } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [receiptError, setReceiptError] = useState('')
  const [generatingReceiptId, setGeneratingReceiptId] = useState<number | null>(null)
  const [cancellationTarget, setCancellationTarget] = useState<Sale | null>(null)
  const [cancellationReason, setCancellationReason] = useState('')
  const [cancellationError, setCancellationError] = useState('')
  const [cancellationConflict, setCancellationConflict] = useState(false)
  const [savingCancellation, setSavingCancellation] = useState(false)
  const [draftDiscardTarget, setDraftDiscardTarget] = useState<Sale | null>(null)
  const [draftDiscardError, setDraftDiscardError] = useState('')
  const [draftDiscardConflict, setDraftDiscardConflict] = useState(false)
  const [discardingDraft, setDiscardingDraft] = useState(false)
  const [activeView, setActiveView] = useState<'history' | 'drafts'>('history')
  const pageNumber = Math.max(0, Number.parseInt(searchParams.get('page') ?? '0', 10) || 0)
  function setPageNumber(update: number | ((current: number) => number)) {
    const nextPage = typeof update === 'function' ? update(pageNumber) : update
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (nextPage === 0) next.delete('page')
      else next.set('page', String(Math.max(0, nextPage)))
      return next
    })
  }
  const { data: page, error, loading, refresh: load } = useApiResource<Page<Sale>>(
    request,
    `${activeView === 'drafts' ? '/sales/status/PENDING' : '/sales'}?page=${pageNumber}&size=20&sort=date,desc`,
    session?.companyId,
    'Não foi possível carregar as vendas.',
  )

  useEffect(() => {
    const showHistory = () => {
      setActiveView('history')
      setSearchParams((current) => {
        const next = new URLSearchParams(current)
        next.delete('page')
        return next
      })
      void load()
    }
    const showDrafts = () => {
      setActiveView('drafts')
      setSearchParams((current) => {
        const next = new URLSearchParams(current)
        next.delete('page')
        return next
      })
      void load()
    }
    window.addEventListener('estocai:sale-created', showHistory)
    window.addEventListener('estocai:draft-created', showDrafts)
    return () => {
      window.removeEventListener('estocai:sale-created', showHistory)
      window.removeEventListener('estocai:draft-created', showDrafts)
    }
  }, [load, setSearchParams])

  function openSale() { window.dispatchEvent(new Event('estocai:open-sale')) }
  function resumeSale(sale: Sale) { window.dispatchEvent(new CustomEvent('estocai:resume-sale', { detail: sale })) }
  function canResumeSale(sale: Sale) {
    return session?.role !== 'OPERATOR' || sale.adminLogin === session.login
  }
  function canCancelSale(sale: Sale) {
    return sale.status === 'COMPLETED' && (session?.role === 'COMPANY_OWNER' || session?.role === 'ADMIN')
  }
  function canDiscardDraft(sale: Sale) {
    return sale.status === 'PENDING' && (session?.role !== 'OPERATOR' || sale.adminLogin === session.login)
  }
  function openCancellation(sale: Sale) {
    setCancellationTarget(sale)
    setCancellationReason('')
    setCancellationError('')
    setCancellationConflict(false)
  }
  async function cancelSale() {
    if (!cancellationTarget) return
    const reason = cancellationReason.trim()
    if (!reason) { setCancellationError('Informe o motivo do cancelamento.'); return }
    setSavingCancellation(true)
    setCancellationError('')
    setCancellationConflict(false)
    try {
      await request<Sale>(`/sales/${cancellationTarget.id}/cancel`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      })
      setCancellationTarget(null)
      setCancellationReason('')
      await load()
      window.dispatchEvent(new Event('estocai:stock-changed'))
    } catch (reason) {
      setCancellationError(reason instanceof ApiError ? reason.message : 'Não foi possível cancelar a venda.')
      setCancellationConflict(reason instanceof ApiError && reason.status === 409)
    } finally {
      setSavingCancellation(false)
    }
  }
  async function discardDraft() {
    if (!draftDiscardTarget) return
    setDiscardingDraft(true)
    setDraftDiscardError('')
    setDraftDiscardConflict(false)
    try {
      await request<void>(`/sales/${draftDiscardTarget.id}`, { method: 'DELETE' })
      setDraftDiscardTarget(null)
      await load()
    } catch (reason) {
      setDraftDiscardError(reason instanceof ApiError ? reason.message : 'Não foi possível descartar o rascunho.')
      setDraftDiscardConflict(reason instanceof ApiError && reason.status === 409)
    } finally {
      setDiscardingDraft(false)
    }
  }
  function cancellationAudit(sale: Sale) {
    if (sale.status !== 'CANCELED') return null
    const actor = sale.canceledByName || sale.canceledByLogin
    const when = sale.canceledAt ? formatMediumDateTime.format(new Date(sale.canceledAt)) : null
    return <div className="sale-cancellation-audit"><small>{[actor && `Por ${actor}`, when && `em ${when}`].filter(Boolean).join(' ')}</small>{sale.cancellationReason && <TextPreview className="sale-cancellation-text" text={`Motivo: ${sale.cancellationReason}`} lines={2} />}</div>
  }

  async function downloadReceipt(sale: Sale) {
    setGeneratingReceiptId(sale.id)
    setReceiptError('')
    try {
      const company = await request<CompanyReceiptData>('/company/receipt-data')
      const { downloadSaleReceiptPdf } = await import('./saleReceiptPdf')
      downloadSaleReceiptPdf(sale, company)
    } catch (reason) {
      setReceiptError(reason instanceof ApiError ? reason.message : 'Não foi possível gerar o comprovante em PDF.')
    } finally {
      setGeneratingReceiptId(null)
    }
  }

  function saleActionButtons(sale: Sale, mobile = false) {
    return <>
      {sale.status === 'COMPLETED' && <button className="button-secondary receipt-download-button" type="button" aria-busy={generatingReceiptId === sale.id || undefined} disabled={generatingReceiptId !== null} onClick={() => void downloadReceipt(sale)}><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 2v9m0 0 3.5-3.5M10 11 6.5 7.5M4 12.5v3A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5v-3" /></svg>{generatingReceiptId === sale.id ? 'Gerando…' : mobile ? 'Baixar comprovante' : 'Baixar PDF'}</button>}
      {sale.status === 'PENDING' && canResumeSale(sale) && <button className="button-secondary resume-sale-button" type="button" onClick={() => resumeSale(sale)}><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4 10a6 6 0 1 0 1.8-4.3L4 7.5"/><path d="M4 3.8v3.7h3.7"/></svg>Retomar rascunho</button>}
      {canDiscardDraft(sale) && <button className="button-secondary discard-draft-button" type="button" onClick={() => { setDraftDiscardTarget(sale); setDraftDiscardError(''); setDraftDiscardConflict(false) }}><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M3.5 5.5h13M7 5.5V3.8h6v1.7m-7.5 0 .8 10.7h7.4l.8-10.7M8 8.5v5m4-5v5"/></svg>Descartar rascunho</button>}
      {canCancelSale(sale) && <button className="button-secondary cancel-sale-button" type="button" onClick={() => openCancellation(sale)}><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="7"/><path d="m7.5 7.5 5 5m0-5-5 5"/></svg>Cancelar venda</button>}
    </>
  }

  function hasSaleActions(sale: Sale) {
    return sale.status === 'COMPLETED' || (sale.status === 'PENDING' && (canResumeSale(sale) || canDiscardDraft(sale)))
  }

  function selectView(view: 'history' | 'drafts') {
    if (view === activeView) return
    setActiveView(view)
    setPageNumber(0)
  }

  return <section className={`page-section sales-page ${styles.featureScope}`}>
    <header className="page-heading sales-heading"><div><span className="eyebrow">OPERAÇÃO</span><h1>Vendas</h1><p>Acompanhe vendas concluídas e rascunhos da sua equipe.</p></div><div className="sales-heading-actions"><div className="sales-count">{page ? `${page.totalElements} ${activeView === 'drafts' ? 'rascunhos' : 'vendas'}` : ''}</div><button className="button-primary" type="button" onClick={openSale}><span aria-hidden="true">＋</span> Nova venda</button></div></header>
    {error && <div className="form-alert page-alert" role="alert">{error}<button type="button" onClick={load}>Tentar novamente</button></div>}
    {receiptError && <div className="form-alert page-alert" role="alert">{receiptError}<button type="button" onClick={() => setReceiptError('')}>Fechar</button></div>}
    <div className="data-card"><div className="data-card-header"><div><h2>{activeView === 'drafts' ? 'Rascunhos' : 'Histórico de vendas'}</h2><p>{activeView === 'drafts' ? 'Vendas salvas que ainda não foram concluídas' : 'Vendas concluídas e canceladas · mais recentes primeiro'}</p></div><div className="sales-view-controls"><div className="sales-view-tabs" role="group" aria-label="Exibição de vendas"><button type="button" aria-pressed={activeView === 'history'} className={activeView === 'history' ? 'selected' : ''} onClick={() => selectView('history')}>Histórico</button><button type="button" aria-pressed={activeView === 'drafts'} className={activeView === 'drafts' ? 'selected' : ''} onClick={() => selectView('drafts')}>Rascunhos</button></div><button className="button-secondary refresh-button" type="button" onClick={load} disabled={loading}><span aria-hidden="true">↻</span> Atualizar</button></div></div>
      {loading ? <div className="table-state" role="status">{activeView === 'drafts' ? 'Carregando rascunhos…' : 'Carregando vendas…'}</div> : page?.content.length ? <>
        <div className="sales-table-wrap">
          <table className="sales-table" aria-label={activeView === 'drafts' ? 'Rascunhos de venda' : 'Histórico de vendas'}>
            <colgroup><col className="sales-col-sale" /><col className="sales-col-owner" /><col className="sales-col-client" /><col className="sales-col-items" /><col className="sales-col-payment" /><col className="sales-col-status" /><col className="sales-col-total" /><col className="sales-col-actions" /></colgroup>
            <thead><tr><th scope="col">Venda</th><th scope="col">Responsável</th><th scope="col">Cliente</th><th scope="col">Itens</th><th scope="col">Pagamento</th><th scope="col">Status</th><th scope="col" className="amount-cell">Total</th><th scope="col">Ações</th></tr></thead>
            <tbody>{page.content.map((sale) => <tr key={sale.id}>
              <td><div className="sale-reference"><strong className="sale-id">{sale.status === 'PENDING' ? 'Rascunho' : `#${sale.saleNumber ?? '—'}`}</strong><time dateTime={sale.date}>{formatMediumDateTime.format(new Date(sale.date))}</time></div></td>
              <td className="sale-owner">{sale.adminName || sale.adminLogin}</td>
              <td>{sale.clientId && sale.clientName ? <div className="sale-client"><strong>{sale.clientName}</strong><small>{sale.clientDocumentNumber ? formatDocument(sale.clientDocumentType ?? (sale.clientDocumentNumber.length === 11 ? 'CPF' : 'CNPJ'), sale.clientDocumentNumber) : 'Documento não informado'}</small></div> : <span className="sale-unknown-client">Consumidor não identificado</span>}</td>
              <td className="sale-items-count">{sale.items.reduce((sum, item) => sum + item.quantity, 0)} un.</td>
              <td className="sale-payment">{paymentLabel[sale.paymentMethod]}</td>
              <td><span className={`status-pill ${saleStatusClass(sale)}`}>{statusLabel[sale.status]}</span>{cancellationAudit(sale)}</td>
              <td className="amount-cell">{formatCurrency.format(sale.totalValue)}</td>
              <td>{hasSaleActions(sale) && <div className="sale-actions">{saleActionButtons(sale)}</div>}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <ul className="sales-mobile-list" aria-label={activeView === 'drafts' ? 'Rascunhos de venda' : 'Vendas recentes'}>{page.content.map((sale) => <li className="sales-mobile-card" key={sale.id}>
          <div className="sales-mobile-card-heading"><div><span>{sale.status === 'PENDING' ? 'Rascunho' : `Venda #${sale.saleNumber ?? '—'}`}</span><time dateTime={sale.date}>{formatMediumDateTime.format(new Date(sale.date))}</time></div><span className={`status-pill ${saleStatusClass(sale)}`}>{statusLabel[sale.status]}</span></div>
          <dl><div><dt>Cliente</dt><dd>{sale.clientId && sale.clientName ? sale.clientName : 'Consumidor não identificado'}</dd></div><div><dt>Responsável</dt><dd>{sale.adminName || sale.adminLogin}</dd></div><div><dt>Itens</dt><dd>{sale.items.reduce((sum, item) => sum + item.quantity, 0)} un.</dd></div><div><dt>Pagamento</dt><dd>{paymentLabel[sale.paymentMethod]}</dd></div><div className="sales-mobile-total"><dt>Total</dt><dd>{formatCurrency.format(sale.totalValue)}</dd></div></dl>
          {cancellationAudit(sale)}
          {hasSaleActions(sale) && <div className="sales-mobile-actions">{saleActionButtons(sale, true)}</div>}
        </li>)}</ul>
        <div className="table-pagination"><span>Página {page.number + 1} de {Math.max(page.totalPages, 1)}</span><div><button className="button-secondary" type="button" disabled={page.first || loading} onClick={() => setPageNumber((number) => Math.max(0, number - 1))}>Anterior</button><button className="button-secondary" type="button" disabled={page.last || loading} onClick={() => setPageNumber((number) => number + 1)}>Próxima</button></div></div>
      </> : <div className="table-state empty-state"><span className="empty-icon" aria-hidden="true">↗</span><h3>{activeView === 'drafts' ? 'Nenhum rascunho pendente' : 'Nenhuma venda por aqui ainda'}</h3><p>{activeView === 'drafts' ? 'Vendas salvas aparecem aqui até serem concluídas ou descartadas.' : 'Conclua uma venda para acompanhar o histórico comercial.'}</p>{activeView === 'history' && <button className="button-primary" type="button" onClick={openSale}>Criar venda</button>}</div>}
    </div>
    {cancellationTarget && <Dialog labelledBy="sale-cancel-title" describedBy="sale-cancel-description" role="alertdialog" variant="confirmation" closeOnBackdrop={!savingCancellation} closeOnEscape={!savingCancellation} onClose={() => { setCancellationTarget(null); setCancellationError('') }}>
      <DialogHeader><div><span className="eyebrow">VENDA #{cancellationTarget.saleNumber ?? '—'}</span><h2 id="sale-cancel-title">Cancelar venda?</h2><p id="sale-cancel-description">A venda concluída será mantida no histórico. O estoque será compensado e a movimentação original continuará registrada.</p></div></DialogHeader>
      <CharacterLimitedField className="sale-cancellation-reason" label="Motivo do cancelamento" name="cancellationReason" required maxLength={textLimits.saleCancellationReason} rows={3} value={cancellationReason} onChange={(value) => { setCancellationReason(value); setCancellationError(''); setCancellationConflict(false) }} placeholder="Descreva por que esta venda está sendo cancelada" />
      {cancellationError && <DialogActionError message={cancellationError} />}
      <DialogFooter>{cancellationConflict && <button className="button-secondary" type="button" disabled={savingCancellation} onClick={() => { setCancellationTarget(null); setCancellationError(''); void load() }}>Atualizar vendas</button>}<button className="button-secondary" type="button" disabled={savingCancellation} onClick={() => { setCancellationTarget(null); setCancellationError('') }}>Voltar</button><button className="button-primary button-danger" type="button" aria-busy={savingCancellation || undefined} disabled={savingCancellation || !cancellationReason.trim()} onClick={() => void cancelSale()}>{savingCancellation ? 'Cancelando…' : 'Confirmar cancelamento'}</button></DialogFooter>
    </Dialog>}
    {draftDiscardTarget && <Dialog labelledBy="draft-discard-title" describedBy="draft-discard-description" role="alertdialog" variant="confirmation" closeOnBackdrop={!discardingDraft} closeOnEscape={!discardingDraft} onClose={() => { setDraftDiscardTarget(null); setDraftDiscardError('') }}>
      <DialogHeader><div><span className="eyebrow">RASCUNHO</span><h2 id="draft-discard-title">Descartar rascunho?</h2><p id="draft-discard-description">O rascunho e seus itens serão removidos. Nenhuma venda ou movimentação de estoque será registrada.</p></div></DialogHeader>
      {draftDiscardError && <DialogActionError message={draftDiscardError} />}
      <DialogFooter>{draftDiscardConflict && <button className="button-secondary" type="button" disabled={discardingDraft} onClick={() => { setDraftDiscardTarget(null); setDraftDiscardError(''); void load() }}>Atualizar rascunhos</button>}<button className="button-secondary" type="button" disabled={discardingDraft} onClick={() => { setDraftDiscardTarget(null); setDraftDiscardError('') }}>Voltar</button><button className="button-primary button-danger" type="button" aria-busy={discardingDraft || undefined} disabled={discardingDraft} onClick={() => void discardDraft()}>{discardingDraft ? 'Descartando…' : 'Confirmar descarte'}</button></DialogFooter>
    </Dialog>}
  </section>
}
