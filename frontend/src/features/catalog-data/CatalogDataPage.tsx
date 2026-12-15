import { startTransition, useMemo, useState, type FormEvent } from 'react'
import { ApiError, jsonBody } from '../../api/http'
import type { NamedOption } from '../../api/contracts'
import { useAuth } from '../../auth/useAuth'
import { Dialog, DialogConfirmationIcon, DialogFooter, DialogHeader } from '../../shared/ui/Dialog'
import { DialogActionError } from '../../shared/ui/DialogActionError'
import { localizeDeleteError } from '../../shared/errorMessages'
import { textLimits } from '../../shared/textLimits'
import { CharacterLimitedField } from '../../shared/ui/CharacterLimitedField'
import { useApiResource } from '../../shared/useApiResource'
import './catalog-data.css'

type ReferenceKind = 'categories' | 'brands'
const EMPTY_ENTRIES: NamedOption[] = []
const kindCopy: Record<ReferenceKind, { singular: string; plural: string; eyebrow: string; description: string }> = {
  categories: { singular: 'categoria', plural: 'categorias', eyebrow: 'ORGANIZAÇÃO DO CATÁLOGO', description: 'Agrupe produtos por tipo para facilitar o cadastro e a consulta.' },
  brands: { singular: 'marca', plural: 'marcas', eyebrow: 'IDENTIFICAÇÃO DE PRODUTOS', description: 'Mantenha as marcas usadas nos produtos da empresa ativa.' },
}

export function CatalogDataPage() {
  const { request, session } = useAuth()
  const [kind, setKind] = useState<ReferenceKind>('categories')
  const [actionError, setActionError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [formEntry, setFormEntry] = useState<NamedOption | null | undefined>(undefined)
  const [deleteEntry, setDeleteEntry] = useState<NamedOption | null>(null)
  const [statusEntry, setStatusEntry] = useState<NamedOption | null>(null)
  const [savingDelete, setSavingDelete] = useState(false)
  const [savingStatus, setSavingStatus] = useState(false)

  const { data: loadedEntries, error: loadError, loading, refresh } = useApiResource<NamedOption[]>(
    request,
    `/${kind}`,
    session?.companyId,
    `Não foi possível carregar ${kindCopy[kind].plural}.`,
  )
  const entries = loadedEntries ?? EMPTY_ENTRIES
  const error = loadError

  function retryLoad() {
    setActionError('')
    refresh()
  }

  const filteredEntries = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('pt-BR')
    return normalized ? entries.filter((entry) => entry.name.toLocaleLowerCase('pt-BR').includes(normalized)) : entries
  }, [entries, query])

  function changeKind(next: ReferenceKind) {
    setKind(next)
    setQuery('')
    setActionError('')
    setNotice('')
  }

  async function removeEntry() {
    if (!deleteEntry) return
    setSavingDelete(true)
    setDeleteError('')
    try {
      await request<void>(`/${kind}/${deleteEntry.id}`, { method: 'DELETE' })
      setNotice(`${kindCopy[kind].singular[0].toUpperCase()}${kindCopy[kind].singular.slice(1)} removida.`)
      setDeleteEntry(null)
      refresh()
    } catch (reason) {
      setDeleteError(localizeDeleteError(reason, `Não foi possível remover a ${kindCopy[kind].singular}. Tente novamente.`))
    } finally { setSavingDelete(false) }
  }

  async function toggleEntryStatus() {
    if (!statusEntry) return
    setSavingStatus(true)
    setActionError('')
    try {
      await request<void>(`/${kind}/${statusEntry.id}/toggle-active`, { method: 'PATCH' })
      setNotice(`${kindCopy[kind].singular[0].toUpperCase()}${kindCopy[kind].singular.slice(1)} ${statusEntry.active ? 'desativada' : 'reativada'}.`)
      setStatusEntry(null)
      refresh()
    } catch (reason) {
      setActionError(reason instanceof ApiError ? reason.message : `Não foi possível alterar a situação da ${kindCopy[kind].singular}.`)
      setStatusEntry(null)
    } finally { setSavingStatus(false) }
  }

  return <section className="page-section catalog-data-page">
    <header className="page-heading catalog-data-heading"><div><span className="eyebrow">{kindCopy[kind].eyebrow}</span><h1>Categorias e marcas</h1><p>Cadastre as referências necessárias para organizar os produtos de {session?.companyName}.</p></div><button className="button-primary" type="button" onClick={() => setFormEntry(null)}><span aria-hidden="true">＋</span> Nova {kindCopy[kind].singular}</button></header>
    {notice && <div className="operations-notice" role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label="Fechar aviso">×</button></div>}
    {error && <div className="form-alert page-alert" role="alert">{error}<button type="button" onClick={() => retryLoad()}>Tentar novamente</button></div>}
    {actionError && <div className="form-alert page-alert" role="alert">{actionError}<button type="button" onClick={() => setActionError('')}>Fechar</button></div>}
    <section className="data-card">
      <div className="data-card-header catalog-data-card-header"><div><h2>Referências do catálogo</h2><p>{loading ? 'Carregando…' : `${entries.length} ${kindCopy[kind].plural}`}</p></div><button className="button-secondary catalog-refresh" type="button" disabled={loading} onClick={() => retryLoad()}><span aria-hidden="true">↻</span> Atualizar</button></div>
      <div className="catalog-data-toolbar"><div className="catalog-data-tabs" role="tablist" aria-label="Tipo de referência"><button role="tab" aria-selected={kind === 'categories'} className={kind === 'categories' ? 'selected' : ''} onClick={() => changeKind('categories')}>Categorias</button><button role="tab" aria-selected={kind === 'brands'} className={kind === 'brands' ? 'selected' : ''} onClick={() => changeKind('brands')}>Marcas</button></div><label className="catalog-search">Buscar nesta lista<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Buscar ${kindCopy[kind].plural}`} /></label></div>
      {loading ? <div className="operations-state" role="status">Carregando {kindCopy[kind].plural}…</div> : error ? <div className="operations-state"><h3>Não foi possível carregar a lista</h3><p>Verifique sua conexão e tente novamente.</p><button className="button-secondary" type="button" onClick={() => retryLoad()}>Tentar novamente</button></div> : filteredEntries.length ? <>
        <div className="catalog-data-table-wrap"><table className="catalog-data-table"><thead><tr><th>Nome</th><th>Situação</th><th><span className="sr-only">Ações</span></th></tr></thead><tbody>{filteredEntries.map((entry) => <tr key={entry.id}><td><strong>{entry.name}</strong></td><td className="catalog-reference-note"><span className={`status-pill ${entry.active ? 'status-active' : 'status-inactive'}`}>{entry.active ? 'Ativa' : 'Inativa'}</span><span>{entry.active ? 'Disponível para produtos' : 'Indisponível para produtos'}</span></td><td><div className="catalog-data-actions"><button className="text-action" type="button" onClick={() => setFormEntry(entry)}>Editar</button><button className={`text-action ${entry.active ? 'text-action-warning' : ''}`} type="button" onClick={() => setStatusEntry(entry)}>{entry.active ? 'Desativar' : 'Reativar'}</button><button className="text-action text-action-danger" type="button" onClick={() => setDeleteEntry(entry)}>Excluir</button></div></td></tr>)}</tbody></table></div>
        <div className="catalog-data-mobile-list">{filteredEntries.map((entry) => <article className="catalog-data-mobile-row" key={entry.id}><div><strong>{entry.name}</strong><div className="catalog-reference-note"><span className={`status-pill ${entry.active ? 'status-active' : 'status-inactive'}`}>{entry.active ? 'Ativa' : 'Inativa'}</span><small>{entry.active ? 'Disponível para produtos' : 'Indisponível para produtos'}</small></div></div><div className="catalog-data-actions"><button className="text-action" type="button" onClick={() => setFormEntry(entry)}>Editar</button><button className={`text-action ${entry.active ? 'text-action-warning' : ''}`} type="button" onClick={() => setStatusEntry(entry)}>{entry.active ? 'Desativar' : 'Reativar'}</button><button className="text-action text-action-danger" type="button" onClick={() => setDeleteEntry(entry)}>Excluir</button></div></article>)}</div>
        <div className="catalog-data-count">{filteredEntries.length === entries.length ? `${entries.length} ${kindCopy[kind].plural}` : `${filteredEntries.length} de ${entries.length} ${kindCopy[kind].plural}`}</div>
      </> : <div className="operations-state"><span className="operations-empty-icon" aria-hidden="true">◇</span><h3>{query ? `Nenhuma ${kindCopy[kind].singular} encontrada` : `Nenhuma ${kindCopy[kind].singular} cadastrada`}</h3><p>{query ? 'Tente outro nome ou limpe a busca.' : `Cadastre uma ${kindCopy[kind].singular} para liberar o cadastro de produtos.`}</p>{!query && <button className="button-secondary" type="button" onClick={() => setFormEntry(null)}>Cadastrar {kindCopy[kind].singular}</button>}</div>}
    </section>
    {formEntry !== undefined && <ReferenceForm kind={kind} entry={formEntry} onClose={() => setFormEntry(undefined)} onSaved={(saved) => startTransition(() => { setFormEntry(undefined); setNotice(`${kindCopy[kind].singular[0].toUpperCase()}${kindCopy[kind].singular.slice(1)} ${saved ? 'atualizada' : 'cadastrada'} com sucesso.`); retryLoad() })} />}
    {deleteEntry && <Dialog labelledBy="reference-delete-title" role="alertdialog" variant="confirmation" closeOnBackdrop={false} onClose={() => { setDeleteEntry(null); setDeleteError('') }}><DialogConfirmationIcon>!</DialogConfirmationIcon><h2 id="reference-delete-title">Excluir {kindCopy[kind].singular} definitivamente?</h2><p><strong>{deleteEntry.name}</strong> só pode ser excluída se não houver produtos vinculados. Reclassifique os produtos antes; se quiser preservar o cadastro, desative a referência.</p>{deleteError && <DialogActionError message={deleteError} />}<DialogFooter><button className="button-secondary" type="button" disabled={savingDelete} onClick={() => { setDeleteEntry(null); setDeleteError('') }}>Fechar</button><button className="button-primary button-danger" type="button" disabled={savingDelete} onClick={() => void removeEntry()}>{savingDelete ? 'Excluindo…' : deleteError ? 'Tentar novamente' : `Excluir ${kindCopy[kind].singular}`}</button></DialogFooter></Dialog>}
    {statusEntry && <Dialog labelledBy="reference-status-title" role="alertdialog" variant="confirmation" closeOnBackdrop={false} onClose={() => setStatusEntry(null)}><DialogConfirmationIcon>{statusEntry.active ? '!' : '✓'}</DialogConfirmationIcon><h2 id="reference-status-title">{statusEntry.active ? 'Desativar' : 'Reativar'} {kindCopy[kind].singular}?</h2><p><strong>{statusEntry.name}</strong> só pode ter sua situação alterada quando nenhum produto estiver vinculado. Reclassifique os produtos primeiro; uma referência inativa não poderá ser escolhida em novos produtos.</p><DialogFooter><button className="button-secondary" type="button" disabled={savingStatus} onClick={() => setStatusEntry(null)}>Cancelar</button><button className={`button-primary ${statusEntry.active ? 'button-warning' : ''}`} type="button" aria-busy={savingStatus || undefined} disabled={savingStatus} onClick={() => void toggleEntryStatus()}>{savingStatus ? 'Salvando…' : statusEntry.active ? 'Desativar' : 'Reativar'}</button></DialogFooter></Dialog>}
  </section>
}

function ReferenceForm({ kind, entry, onClose, onSaved }: { kind: ReferenceKind; entry: NamedOption | null; onClose: () => void; onSaved: (updated: boolean) => void }) {
  const { request } = useAuth()
  const [name, setName] = useState(entry?.name ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const copy = kindCopy[kind]

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      await request<NamedOption>(entry ? `/${kind}/${entry.id}` : `/${kind}`, { method: entry ? 'PUT' : 'POST', body: jsonBody({ name: name.trim() }) })
      onSaved(Boolean(entry))
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : `Não foi possível salvar a ${copy.singular}.`)
    } finally { setSaving(false) }
  }

  return <Dialog labelledBy="reference-form-title" className="reference-form-dialog" closeOnBackdrop={!saving} closeOnEscape={!saving} onClose={onClose}><DialogHeader><div><span className="eyebrow">{copy.eyebrow}</span><h2 id="reference-form-title">{entry ? `Editar ${copy.singular}` : `Nova ${copy.singular}`}</h2><p>Use um nome fácil de reconhecer no catálogo.</p></div><button className="icon-button" type="button" aria-label="Fechar formulário" disabled={saving} onClick={onClose}>×</button></DialogHeader><form className="reference-form" onSubmit={(event) => void submit(event)}>{error && <div className="form-alert" role="alert">{error}</div>}<CharacterLimitedField as="input" className="reference-limited-field" id="reference-name" label={`Nome da ${copy.singular}`} name="name" required maxLength={textLimits.catalogLabel} countMode="near-limit-or-focus" value={name} onChange={setName} placeholder={kind === 'categories' ? 'Ex.: Bebidas' : 'Ex.: Serra Alta'} /><DialogFooter><button className="button-secondary" type="button" disabled={saving} onClick={onClose}>Cancelar</button><button className="button-primary" type="submit" aria-busy={saving || undefined} disabled={saving || !name.trim()}>{saving ? 'Salvando…' : entry ? 'Salvar alterações' : `Cadastrar ${copy.singular}`}</button></DialogFooter></form></Dialog>
}
