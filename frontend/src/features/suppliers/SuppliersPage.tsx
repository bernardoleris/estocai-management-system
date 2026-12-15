import { startTransition, useState, type FormEvent } from 'react'
import { ApiError, jsonBody } from '../../api/http'
import type { Page, SupplierOption, SupplierRequest } from '../../api/contracts'
import { useAuth } from '../../auth/useAuth'
import { Dialog, DialogConfirmationIcon, DialogFooter, DialogHeader } from '../../shared/ui/Dialog'
import { DialogActionError } from '../../shared/ui/DialogActionError'
import { localizeDeleteError } from '../../shared/errorMessages'
import { ThemedSelect } from '../../shared/ui/ThemedSelect'
import { formatCnpj } from '../../shared/formatters'
import { useApiResource } from '../../shared/useApiResource'
import { formatBrazilianPhone, phoneDigits } from '../../shared/phone'
import { PhoneInput } from '../../shared/ui/PhoneInput'
import styles from './SuppliersPage.module.css'

const PAGE_SIZE = 20
type SupplierStatus = '' | 'active' | 'disabled'

export function SuppliersPage() {
  const { request, session } = useAuth()
  const [pageNumber, setPageNumber] = useState(0)
  const [status, setStatus] = useState<SupplierStatus>('')
  const [actionError, setActionError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<SupplierOption | null | undefined>(undefined)
  const [statusSupplier, setStatusSupplier] = useState<SupplierOption | null>(null)
  const [deleteSupplier, setDeleteSupplier] = useState<SupplierOption | null>(null)
  const [savingStatus, setSavingStatus] = useState(false)
  const [savingDelete, setSavingDelete] = useState(false)

  const base = status === 'active' ? '/suppliers/active' : status === 'disabled' ? '/suppliers/disabled' : '/suppliers'
  const { data: page, error: loadError, loading, refresh } = useApiResource<Page<SupplierOption>>(
    request,
    `${base}?page=${pageNumber}&size=${PAGE_SIZE}&sort=tradeName,asc`,
    session?.companyId,
    'Não foi possível carregar os fornecedores.',
  )
  const error = loadError

  function retryLoad() {
    setActionError('')
    refresh()
  }

  function changeStatus(next: SupplierStatus) {
    setStatus(next)
    setPageNumber(0)
    setActionError('')
  }

  async function toggleStatus() {
    if (!statusSupplier) return
    setSavingStatus(true)
    setActionError('')
    try {
      await request<void>(`/suppliers/${statusSupplier.id}/toggle-active`, { method: 'PATCH' })
      setNotice(`Fornecedor ${statusSupplier.active ? 'desativado' : 'ativado'} com sucesso.`)
      setStatusSupplier(null)
      refresh()
    } catch (reason) {
      setActionError(reason instanceof ApiError ? reason.message : 'Não foi possível atualizar a situação do fornecedor.')
      setStatusSupplier(null)
    } finally {
      setSavingStatus(false)
    }
  }

  async function permanentlyDeleteSupplier() {
    if (!deleteSupplier) return
    setSavingDelete(true)
    setDeleteError('')
    try {
      await request<void>(`/suppliers/${deleteSupplier.id}`, { method: 'DELETE' })
      setNotice('Fornecedor excluído. Os produtos associados continuam cadastrados sem fornecedor.')
      setDeleteSupplier(null)
      refresh()
    } catch (reason) {
      setDeleteError(localizeDeleteError(reason, 'Não foi possível excluir o fornecedor. Tente novamente.'))
    } finally {
      setSavingDelete(false)
    }
  }

  const totalPages = page?.totalPages ?? 0

  return <section className={styles.page}>
    <header className={`page-heading ${styles.heading}`}>
      <div><span className="eyebrow">RELACIONAMENTO</span><h1>Fornecedores</h1><p>Empresas que abastecem o estoque de {session?.companyName}.</p></div>
      <button className={`button-primary ${styles.newButton}`} type="button" onClick={() => setEditing(null)}><span aria-hidden="true">＋</span> Novo fornecedor</button>
    </header>

    {notice && <div className={styles.notice} role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label="Fechar aviso">×</button></div>}
    {error && <div className="form-alert page-alert" role="alert">{error}<button type="button" onClick={() => retryLoad()}>Tentar novamente</button></div>}
    {actionError && <div className="form-alert page-alert" role="alert">{actionError}<button type="button" onClick={() => setActionError('')}>Fechar</button></div>}

    <section className="data-card" aria-labelledby="suppliers-list-title">
      <div className={`data-card-header ${styles.cardHeader}`}>
        <div><h2 id="suppliers-list-title">Fornecedores da empresa</h2><p>{loading ? 'Carregando…' : `${page?.totalElements ?? 0} ${page?.totalElements === 1 ? 'fornecedor' : 'fornecedores'}`}</p></div>
        <div className={styles.listControls}>
          <label className={styles.statusFilter}>Situação<ThemedSelect className={styles.statusFilterSelect} label="Situação" value={status} onChange={(value) => changeStatus(value as SupplierStatus)} options={[{ value: '', label: 'Todos' }, { value: 'active', label: 'Ativos' }, { value: 'disabled', label: 'Inativos' }]} /></label>
          <button className="button-secondary" type="button" disabled={loading} onClick={() => retryLoad()}>Atualizar</button>
        </div>
      </div>

      {loading ? <div className={styles.state} role="status">Carregando fornecedores…</div> : error ? <div className={styles.state}><h3>Não foi possível carregar a lista</h3><p>Verifique sua conexão e tente novamente.</p><button className="button-secondary" type="button" onClick={() => retryLoad()}>Tentar novamente</button></div> : page?.content.length ? <>
        <div className={styles.tableWrap}><table className={styles.table}>
          <thead><tr><th>Fornecedor</th><th>CNPJ</th><th>E-mail</th><th>Telefone</th><th>Situação</th><th><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>{page.content.map((supplier) => <tr key={supplier.id}>
            <td><strong>{supplier.tradeName}</strong></td><td>{formatCnpj(supplier.cnpj)}</td><td>{supplier.email}</td><td>{formatBrazilianPhone(supplier.phone)}</td>
            <td><span className={`status-pill ${supplier.active ? 'status-active' : 'status-inactive'}`}>{supplier.active ? 'Ativo' : 'Inativo'}</span></td>
            <td><div className={styles.actions}><button className="text-action" type="button" onClick={() => setEditing(supplier)}>Editar</button><button className={`text-action ${supplier.active ? 'text-action-warning' : ''}`} type="button" onClick={() => setStatusSupplier(supplier)}>{supplier.active ? 'Desativar' : 'Ativar'}</button><button className="text-action text-action-danger" type="button" onClick={() => setDeleteSupplier(supplier)}>Excluir</button></div></td>
          </tr>)}</tbody>
        </table></div>
        <div className={styles.mobileList}>{page.content.map((supplier) => <article className={styles.mobileRow} key={supplier.id}>
          <div className={styles.mobileIdentity}><strong>{supplier.tradeName}</strong><span>CNPJ {formatCnpj(supplier.cnpj)}</span><a href={`mailto:${supplier.email}`}>{supplier.email}</a><a href={`tel:${phoneDigits(supplier.phone)}`}>{formatBrazilianPhone(supplier.phone)}</a></div>
          <span className={`status-pill ${supplier.active ? 'status-active' : 'status-inactive'}`}>{supplier.active ? 'Ativo' : 'Inativo'}</span>
          <div className={styles.actions}><button className="text-action" type="button" onClick={() => setEditing(supplier)}>Editar</button><button className={`text-action ${supplier.active ? 'text-action-warning' : ''}`} type="button" onClick={() => setStatusSupplier(supplier)}>{supplier.active ? 'Desativar' : 'Ativar'}</button><button className="text-action text-action-danger" type="button" onClick={() => setDeleteSupplier(supplier)}>Excluir</button></div>
        </article>)}</div>
        <div className={styles.pagination}><span>{page.totalElements ? `Página ${pageNumber + 1} de ${totalPages}` : 'Nenhum fornecedor'}</span><div><button className="button-secondary" type="button" disabled={loading || pageNumber === 0} onClick={() => setPageNumber((value) => Math.max(0, value - 1))}>Anterior</button><button className="button-secondary" type="button" disabled={loading || page.last || pageNumber + 1 >= totalPages} onClick={() => setPageNumber((value) => value + 1)}>Próxima</button></div></div>
      </> : <div className={styles.state}><span className={styles.emptyIcon} aria-hidden="true">▱</span><h3>{status === 'disabled' ? 'Nenhum fornecedor inativo' : status === 'active' ? 'Nenhum fornecedor ativo' : 'Nenhum fornecedor cadastrado'}</h3><p>{status ? 'Altere o filtro de situação para consultar outros fornecedores.' : 'Cadastre seus fornecedores para associá-los aos produtos e organizar o abastecimento.'}</p>{!status && <button className="button-secondary" type="button" onClick={() => setEditing(null)}>Cadastrar primeiro fornecedor</button>}</div>}
    </section>

    {editing !== undefined && <SupplierForm supplier={editing} onClose={() => setEditing(undefined)} onSaved={(created) => startTransition(() => {
      setEditing(undefined)
      setNotice(created ? 'Fornecedor cadastrado com sucesso.' : 'Dados do fornecedor atualizados com sucesso.')
      if (created) { setStatus(''); setPageNumber(0) }
      retryLoad()
    })} />}

    {statusSupplier && <Dialog labelledBy="supplier-status-title" describedBy="supplier-status-description" role="alertdialog" variant="confirmation" closeOnBackdrop={!savingStatus} closeOnEscape={!savingStatus} onClose={() => setStatusSupplier(null)}>
      <DialogConfirmationIcon>{statusSupplier.active ? '!' : '✓'}</DialogConfirmationIcon>
      <h2 id="supplier-status-title">{statusSupplier.active ? 'Desativar fornecedor?' : 'Ativar fornecedor?'}</h2>
      <p id="supplier-status-description"><strong>{statusSupplier.tradeName}</strong> {statusSupplier.active ? 'deixará de aparecer nas opções de fornecedor para novos produtos.' : 'voltará a aparecer nas opções de fornecedor para produtos.'}</p>
      <DialogFooter><button className="button-secondary" type="button" disabled={savingStatus} onClick={() => setStatusSupplier(null)}>Cancelar</button><button className={`button-primary ${statusSupplier.active ? 'button-warning' : ''}`} type="button" aria-busy={savingStatus || undefined} disabled={savingStatus} onClick={() => void toggleStatus()}>{savingStatus ? 'Salvando…' : statusSupplier.active ? 'Desativar fornecedor' : 'Ativar fornecedor'}</button></DialogFooter>
    </Dialog>}
    {deleteSupplier && <Dialog labelledBy="supplier-delete-title" describedBy="supplier-delete-description" role="alertdialog" variant="confirmation" closeOnBackdrop={!savingDelete} closeOnEscape={!savingDelete} onClose={() => { setDeleteSupplier(null); setDeleteError('') }}>
      <DialogConfirmationIcon>!</DialogConfirmationIcon>
      <h2 id="supplier-delete-title">Excluir fornecedor definitivamente?</h2>
      <p id="supplier-delete-description"><strong>{deleteSupplier.tradeName}</strong> será removido. Os produtos vinculados continuarão cadastrados, mas deixarão de possuir este fornecedor. A exclusão será bloqueada se houver histórico de movimentações de estoque; nesse caso, desative o fornecedor.</p>
      {deleteError && <DialogActionError message={deleteError} />}
      <DialogFooter><button className="button-secondary" type="button" disabled={savingDelete} onClick={() => { setDeleteSupplier(null); setDeleteError('') }}>Fechar</button><button className="button-primary button-danger" type="button" aria-busy={savingDelete || undefined} disabled={savingDelete} onClick={() => void permanentlyDeleteSupplier()}>{savingDelete ? 'Excluindo…' : deleteError ? 'Tentar novamente' : 'Excluir fornecedor'}</button></DialogFooter>
    </Dialog>}
  </section>
}

function SupplierForm({ supplier, onClose, onSaved }: { supplier: SupplierOption | null; onClose: () => void; onSaved: (created: boolean) => void }) {
  const { request } = useAuth()
  const [tradeName, setTradeName] = useState(supplier?.tradeName ?? '')
  const [cnpj, setCnpj] = useState(supplier?.cnpj ?? '')
  const [phone, setPhone] = useState(supplier?.phone ?? '')
  const [email, setEmail] = useState(supplier?.email ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const digits = cnpj.replace(/\D/g, '')
    if (digits.length !== 14) { setError('O CNPJ deve conter 14 números.'); return }
    const payload: SupplierRequest = { tradeName: tradeName.trim(), cnpj: digits, phone: phoneDigits(phone), email: email.trim() }
    setSaving(true)
    try {
      if (supplier) await request<SupplierOption>(`/suppliers/${supplier.id}`, { method: 'PUT', body: jsonBody(payload) })
      else await request<SupplierOption>('/suppliers', { method: 'POST', body: jsonBody(payload) })
      onSaved(!supplier)
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Não foi possível salvar o fornecedor. Confira os dados e tente novamente.')
    } finally {
      setSaving(false)
    }
  }

  return <Dialog labelledBy="supplier-form-title" className={styles.formDialog} closeOnBackdrop={!saving} closeOnEscape={!saving} onClose={onClose}>
    <DialogHeader><div><span className="eyebrow">RELACIONAMENTO</span><h2 id="supplier-form-title">{supplier ? 'Editar fornecedor' : 'Novo fornecedor'}</h2><p>Dados usados no cadastro de produtos e no abastecimento do estoque.</p></div><button className="icon-button" type="button" aria-label="Fechar formulário" disabled={saving} onClick={onClose}>×</button></DialogHeader>
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      {error && <div className="form-alert" role="alert">{error}</div>}
      <div className={styles.formGrid}>
        <label className={styles.wide}>Nome fantasia<input name="tradeName" autoComplete="organization" required maxLength={100} value={tradeName} onChange={(event) => setTradeName(event.target.value)} /></label>
        <label>CNPJ<input name="cnpj" inputMode="numeric" autoComplete="off" required maxLength={18} value={formatCnpj(cnpj)} aria-describedby="supplier-cnpj-hint" onChange={(event) => setCnpj(event.target.value.replace(/\D/g, '').slice(0, 14))} /><small id="supplier-cnpj-hint" className={styles.hint}>14 números, sem pontos ou traços.</small></label>
        <label>Telefone<PhoneInput name="phone" required value={phone} onChange={setPhone} /></label>
        <label className={styles.wide}>E-mail<input name="email" type="email" autoComplete="email" required maxLength={100} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      </div>
      <DialogFooter><button className="button-secondary" type="button" disabled={saving} onClick={onClose}>Cancelar</button><button className="button-primary" type="submit" aria-busy={saving || undefined} disabled={saving}>{saving ? 'Salvando…' : supplier ? 'Salvar alterações' : 'Cadastrar fornecedor'}</button></DialogFooter>
    </form>
  </Dialog>
}
