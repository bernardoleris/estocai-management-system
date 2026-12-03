import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../../api/http'
import type { CompanyReceiptData, Page, Sale } from '../../api/contracts'
import { useAuth } from '../../auth/useAuth'
import { formatDocument } from '../../shared/formatters'
import styles from './SalesPage.module.css'

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' })
const statusLabel = { PENDING: 'Pendente', COMPLETED: 'Concluída', CANCELED: 'Cancelada' }
const paymentLabel = { CASH: 'Dinheiro', PIX: 'Pix', CREDIT_CARD: 'Crédito', DEBIT_CARD: 'Débito' }

export function SalesPage() {
  const { request } = useAuth()
  const [page, setPage] = useState<Page<Sale> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [receiptError, setReceiptError] = useState('')
  const [generatingReceiptId, setGeneratingReceiptId] = useState<number | null>(null)
  const [pageNumber, setPageNumber] = useState(0)
  const load = useCallback(() => {
    setLoading(true)
    setError('')
    request<Page<Sale>>(`/sales?page=${pageNumber}&size=20&sort=date,desc`).then(setPage).catch((reason: unknown) => {
      setError(reason instanceof ApiError ? reason.message : 'Não foi possível carregar as vendas.')
    }).finally(() => setLoading(false))
  }, [pageNumber, request])

  useEffect(() => {
    load()
    window.addEventListener('estocai:sale-created', load)
    return () => window.removeEventListener('estocai:sale-created', load)
  }, [load])

  function openSale() { window.dispatchEvent(new Event('estocai:open-sale')) }
  function resumeSale(sale: Sale) { window.dispatchEvent(new CustomEvent('estocai:resume-sale', { detail: sale })) }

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

  return <section className={`page-section sales-page ${styles.featureScope}`}>
    <header className="page-heading sales-heading"><div><span className="eyebrow">OPERAÇÃO</span><h1>Vendas</h1><p>Acompanhe as vendas registradas pela sua equipe.</p></div><div className="sales-heading-actions"><div className="sales-count">{page ? `${page.totalElements} registros` : ''}</div><button className="button-primary" type="button" onClick={openSale}><span aria-hidden="true">＋</span> Nova venda</button></div></header>
    {error && <div className="form-alert page-alert" role="alert">{error}<button type="button" onClick={load}>Tentar novamente</button></div>}
    {receiptError && <div className="form-alert page-alert" role="alert">{receiptError}<button type="button" onClick={() => setReceiptError('')}>Fechar</button></div>}
    <div className="data-card"><div className="data-card-header"><div><h2>Histórico de vendas</h2><p>Registros mais recentes primeiro</p></div><button className="button-secondary refresh-button" type="button" onClick={load} disabled={loading}><span aria-hidden="true">↻</span> Atualizar</button></div>
      {loading ? <div className="table-state" role="status">Carregando vendas…</div> : page?.content.length ? <>
        <div className="sales-table-wrap"><table className="sales-table"><thead><tr><th>Venda</th><th>Data</th><th>Responsável</th><th>Cliente</th><th>Itens</th><th>Pagamento</th><th>Status</th><th className="amount-cell">Total</th><th>Ação</th></tr></thead><tbody>{page.content.map((sale) => <tr key={sale.id}><td className="sale-id">#{sale.id}</td><td>{dateTime.format(new Date(sale.date))}</td><td>{sale.adminName || sale.adminLogin}</td><td>{sale.clientId && sale.clientName ? <div className="sale-client"><strong>{sale.clientName}</strong><small>{sale.clientDocumentNumber ? formatDocument(sale.clientDocumentType ?? (sale.clientDocumentNumber.length === 11 ? 'CPF' : 'CNPJ'), sale.clientDocumentNumber) : 'Documento não informado'}</small></div> : 'Consumidor não identificado'}</td><td>{sale.items.reduce((sum, item) => sum + item.quantity, 0)} un.</td><td>{paymentLabel[sale.paymentMethod]}</td><td><span className={`status-pill status-${sale.status.toLowerCase()}`}>{statusLabel[sale.status]}</span></td><td className="amount-cell">{money.format(sale.totalValue)}</td><td><div className="sale-actions">{sale.status === 'COMPLETED' && <button className="button-primary receipt-download-button" type="button" disabled={generatingReceiptId !== null} onClick={() => void downloadReceipt(sale)}><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 2v9m0 0 3.5-3.5M10 11 6.5 7.5M4 12.5v3A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5v-3" /></svg>{generatingReceiptId === sale.id ? 'Gerando...' : 'Baixar PDF'}</button>}{sale.status === 'PENDING' && <button className="button-secondary resume-sale-button" type="button" onClick={() => resumeSale(sale)}>Retomar venda</button>}</div></td></tr>)}</tbody></table></div>
        <div className="table-pagination"><span>Página {page.number + 1} de {Math.max(page.totalPages, 1)}</span><div><button className="button-secondary" type="button" disabled={page.first || loading} onClick={() => setPageNumber((number) => Math.max(0, number - 1))}>Anterior</button><button className="button-secondary" type="button" disabled={page.last || loading} onClick={() => setPageNumber((number) => number + 1)}>Próxima</button></div></div>
      </> : <div className="table-state empty-state"><span className="empty-icon" aria-hidden="true">↗</span><h3>Nenhuma venda por aqui ainda</h3><p>Registre a primeira venda para acompanhar a atividade da sua equipe.</p><button className="button-primary" type="button" onClick={openSale}>Criar venda</button></div>}
    </div>
  </section>
}
