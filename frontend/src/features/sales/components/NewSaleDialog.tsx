import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ApiError, jsonBody } from '../../../api/http'
import type { Client, PaymentMethod, Product, Sale } from '../../../api/contracts'
import { useAuth } from '../../../auth/useAuth'
import { Dialog, DialogFooter, DialogHeader } from '../../../shared/ui/Dialog'
import { ThemedSelect } from '../../../shared/ui/ThemedSelect'
import { formatCurrency, formatDocument } from '../../../shared/formatters'
import { fetchAllPages } from '../../../shared/fetchAllPages'
import { textLimits } from '../../../shared/textLimits'
import { CharacterLimitedField } from '../../../shared/ui/CharacterLimitedField'
import styles from './NewSaleDialog.module.css'

interface CartLine { product: Product; quantity: number; unitPrice: number; itemDiscount: number }
interface Props { onClose: () => void; onCompleted: () => void; saleToResume?: Sale | null }

const paymentLabels: Record<PaymentMethod, string> = { CASH: 'Dinheiro', PIX: 'Pix', CREDIT_CARD: 'Crédito', DEBIT_CARD: 'Débito' }
export function NewSaleDialog({ onClose, onCompleted, saleToResume = null }: Props) {
  const { request, session } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [catalogCompanyId, setCatalogCompanyId] = useState<number | null>(null)
  const [clients, setClients] = useState<Client[]>([])
  const [query, setQuery] = useState('')
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null)
  const [selectedQuantity, setSelectedQuantity] = useState('1')
  const [cart, setCart] = useState<CartLine[]>([])
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX')
  const [clientId, setClientId] = useState('')
  const [inactiveClientOnResume, setInactiveClientOnResume] = useState(false)
  const [discount, setDiscount] = useState('0')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savingStatus, setSavingStatus] = useState<'PENDING' | 'COMPLETED' | null>(null)
  const [error, setError] = useState('')
  const [catalogError, setCatalogError] = useState('')
  const [success, setSuccess] = useState('')
  const [confirmComplete, setConfirmComplete] = useState(false)
  const [stockShortfalls, setStockShortfalls] = useState<Record<number, number>>({})
  const [unresolvedSaleItems, setUnresolvedSaleItems] = useState(false)
  const catalogLoading = loading || catalogCompanyId !== session?.companyId

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAllPages<Product>(request, (page, size) => `/products/active?page=${page}&size=${size}&sort=name,asc`),
      fetchAllPages<Client>(request, (page, size) => `/clients?page=${page}&size=${size}&sort=id,desc`).catch(() => []),
    ]).then(async ([productPage, clientPage]) => {
      if (!active) return
      let availableProducts = productPage
      if (saleToResume) {
        const missingProducts = saleToResume.items.filter((item) => !availableProducts.some((product) => product.id === item.productId))
        const fetchedProducts = await Promise.all(missingProducts.map((item) => request<Product>(`/products/${item.productId}`).catch(() => null)))
        availableProducts = [...availableProducts, ...fetchedProducts.filter((product): product is Product => product !== null)]
      }
      setProducts(availableProducts)
      setClients(clientPage.filter((client) => client.active))
      if (saleToResume) {
        const hasActiveSelectedClient = saleToResume.clientId !== null
          && clientPage.some((client) => client.id === saleToResume.clientId && client.active)
        setInactiveClientOnResume(Boolean(saleToResume.clientId && !hasActiveSelectedClient))
        const lines = saleToResume.items.flatMap((item) => {
          const product = availableProducts.find((candidate) => candidate.id === item.productId)
          return product ? [{ product, quantity: item.quantity, unitPrice: item.unitPrice, itemDiscount: item.discount ?? 0 }] : []
        })
        setCart(lines)
        setStockShortfalls(Object.fromEntries(lines.filter((line) => line.quantity > line.product.quantity).map((line) => [line.product.id, line.product.quantity])))
        setPaymentMethod(saleToResume.paymentMethod)
        setClientId(hasActiveSelectedClient ? String(saleToResume.clientId) : '')
        setDiscount(String(saleToResume.discount ?? 0))
        setNotes(saleToResume.notes ?? '')
        const missingNames = saleToResume.items.filter((item) => !availableProducts.some((product) => product.id === item.productId)).map((item) => item.productName)
        if (missingNames.length) {
          setUnresolvedSaleItems(true)
          setError(`Não foi possível carregar ${missingNames.join(', ')}. A venda não pode ser atualizada até esses produtos voltarem a estar disponíveis.`)
        }
        else if (lines.some((line) => line.quantity > line.product.quantity)) setError('O estoque mudou desde que esta venda foi salva. Ajuste as quantidades; os itens e valores foram preservados.')
      }
    }).catch((reason: unknown) => {
      if (!active) return
      setProducts([])
      const message = reason instanceof ApiError ? reason.message : 'Não foi possível carregar produtos e clientes.'
      setCatalogError(message)
      setError(message)
    }).finally(() => {
      if (!active) return
      setCatalogCompanyId(session?.companyId ?? null)
      setLoading(false)
    })
    return () => { active = false }
  }, [request, session?.companyId, saleToResume])

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('pt-BR')
    if (!normalized) return products.slice(0, 8)
    return products.filter((product) => `${product.name} ${product.barcode ?? ''}`.toLocaleLowerCase('pt-BR').includes(normalized)).slice(0, 8)
  }, [products, query])

  const subtotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity - line.itemDiscount, 0)
  const discountValue = Math.min(Math.max(Number(discount) || 0, 0), subtotal)
  const total = Math.max(0, subtotal - discountValue)
  const selectedProduct = products.find((product) => product.id === selectedProductId) ?? null
  const selectedProductInCart = selectedProduct ? cart.find((line) => line.product.id === selectedProduct.id) : undefined
  const selectedProductAvailable = selectedProduct ? Math.max(0, selectedProduct.quantity - (selectedProductInCart?.quantity ?? 0)) : 0

  function selectProduct(product: Product) {
    setError('')
    if (product.quantity < 1) { setError(`${product.name} está sem estoque disponível.`); return }
    setSelectedProductId(product.id)
    setSelectedQuantity('1')
  }

  function addSelectedProduct() {
    if (!selectedProduct) return
    const amount = Number(selectedQuantity)
    if (!Number.isInteger(amount) || amount < 1) {
      setError('Informe uma quantidade inteira maior que zero.')
      return
    }
    if (amount > selectedProductAvailable) {
      setError(`Você pediu ${amount} un. de ${selectedProduct.name}, mas só há ${selectedProductAvailable} un. disponíveis para adicionar.`)
      return
    }
    setError('')
    setCart((current) => {
      const existing = current.find((line) => line.product.id === selectedProduct.id)
      if (existing) return current.map((line) => line.product.id === selectedProduct.id ? { ...line, quantity: line.quantity + amount } : line)
      return [...current, { product: selectedProduct, quantity: amount, unitPrice: selectedProduct.salePrice, itemDiscount: 0 }]
    })
    setSelectedProductId(null)
    setSelectedQuantity('1')
    setQuery('')
  }

  async function lookupBarcode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const barcode = query.trim()
    if (!barcode) return
    try {
      const product = await request<Product>(`/products/barcode/${encodeURIComponent(barcode)}`)
      setProducts((current) => current.some((item) => item.id === product.id) ? current : [...current, product])
      selectProduct(product)
      setQuery('')
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Produto não encontrado pelo código de barras.')
    }
  }

  function updateQuantity(productId: number, quantity: number) {
    if (quantity < 1) {
      setCart((current) => current.filter((line) => line.product.id !== productId))
      setStockShortfalls((current) => { const next = { ...current }; delete next[productId]; return next })
      return
    }
    setCart((current) => current.map((line) => line.product.id === productId ? { ...line, quantity } : line))
    const available = cart.find((line) => line.product.id === productId)?.product.quantity ?? 0
    setStockShortfalls((current) => {
      const next = { ...current }
      if (quantity > available) next[productId] = available
      else delete next[productId]
      return next
    })
  }

  async function submit(status: 'PENDING' | 'COMPLETED') {
    if (!cart.length) { setError('Adicione pelo menos um produto para continuar.'); return }
    setSaving(true)
    setSavingStatus(status)
    setError('')
    try {
      const sale = await request<Sale>(saleToResume ? `/sales/${saleToResume.id}` : '/sales', {
        method: saleToResume ? 'PUT' : 'POST',
        body: jsonBody({
          status, paymentMethod, discount: discountValue, notes: notes.trim() || undefined,
          clientId: clientId ? Number(clientId) : undefined,
          items: cart.map(({ product, quantity, unitPrice, itemDiscount }) => ({ productId: product.id, quantity, unitPrice, discount: itemDiscount })),
        }),
      })
      if (status === 'COMPLETED') {
        setSuccess(sale.saleNumber ? `Venda #${sale.saleNumber} concluída com sucesso.` : 'Venda concluída com sucesso.')
        window.setTimeout(onCompleted, 650)
      } else {
        setSuccess('Rascunho salvo.')
        window.dispatchEvent(new Event('estocai:draft-created'))
        window.setTimeout(onClose, 900)
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Não foi possível registrar a venda. Seu carrinho foi preservado.')
      setConfirmComplete(false)
    } finally { setSaving(false); setSavingStatus(null) }
  }

  if (!open) return null

  return (
      <div className={styles.featureScope}>
      <Dialog labelledBy="sale-dialog-title" className="sale-dialog" onClose={onClose} closeOnBackdrop={!saving} closeOnEscape={!saving && !confirmComplete}>
        <DialogHeader className="dialog-header"><div><span className="dialog-kicker">VENDA RÁPIDA</span><h2 id="sale-dialog-title">{saleToResume ? 'Retomar rascunho' : 'Nova venda'}</h2><p>{saleToResume ? 'Revise os dados e confira o estoque atual antes de concluir.' : 'Registre uma venda sem sair do que você estava fazendo.'}</p></div><button className="icon-button close-dialog" aria-label="Fechar venda" disabled={saving} onClick={onClose}>×</button></DialogHeader>
        <div className="sale-dialog-body">
          <div className="sale-entry-column">
            <form className="product-search" onSubmit={(event) => void lookupBarcode(event)}><label htmlFor="product-search">1. Busque e selecione um produto</label><div className="search-field"><span aria-hidden="true">⌕</span><input id="product-search" name="productSearch" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Busque pelo nome ou leia o código" autoComplete="off" /><button type="submit" className="sr-only">Buscar código de barras</button></div></form>
            {error && <div className="form-alert" role="alert">{error}</div>}
            {success && <div className="form-success" role="status">{success}</div>}
            <div className="product-results" aria-live="polite">
              {catalogLoading ? <div className="inline-loading">Carregando catálogo…</div> : catalogError && !products.length ? <div className="empty-products">Não foi possível carregar os produtos.</div> : filteredProducts.length ? filteredProducts.map((product) => <button className={`product-result ${selectedProductId === product.id ? 'product-result-selected' : ''}`} key={product.id} type="button" aria-pressed={selectedProductId === product.id} onClick={() => selectProduct(product)} disabled={product.quantity < 1}><span className="product-glyph">{product.name.slice(0, 1).toUpperCase()}</span><span className="product-result-info"><strong>{product.name}</strong><small>{product.quantity} un. disponíveis{product.barcode ? ` · ${product.barcode}` : ''}</small></span><span className="product-result-price">{formatCurrency.format(product.salePrice)}</span><span className="add-product">{selectedProductId === product.id ? 'Selecionado' : 'Selecionar'}</span></button>) : <div className="empty-products">{products.length ? 'Nenhum produto corresponde à busca.' : 'Nenhum produto ativo disponível.'}</div>}
            </div>
            <section className={`product-selection ${selectedProduct ? 'product-selection-active' : ''}`} aria-label="Quantidade do produto selecionado">
              <div className="product-selection-heading"><strong>2. Defina a quantidade</strong><small>{selectedProduct ? `${selectedProductAvailable} un. disponíveis para adicionar` : 'Selecione um produto na lista acima'}</small></div>
              {selectedProduct && <div className="selected-product-summary"><span><strong>{selectedProduct.name}</strong><small>{formatCurrency.format(selectedProduct.salePrice)} por unidade</small></span><label htmlFor="selected-product-quantity">Quantidade<input id="selected-product-quantity" name="quantity" type="number" min="1" max={selectedProductAvailable} step="1" value={selectedQuantity} onChange={(event) => setSelectedQuantity(event.target.value)} disabled={selectedProductAvailable < 1} /></label></div>}
              <button className="button-primary add-to-cart-button" type="button" disabled={!selectedProduct || selectedProductAvailable < 1 || !Number.isInteger(Number(selectedQuantity)) || Number(selectedQuantity) < 1 || Number(selectedQuantity) > selectedProductAvailable} onClick={addSelectedProduct}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M3 4h2l2.1 11.1h10.8L20 8H6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><circle cx="9" cy="19" r="1.2" fill="currentColor"/><circle cx="17" cy="19" r="1.2" fill="currentColor"/></svg>Adicionar ao carrinho</button>
            </section>
          </div>
          <div className="sale-summary-column">
            <div className="cart-heading"><h3><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M3 4h2l2.1 11.1h10.8L20 8H6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><circle cx="9" cy="19" r="1.2" fill="currentColor"/><circle cx="17" cy="19" r="1.2" fill="currentColor"/></svg>Carrinho da venda</h3><span>{cart.reduce((count, line) => count + line.quantity, 0)} itens</span></div>
            <div className="cart-lines">{cart.length === 0 ? <div className="cart-empty"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M3 4h2l2.1 11.1h10.8L20 8H6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/><circle cx="9" cy="19" r="1.2" fill="currentColor"/><circle cx="17" cy="19" r="1.2" fill="currentColor"/></svg><strong>Seu carrinho está vazio</strong><small>Escolha um produto para começar.</small></div> : cart.map(({ product, quantity, unitPrice }) => <div className="cart-line" key={product.id}><div className="cart-line-main"><strong>{product.name}</strong><small>{formatCurrency.format(unitPrice)} cada · {product.quantity} un. disponíveis</small>{stockShortfalls[product.id] !== undefined && <small role="alert">Solicitadas: {quantity} un. · Disponíveis: {stockShortfalls[product.id]} un.</small>}</div><div className="quantity-control"><button aria-label={`Diminuir ${product.name}`} onClick={() => updateQuantity(product.id, quantity - 1)}>−</button><span>{quantity}</span><button aria-label={`Aumentar ${product.name}`} disabled={quantity >= product.quantity} onClick={() => updateQuantity(product.id, quantity + 1)}>＋</button></div><strong className="line-total">{formatCurrency.format(unitPrice * quantity)}</strong></div>)}</div>
            {inactiveClientOnResume && <div className={styles.inactiveClientNotice} role="status">O cliente associado a este rascunho foi desativado. Escolha um cliente ativo ou mantenha “Consumidor não identificado” antes de salvar.</div>}
            <div className="sale-fields"><label>Cliente <ThemedSelect className="sale-field-select" label="Cliente" value={clientId} onChange={setClientId} disabled={catalogLoading} options={[{ value: '', label: catalogLoading ? 'Carregando clientes…' : 'Consumidor não identificado' }, ...clients.map((client) => ({ value: String(client.id), label: `${client.firstName} ${client.lastName} · ${formatDocument(client.documentType, client.documentNumber)}` }))]} /></label><label>Pagamento <ThemedSelect className="sale-field-select" label="Pagamento" value={paymentMethod} onChange={(value) => setPaymentMethod(value as PaymentMethod)} options={Object.entries(paymentLabels).map(([value, label]) => ({ value, label }))} /></label><label>Desconto (R$) <input name="discount" inputMode="decimal" type="number" min="0" max={subtotal} step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} /></label><CharacterLimitedField as="input" className="sale-notes-field" label="Observação" name="notes" maxLength={textLimits.saleNotes} value={notes} onChange={setNotes} placeholder="Opcional" /></div>
            <div className="sale-totals"><div><span>Subtotal</span><span>{formatCurrency.format(subtotal)}</span></div><div><span>Desconto</span><span>− {formatCurrency.format(discountValue)}</span></div><div className="grand-total"><strong>Total</strong><strong>{formatCurrency.format(total)}</strong></div></div>
          </div>
        </div>
        <DialogFooter className="dialog-footer">{!saleToResume && <button className="button-secondary" aria-busy={saving && savingStatus === 'PENDING' || undefined} disabled={saving || !cart.length} onClick={() => void submit('PENDING')}>{saving && savingStatus === 'PENDING' ? 'Salvando…' : 'Salvar rascunho'}</button>}<button className="button-primary" disabled={saving || !cart.length || unresolvedSaleItems || Object.keys(stockShortfalls).length > 0} onClick={() => setConfirmComplete(true)}>{saving ? 'Registrando…' : 'Concluir venda'}</button></DialogFooter>
        {confirmComplete && <Dialog labelledBy="confirm-title" role="alertdialog" variant="confirmation" className="confirm-card" onClose={() => setConfirmComplete(false)} closeOnBackdrop={false} closeOnEscape={!saving}><h3 id="confirm-title">Concluir venda?</h3><p>O estoque será atualizado e a venda ficará registrada como concluída.</p><div><button className="button-secondary" disabled={saving} onClick={() => setConfirmComplete(false)}>Voltar</button><button className="button-primary" aria-busy={saving && savingStatus === 'COMPLETED' || undefined} disabled={saving} onClick={() => void submit('COMPLETED')}>{saving ? 'Concluindo…' : 'Confirmar venda'}</button></div></Dialog>}
      </Dialog>
      </div>
  )
}
