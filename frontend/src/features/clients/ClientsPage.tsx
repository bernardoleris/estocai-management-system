import { startTransition, useState, type FormEvent } from 'react'
import { ApiError, jsonBody } from '../../api/http'
import type { Client, ClientAddress, ClientRequest, Page } from '../../api/contracts'
import { useAuth } from '../../auth/useAuth'
import { Dialog, DialogConfirmationIcon, DialogFooter, DialogHeader } from '../../shared/ui/Dialog'
import { DialogActionError } from '../../shared/ui/DialogActionError'
import { localizeDeleteError } from '../../shared/errorMessages'
import { ThemedSelect } from '../../shared/ui/ThemedSelect'
import { formatDocument } from '../../shared/formatters'
import { formatBrazilianPhone, phoneDigits } from '../../shared/phone'
import { PhoneInput } from '../../shared/ui/PhoneInput'
import { useApiResource } from '../../shared/useApiResource'
import styles from './ClientsPage.module.css'

const PAGE_SIZE = 20
const today = new Date()
const maxBirthDate = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-')
function formatPhone(value: string | null) {
  if (!value) return '—'
  return formatBrazilianPhone(value)
}

export function ClientsPage() {
  const { request, session } = useAuth()
  const canManageClientStatus = session?.role === 'COMPANY_OWNER' || session?.role === 'ADMIN'
  const [pageNumber, setPageNumber] = useState(0)
  const [actionError, setActionError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingClient, setEditingClient] = useState<Client | null | undefined>(undefined)
  const [statusClient, setStatusClient] = useState<Client | null>(null)
  const [deleteClient, setDeleteClient] = useState<Client | null>(null)
  const [savingStatus, setSavingStatus] = useState(false)
  const [savingDelete, setSavingDelete] = useState(false)

  const { data: page, error: loadError, loading, refresh } = useApiResource<Page<Client>>(
    request,
    `/clients?page=${pageNumber}&size=${PAGE_SIZE}&sort=id,desc`,
    session?.companyId,
    'Não foi possível carregar os clientes.',
  )
  const error = loadError

  function retryLoad() {
    setActionError('')
    refresh()
  }

  async function toggleStatus() {
    if (!statusClient) return
    setSavingStatus(true)
    setActionError('')
    try {
      await request<void>(`/clients/${statusClient.id}/toggle-active`, { method: 'PATCH' })
      setNotice(`Cliente ${statusClient.active ? 'desativado' : 'ativado'} com sucesso.`)
      setStatusClient(null)
      refresh()
    } catch (reason) {
      setActionError(reason instanceof ApiError ? reason.message : 'Não foi possível atualizar a situação do cliente.')
      setStatusClient(null)
    } finally {
      setSavingStatus(false)
    }
  }

  async function permanentlyDeleteClient() {
    if (!deleteClient) return
    setSavingDelete(true)
    setDeleteError('')
    try {
      await request<void>(`/clients/${deleteClient.id}`, { method: 'DELETE' })
      setNotice('Cliente excluído permanentemente.')
      setDeleteClient(null)
      refresh()
    } catch (reason) {
      setDeleteError(localizeDeleteError(reason, 'Não foi possível excluir o cliente. Tente novamente.'))
    } finally {
      setSavingDelete(false)
    }
  }

  const totalPages = page?.totalPages ?? 0

  return <section className={styles.page}>
    <header className={`page-heading ${styles.heading}`}>
      <div>
        <span className="eyebrow">RELACIONAMENTO</span>
        <h1>Clientes</h1>
        <p>Contatos que podem ser associados às vendas de {session?.companyName}.</p>
      </div>
      <button className={`button-primary ${styles.newButton}`} type="button" onClick={() => setEditingClient(null)}>
        <span aria-hidden="true">＋</span> Novo cliente
      </button>
    </header>

    {notice && <div className={styles.notice} role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label="Fechar aviso">×</button></div>}
    {error && <div className="form-alert page-alert" role="alert">{error}<button type="button" onClick={() => retryLoad()}>Tentar novamente</button></div>}
    {actionError && <div className="form-alert page-alert" role="alert">{actionError}<button type="button" onClick={() => setActionError('')}>Fechar</button></div>}

    <section className="data-card" aria-labelledby="clients-list-title">
      <div className="data-card-header">
        <div><h2 id="clients-list-title">Clientes da empresa</h2><p>{loading ? 'Carregando…' : `${page?.totalElements ?? 0} ${page?.totalElements === 1 ? 'cliente' : 'clientes'}`}</p></div>
        <button className="button-secondary" type="button" disabled={loading} onClick={() => retryLoad()}><span aria-hidden="true">↻</span> Atualizar</button>
      </div>

      {loading ? <div className={styles.state} role="status">Carregando clientes…</div> : error ? <div className={styles.state}><h3>Não foi possível carregar a lista</h3><p>Verifique sua conexão e tente novamente.</p><button className="button-secondary" type="button" onClick={() => retryLoad()}>Tentar novamente</button></div> : page?.content.length ? <>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Cliente</th><th>Documento</th><th>E-mail</th><th>Telefone</th><th>Situação</th><th><span className="sr-only">Ações</span></th></tr></thead>
            <tbody>{page.content.map((client) => <tr key={client.id}>
              <td><strong>{client.firstName} {client.lastName}</strong></td>
              <td>{client.documentType} · {formatDocument(client.documentType, client.documentNumber)}</td>
              <td>{client.email}</td>
              <td>{formatPhone(client.phone)}</td>
              <td><span className={`status-pill ${client.active ? 'status-active' : 'status-inactive'}`}>{client.active ? 'Ativo' : 'Inativo'}</span></td>
              <td><div className={styles.actions}><button className="text-action" type="button" onClick={() => setEditingClient(client)}>Editar</button>{canManageClientStatus && <><button className={`text-action ${client.active ? 'text-action-warning' : ''}`} type="button" onClick={() => setStatusClient(client)}>{client.active ? 'Desativar' : 'Ativar'}</button><button className="text-action text-action-danger" type="button" onClick={() => setDeleteClient(client)}>Excluir</button></>}</div></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className={styles.mobileList}>{page.content.map((client) => <article className={styles.mobileRow} key={client.id}>
          <div className={styles.mobileIdentity}><strong>{client.firstName} {client.lastName}</strong><span>{client.documentType} · {formatDocument(client.documentType, client.documentNumber)}</span><a href={`mailto:${client.email}`}>{client.email}</a><span>{formatPhone(client.phone)}</span></div>
          <span className={`status-pill ${client.active ? 'status-active' : 'status-inactive'}`}>{client.active ? 'Ativo' : 'Inativo'}</span>
          <div className={styles.actions}><button className="text-action" type="button" onClick={() => setEditingClient(client)}>Editar</button>{canManageClientStatus && <><button className={`text-action ${client.active ? 'text-action-warning' : ''}`} type="button" onClick={() => setStatusClient(client)}>{client.active ? 'Desativar' : 'Ativar'}</button><button className="text-action text-action-danger" type="button" onClick={() => setDeleteClient(client)}>Excluir</button></>}</div>
        </article>)}</div>
        <div className={styles.pagination}>
          <span>{page?.totalElements ? `Página ${pageNumber + 1} de ${totalPages}` : 'Nenhum cliente'}</span>
          <div><button className="button-secondary" type="button" disabled={loading || pageNumber === 0} onClick={() => setPageNumber((value) => Math.max(0, value - 1))}>Anterior</button><button className="button-secondary" type="button" disabled={loading || !page || page.last || pageNumber + 1 >= totalPages} onClick={() => setPageNumber((value) => value + 1)}>Próxima</button></div>
        </div>
      </> : <div className={styles.state}><span className={styles.emptyIcon} aria-hidden="true">♙</span><h3>Nenhum cliente cadastrado</h3><p>Cadastre seus clientes para associá-los às vendas e manter os contatos organizados.</p><button className="button-secondary" type="button" onClick={() => setEditingClient(null)}>Cadastrar primeiro cliente</button></div>}
    </section>

    {editingClient !== undefined && <ClientForm client={editingClient} onClose={() => setEditingClient(undefined)} onSaved={(created) => startTransition(() => {
      setEditingClient(undefined)
      setNotice(created ? 'Cliente cadastrado com sucesso.' : 'Dados do cliente atualizados com sucesso.')
      if (created) setPageNumber(0)
      retryLoad()
    })} />}

    {statusClient && <Dialog labelledBy="client-status-title" describedBy="client-status-description" role="alertdialog" variant="confirmation" closeOnBackdrop={!savingStatus} closeOnEscape={!savingStatus} onClose={() => setStatusClient(null)}>
      <DialogConfirmationIcon>{statusClient.active ? '!' : '✓'}</DialogConfirmationIcon>
      <h2 id="client-status-title">{statusClient.active ? 'Desativar cliente?' : 'Ativar cliente?'}</h2>
      <p id="client-status-description"><strong>{statusClient.firstName} {statusClient.lastName}</strong> {statusClient.active ? 'não poderá ser selecionado em novas vendas.' : 'voltará a ficar disponível para novas vendas.'}</p>
      <DialogFooter><button className="button-secondary" type="button" disabled={savingStatus} onClick={() => setStatusClient(null)}>Cancelar</button><button className={`button-primary ${statusClient.active ? 'button-warning' : ''}`} type="button" aria-busy={savingStatus || undefined} disabled={savingStatus} onClick={() => void toggleStatus()}>{savingStatus ? 'Salvando…' : statusClient.active ? 'Desativar cliente' : 'Ativar cliente'}</button></DialogFooter>
    </Dialog>}
    {deleteClient && <Dialog labelledBy="client-delete-title" describedBy="client-delete-description" role="alertdialog" variant="confirmation" closeOnBackdrop={!savingDelete} closeOnEscape={!savingDelete} onClose={() => { setDeleteClient(null); setDeleteError('') }}>
      <DialogConfirmationIcon>!</DialogConfirmationIcon>
      <h2 id="client-delete-title">Excluir cliente definitivamente?</h2>
      <p id="client-delete-description"><strong>{deleteClient.firstName} {deleteClient.lastName}</strong> só pode ser excluído se não houver vendas. {deleteClient.address ? 'O endereço associado também será removido.' : ''} Se houver vendas, desative o cadastro para preservar o histórico.</p>
      {deleteError && <DialogActionError message={deleteError} />}
      <DialogFooter><button className="button-secondary" type="button" disabled={savingDelete} onClick={() => { setDeleteClient(null); setDeleteError('') }}>Fechar</button><button className="button-primary button-danger" type="button" aria-busy={savingDelete || undefined} disabled={savingDelete} onClick={() => void permanentlyDeleteClient()}>{savingDelete ? 'Excluindo…' : deleteError ? 'Tentar novamente' : 'Excluir cliente'}</button></DialogFooter>
    </Dialog>}
  </section>
}

function ClientForm({ client, onClose, onSaved }: { client: Client | null; onClose: () => void; onSaved: (created: boolean) => void }) {
  const { request } = useAuth()
  const [firstName, setFirstName] = useState(client?.firstName ?? '')
  const [lastName, setLastName] = useState(client?.lastName ?? '')
  const [email, setEmail] = useState(client?.email ?? '')
  const [phone, setPhone] = useState(client?.phone ?? '')
  const [documentType, setDocumentType] = useState<Client['documentType']>(client?.documentType ?? 'CPF')
  const [documentNumber, setDocumentNumber] = useState(client?.documentNumber ?? '')
  const [birthDate, setBirthDate] = useState(client?.birthDate ?? '')
  const [addressEnabled, setAddressEnabled] = useState(Boolean(client?.address))
  const [street, setStreet] = useState(client?.address?.street ?? '')
  const [number, setNumber] = useState(client?.address?.number ?? '')
  const [complement, setComplement] = useState(client?.address?.complement ?? '')
  const [neighborhood, setNeighborhood] = useState(client?.address?.neighborhood ?? '')
  const [city, setCity] = useState(client?.address?.city ?? '')
  const [state, setState] = useState(client?.address?.state ?? '')
  const [zipCode, setZipCode] = useState(client?.address?.zipCode ?? '')
  const [error, setError] = useState('')
  const [documentError, setDocumentError] = useState('')
  const [saving, setSaving] = useState(false)

  function setDocumentTypeAndClear(next: Client['documentType']) {
    setDocumentType(next)
    setDocumentNumber('')
    setDocumentError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const digits = documentNumber.replace(/\D/g, '')
    const requiredDigits = documentType === 'CPF' ? 11 : 14
    if (digits.length !== requiredDigits) {
      setDocumentError(`${documentType} deve conter ${requiredDigits} números.`)
      return
    }
    const addressFields = [street, number, neighborhood, city, state, zipCode]
    if (addressEnabled && addressFields.some((value) => !value.trim())) {
      setError('Preencha todos os campos obrigatórios do endereço ou desmarque a opção de endereço.')
      return
    }
    if (addressEnabled && (state.trim().length !== 2 || zipCode.replace(/\D/g, '').length !== 8)) {
      setError('Informe a UF com 2 letras e o CEP com 8 números.')
      return
    }

    const address: Omit<ClientAddress, 'id'> | undefined = addressEnabled ? {
      street: street.trim(), number: number.trim(), complement: complement.trim() || null,
      neighborhood: neighborhood.trim(), city: city.trim(), state: state.trim().toUpperCase(), zipCode: zipCode.replace(/\D/g, ''),
    } : undefined
    const payload: ClientRequest = {
      firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim(), phone: phoneDigits(phone) || null,
      documentType, documentNumber: digits, birthDate: birthDate || null,
      ...(address && !client ? { address } : {}),
    }

    setSaving(true)
    try {
      if (client) {
        await request<Client>(`/clients/${client.id}`, { method: 'PUT', body: jsonBody(payload) })
        if (address) {
          const method = client.address ? 'PUT' : 'POST'
          await request<ClientAddress>(`/clients/${client.id}/address`, { method, body: jsonBody(address) })
        } else if (client.address) {
          await request<void>(`/clients/${client.id}/address`, { method: 'DELETE' })
        }
      } else {
        await request<Client>('/clients', { method: 'POST', body: jsonBody(payload) })
      }
      onSaved(Boolean(client))
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Não foi possível salvar o cliente. Confira os dados e tente novamente.')
    } finally {
      setSaving(false)
    }
  }

  return <Dialog labelledBy="client-form-title" className={styles.formDialog} closeOnBackdrop={!saving} closeOnEscape={!saving} onClose={onClose}>
    <DialogHeader><div><span className="eyebrow">RELACIONAMENTO</span><h2 id="client-form-title">{client ? 'Editar cliente' : 'Novo cliente'}</h2><p>Os dados são usados para identificar o cliente nas vendas.</p></div><button className="icon-button" type="button" aria-label="Fechar formulário" disabled={saving} onClick={onClose}>×</button></DialogHeader>
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      {error && <div className="form-alert" role="alert">{error}</div>}
      <div className={styles.formGrid}>
        <label>Nome<input required maxLength={80} value={firstName} onChange={(event) => setFirstName(event.target.value)} /></label>
        <label>Sobrenome<input required maxLength={80} value={lastName} onChange={(event) => setLastName(event.target.value)} /></label>
        <label className={styles.spanTwo}>E-mail<input type="email" required maxLength={50} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Telefone <span className={styles.optional}>opcional</span><PhoneInput value={phone} onChange={setPhone} /></label>
        <label>Data de nascimento <span className={styles.optional}>opcional</span><input type="date" max={maxBirthDate} value={birthDate} onChange={(event) => setBirthDate(event.target.value)} /></label>
        <label>Tipo de documento<ThemedSelect className={styles.documentTypeSelect} label="Tipo de documento" value={documentType} onChange={(value) => setDocumentTypeAndClear(value as Client['documentType'])} options={[{ value: 'CPF', label: 'CPF' }, { value: 'CNPJ', label: 'CNPJ' }]} /></label>
        <label className={styles.documentField}>Número do documento<input id="client-document-number" inputMode="numeric" autoComplete="off" required maxLength={documentType === 'CPF' ? 14 : 18} value={formatDocument(documentType, documentNumber)} aria-invalid={Boolean(documentError)} aria-describedby={documentError ? 'client-document-number-error' : undefined} onChange={(event) => { setDocumentNumber(event.target.value.replace(/\D/g, '').slice(0, documentType === 'CPF' ? 11 : 14)); setDocumentError('') }} />{documentError && <span id="client-document-number-error" className={styles.fieldError} role="alert">{documentError}</span>}</label>
      </div>
      <label className={styles.addressToggle}><input type="checkbox" checked={addressEnabled} onChange={(event) => setAddressEnabled(event.target.checked)} /> Incluir endereço <span className={styles.optional}>opcional</span></label>
      {addressEnabled && <fieldset className={styles.addressFields}><legend>Endereço</legend>
        <label className={styles.spanTwo}>Rua<input required maxLength={100} value={street} onChange={(event) => setStreet(event.target.value)} /></label>
        <label>Número<input required maxLength={10} value={number} onChange={(event) => setNumber(event.target.value)} /></label>
        <label>Complemento <span className={styles.optional}>opcional</span><input maxLength={50} value={complement} onChange={(event) => setComplement(event.target.value)} /></label>
        <label>Bairro<input required maxLength={100} value={neighborhood} onChange={(event) => setNeighborhood(event.target.value)} /></label>
        <label>Cidade<input required maxLength={100} value={city} onChange={(event) => setCity(event.target.value)} /></label>
        <label>UF<input required minLength={2} maxLength={2} value={state} onChange={(event) => setState(event.target.value.replace(/[^a-z]/gi, '').toUpperCase())} /></label>
        <label>CEP<input required inputMode="numeric" maxLength={9} value={zipCode} onChange={(event) => setZipCode(event.target.value.replace(/\D/g, '').slice(0, 8))} /></label>
      </fieldset>}
      <DialogFooter><button className="button-secondary" type="button" disabled={saving} onClick={onClose}>Cancelar</button><button className="button-primary" type="submit" aria-busy={saving || undefined} disabled={saving}>{saving ? 'Salvando…' : client ? 'Salvar alterações' : 'Cadastrar cliente'}</button></DialogFooter>
    </form>
  </Dialog>
}
