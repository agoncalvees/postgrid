'use client'

import { Building07, CheckCircle, Copy01, Edit01, Plus, SearchLg, Send01, Trash01, UserCheck01, UserPlus01, UserX01, XClose } from '@untitledui/icons'
import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useMemo, useRef, useState, type FC } from 'react'
import { Table, TableCard } from '@/components/application/table/table'
import { EmptyState } from '@/components/application/empty-state/empty-state'
import { Avatar } from '@/components/base/avatar/avatar'
import { Badge, BadgeWithDot } from '@/components/base/badges/badges'
import { Button } from '@/components/base/buttons/button'
import { ButtonUtility } from '@/components/base/buttons/button-utility'
import { Dropdown } from '@/components/base/dropdown/dropdown'
import { Input } from '@/components/base/input/input'
import { PageHeading } from '@/components/page-heading'
import { CommandForm } from '@/components/redesign/admin-command'
import { redesignCopy as ui } from '@/components/redesign/copy'
import { FormModal } from '@/components/redesign/form-modal'
import { NativeSelect, type SelectChoice } from '@/components/redesign/native-select'
import { normalize, paginate, TablePagination } from '@/components/redesign/table-pagination'
import { adminMessages as copy } from '@/i18n/admin-messages'
import { messages } from '@/i18n/pt-BR'
import type { AdminCommand } from '@/lib/admin-contract'
import { Tab as UiTab, TabList, TabPanel, Tabs as UiTabs } from '@/components/application/tabs/tabs'
import { CompanyFields, NewCompanyFields } from './company-fields'

type Company = SelectChoice & { slug: string }
type Manager = { userId: string; name: string; email: string; active: boolean; companies: SelectChoice[] }
type Invite = { id: string; name: string; email: string; expiresAt: string }
type Tab = 'companies' | 'managers' | 'invites'
type Dialog =
  | { kind: 'company.create' } | { kind: 'company.edit'; company: Company }
  | { kind: 'manager.create' } | { kind: 'manager.invite' } | { kind: 'manager.manage'; userId: string }
  | { kind: 'invite.revoke'; invite: Invite }

const org = copy.companies
const mgr = copy.managers
const page = messages.pages.companies
const PAGE_SIZE = 10
const newCompany = 'Nova empresa'
const tabActions = {
  companies: { kind: 'company.create', label: newCompany, icon: Plus },
  managers: { kind: 'manager.create', label: 'Novo gestor', icon: UserPlus01 },
  invites: { kind: 'manager.invite', label: mgr.invite, icon: Send01 },
} as const
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

function field(data: FormData, key: string) {
  return String(data.get(key) ?? '')
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase() || '?'
}

/* ---------- Blocos de interface ---------- */

function Notice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return <div role="status" className="mb-4 flex items-center gap-3 rounded-xl bg-success-primary px-4 py-3 text-sm font-medium text-success-primary ring-1 ring-success_subtle ring-inset">
    <CheckCircle className="size-5 shrink-0 text-fg-success-secondary" aria-hidden="true" />
    <span className="flex-1">{text}</span>
    <ButtonUtility size="xs" color="tertiary" icon={XClose} tooltip={ui.dialog.close} onPress={onDismiss} />
  </div>
}

function useTableSearch() {
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState(1)
  const input = useRef<HTMLInputElement>(null)
  const inputRef = useCallback((element: HTMLInputElement | null) => { input.current = element }, [])

  function change(value: string) {
    setQuery(value)
    setCurrent(1)
  }

  function clear() {
    change('')
    input.current?.focus()
  }

  return { inputRef, query, term: normalize(query.trim()), current, setCurrent, change, clear }
}

function SearchField({ search: { inputRef, query, change }, placeholder }: { search: ReturnType<typeof useTableSearch>; placeholder: string }) {
  return <Input ref={inputRef} size="sm" icon={SearchLg} aria-label={ui.table.search} placeholder={placeholder}
    value={query} onChange={change} className="w-full md:max-w-72" />
}

function TableEmpty({ icon = SearchLg, title, description, onClear, illustrated }: {
  icon?: FC<{ className?: string }>; title: string; description: string; onClear?: () => void; illustrated?: boolean
}) {
  return <EmptyState size="sm" className="px-4 py-10 sm:py-12">
    <EmptyState.Header pattern="none">
      {illustrated
        ? <Image src="/illustrations/empresas-vazio.svg" alt="" width={148} height={96} unoptimized />
        : <EmptyState.FeaturedIcon icon={icon} color="gray" theme="modern" />}
    </EmptyState.Header>
    <div className="flex max-w-80 flex-col items-center gap-1 text-center">
      <p className="text-md font-semibold text-primary">{title}</p>
      <EmptyState.Description>{description}</EmptyState.Description>
    </div>
    {onClear && <EmptyState.Footer className="mt-4">
      <Button color="secondary" size="sm" onPress={onClear}>Limpar busca</Button>
    </EmptyState.Footer>}
  </EmptyState>
}

function CompaniesTable({ companies, managers, canManage, onEdit }: {
  companies: Company[]; managers: Manager[] | null; canManage: boolean; onEdit: (company: Company) => void
}) {
  const search = useTableSearch()
  const { term } = search
  const [copyStatus, setCopyStatus] = useState<{ slug: string; ok: boolean } | null>(null)
  const linked = useMemo(() => {
    const counts = new Map<string, number>()
    for (const manager of managers ?? []) if (manager.active) for (const item of manager.companies) counts.set(item.id, (counts.get(item.id) ?? 0) + 1)
    return counts
  }, [managers])
  const filtered = useMemo(() => term
    ? companies.filter(item => normalize(`${item.name} ${item.slug}`).includes(term))
    : companies, [companies, term])
  const { rows, total, current: pageNumber } = paginate(filtered, search.current, PAGE_SIZE)

  async function copyIdentifier(slug: string) {
    try {
      await navigator.clipboard.writeText(slug)
      setCopyStatus({ slug, ok: true })
    } catch {
      setCopyStatus({ slug, ok: false })
    }
  }

  return <TableCard.Root size="sm">
    <TableCard.Header title={canManage ? 'Empresas cadastradas' : 'Empresas vinculadas'} badge={String(companies.length)}
      className="md:items-center"
      contentTrailing={<SearchField search={search} placeholder="Buscar por nome ou identificador" />} />
    <p role="status" className="sr-only">
      {copyStatus && (copyStatus.ok ? `Identificador ${copyStatus.slug} copiado.` : 'Selecione o identificador para copiar manualmente.')}
    </p>
    <Table aria-label={page.title}>
      <Table.Header>
        <Table.Head id="name" label={copy.company} isRowHeader className="max-sm:px-3 sm:w-[42%]" />
        <Table.Head id="slug" label={org.slug} className="max-sm:hidden" />
        {managers && <Table.Head id="managers" label={ui.companies.managersColumn} className="hidden w-36 md:table-cell" />}
        <Table.Head id="actions" className="w-px px-2 sm:px-4"><span className="sr-only">{ui.table.actions}</span></Table.Head>
      </Table.Header>
      <Table.Body items={rows} renderEmptyState={() => term ? <TableEmpty title={ui.companies.emptyFilter}
        description="Busque outro nome ou identificador." onClear={search.clear} />
        : <TableEmpty icon={Building07} illustrated={canManage}
          title={canManage ? ui.companies.emptyTitle : 'Nenhuma empresa vinculada'}
          description={canManage ? ui.companies.emptyDescription : 'Solicite ao administrador o vínculo com uma empresa.'} />}>
        {company => <Table.Row id={company.id} className="h-12">
          <Table.Cell className="py-2 max-sm:px-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-primary text-xs font-medium text-brand-secondary">
                {initials(company.name)}
              </span>
              <div className="min-w-0">
                <Link href={`/empresas/${company.id}`} className="font-medium wrap-anywhere text-primary hover:text-brand-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">
                  {company.name}
                </Link>
                <code title={company.slug} className="line-clamp-2 text-xs wrap-anywhere text-tertiary sm:hidden">{company.slug}</code>
              </div>
            </div>
          </Table.Cell>
          <Table.Cell className="py-2 max-sm:hidden">
            <code title={company.slug} className="line-clamp-2 font-mono text-xs wrap-anywhere text-tertiary sm:text-sm">{company.slug}</code>
          </Table.Cell>
          {managers && <Table.Cell className="hidden py-2 whitespace-nowrap md:table-cell">
            {linked.get(company.id) ? <Badge type="pill-color" color="gray" size="sm">{linked.get(company.id)}</Badge> : <span className="text-quaternary">{ui.companies.noManagers}</span>}
          </Table.Cell>}
          <Table.Cell className="px-2 py-2 sm:px-4">
            <div className="flex items-center justify-end gap-0.5 sm:gap-1">
              <ButtonUtility size="xs" color="tertiary" className="shrink-0" aria-label={`Copiar identificador de ${company.name}`}
                icon={copyStatus?.slug === company.slug && copyStatus.ok ? CheckCircle : Copy01}
                tooltip={copyStatus?.slug === company.slug
                  ? copyStatus.ok ? 'Identificador copiado' : 'Selecione o identificador para copiar'
                  : 'Copiar identificador'}
                onPress={() => void copyIdentifier(company.slug)} />
              {canManage && <Dropdown.Root>
                <Dropdown.DotsButton aria-label={ui.table.actions + ' de ' + company.name} />
                <Dropdown.Popover>
                  <Dropdown.Menu aria-label={ui.table.actions}>
                    <Dropdown.Item icon={Edit01} onAction={() => onEdit(company)}>{copy.edit}</Dropdown.Item>
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown.Root>}
            </div>
          </Table.Cell>
        </Table.Row>}
      </Table.Body>
    </Table>
    {rows.length > 0 && <TablePagination page={pageNumber} total={total} count={filtered.length} onPageChange={search.setCurrent} />}
  </TableCard.Root>
}

function ManagersTable({ managers, onManage }: { managers: Manager[]; onManage: (manager: Manager) => void }) {
  const search = useTableSearch()
  const { term } = search
  const filtered = useMemo(() => term
    ? managers.filter(item => normalize(`${item.name} ${item.email} ${item.companies.map(c => c.name).join(' ')}`).includes(term))
    : managers, [managers, term])
  const { rows, total, current: pageNumber } = paginate(filtered, search.current, PAGE_SIZE)

  return <TableCard.Root size="sm">
    <TableCard.Header title={mgr.roster} badge={String(managers.length)} className="md:items-center"
      contentTrailing={<SearchField search={search} placeholder="Buscar por nome, e-mail ou empresa" />} />
    <Table aria-label={mgr.roster}>
      <Table.Header>
        <Table.Head id="person" label={ui.managers.person} isRowHeader className="w-full max-sm:px-3" />
        <Table.Head id="status" label={ui.managers.status} className="max-sm:px-1" />
        <Table.Head id="companies" label={ui.managers.companies} className="max-md:hidden" />
        <Table.Head id="actions" className="max-sm:px-2"><span className="sr-only">{ui.table.actions}</span></Table.Head>
      </Table.Header>
      <Table.Body items={rows} renderEmptyState={() => term ? <TableEmpty title={ui.managers.emptyFilter}
        description="Busque outro nome, e-mail ou empresa." onClear={search.clear} />
        : <TableEmpty icon={UserPlus01} title={mgr.empty} description="Crie uma conta para vincular um gestor às empresas que ele vai administrar." />}>
        {manager => <Table.Row id={manager.userId} className="h-12">
          <Table.Cell className="py-2 max-sm:px-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar size="sm" initials={initials(manager.name)} alt="" className="max-sm:hidden" />
              <div className="min-w-0">
                <p className="font-medium wrap-anywhere text-primary">{manager.name}</p>
                <p className="wrap-anywhere text-tertiary">{manager.email}</p>
              </div>
            </div>
          </Table.Cell>
          <Table.Cell className="py-2 whitespace-nowrap max-sm:px-1">
            <BadgeWithDot type="pill-color" color={manager.active ? 'success' : 'gray'} size="sm">{manager.active ? mgr.active : mgr.inactive}</BadgeWithDot>
          </Table.Cell>
          <Table.Cell className="py-2 max-md:hidden">
            {manager.companies.length === 0 ? <span className="text-quaternary">{mgr.noLinks}</span>
              : <span className="flex flex-wrap gap-1">{manager.companies.map(item => <Badge key={item.id} type="color" color="gray" size="sm">{item.name}</Badge>)}</span>}
          </Table.Cell>
          <Table.Cell className="py-2 text-right max-sm:px-2">
            <Button color="secondary" size="sm" aria-label={ui.managers.manageLabel(manager.name)} onPress={() => onManage(manager)}>{ui.managers.manage}</Button>
          </Table.Cell>
        </Table.Row>}
      </Table.Body>
    </Table>
    {rows.length > 0 && <TablePagination page={pageNumber} total={total} count={filtered.length} onPageChange={search.setCurrent} />}
  </TableCard.Root>
}

function InvitesTable({ invites, onRevoke }: { invites: Invite[]; onRevoke: (invite: Invite) => void }) {
  const search = useTableSearch()
  const { term } = search
  const filtered = useMemo(() => term
    ? invites.filter(item => normalize(`${item.name} ${item.email}`).includes(term))
    : invites, [invites, term])
  const { rows, total, current: pageNumber } = paginate(filtered, search.current, PAGE_SIZE)
  return <TableCard.Root size="sm">
    <TableCard.Header title={mgr.pending} badge={String(invites.length)} className="md:items-center"
      contentTrailing={<SearchField search={search} placeholder="Buscar por nome ou e-mail" />} />
    <Table aria-label={mgr.pending}>
      <Table.Header>
        <Table.Head id="person" label={ui.managers.person} isRowHeader className="w-full max-sm:px-3" />
        <Table.Head id="expires" label={ui.invites.expires} className="max-sm:px-2" />
        <Table.Head id="actions" className="max-sm:px-2"><span className="sr-only">{ui.table.actions}</span></Table.Head>
      </Table.Header>
      <Table.Body items={rows} renderEmptyState={() => term ? <TableEmpty title="Nenhum convite corresponde à busca"
        description="Busque outro nome ou e-mail." onClear={search.clear} />
        : <TableEmpty icon={Send01} title={mgr.noPending} description="Gere um link de ativação para convidar um gestor." />}>
        {invite => <Table.Row id={invite.id} className="h-12">
          <Table.Cell className="py-2 max-sm:px-3">
            <p className="font-medium wrap-anywhere text-primary">{invite.name}</p>
            <p className="wrap-anywhere text-tertiary">{invite.email}</p>
          </Table.Cell>
          <Table.Cell className="py-2 whitespace-nowrap max-sm:px-2">
            <time dateTime={invite.expiresAt}>{dateFormat.format(new Date(invite.expiresAt))}</time>
          </Table.Cell>
          <Table.Cell className="py-2 text-right max-sm:px-2">
            <Button color="tertiary-destructive" size="sm" iconLeading={Trash01} aria-label={ui.invites.revokeLabel(invite.name)}
              className="max-sm:min-h-9 max-sm:px-2" onPress={() => onRevoke(invite)}>
              <span className="max-sm:sr-only">{mgr.revoke}</span>
            </Button>
          </Table.Cell>
        </Table.Row>}
      </Table.Body>
    </Table>
    {rows.length > 0 && <TablePagination page={pageNumber} total={total} count={filtered.length} onPageChange={search.setCurrent} />}
  </TableCard.Root>
}

/* ---------- Formulários ---------- */

function ManagerFields({ companies }: { companies: SelectChoice[] }) {
  return <>
    <Input label={copy.name} name="name" isRequired maxLength={120} />
    <Input label={copy.email} name="email" type="email" isRequired maxLength={254} autoComplete="off" />
    <NativeSelect name="companyId" label={copy.company} choices={companies} placeholder={copy.noCompany} required={false} />
  </>
}

function newManager(data: FormData) {
  return { name: field(data, 'name'), email: field(data, 'email'), companyId: field(data, 'companyId') || undefined }
}

function InviteDialog({ companies, close }: { companies: SelectChoice[]; close: () => void }) {
  const [link, setLink] = useState('')
  const [copyStatus, setCopyStatus] = useState('')

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(link)
      setCopyStatus(mgr.copied)
    } catch {
      setCopyStatus(mgr.copyFallback)
    }
  }

  if (!link) return <CommandForm submitLabel={mgr.invite} onCancel={close}
    build={data => ({ action: 'manager.invite', ...newManager(data) })}
    onDone={data => { setLink(data.url ?? ''); setCopyStatus('') }}>
    <ManagerFields companies={companies} />
  </CommandForm>

  return <div className="flex flex-col gap-4">
    <p role="status" className="text-sm font-medium text-success-primary">{ui.invites.generated}</p>
    <Input label={mgr.linkLabel} isReadOnly value={link} onFocus={event => (event.target as HTMLInputElement).select()} />
    {copyStatus && <p role="status" className="text-sm text-tertiary">{copyStatus}</p>}
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <Button color="secondary" size="md" onPress={close}>{ui.invites.done}</Button>
      <Button color="primary" size="md" iconLeading={Copy01} onPress={copyInvite}>{mgr.copy}</Button>
    </div>
  </div>
}

function ConfirmStep({ title, description, label, build, onDone, onCancel }: {
  title: string; description: string; label: string; build: () => AdminCommand; onDone: () => void; onCancel: () => void
}) {
  return <div className="rounded-lg bg-error-primary p-4 ring-1 ring-error_subtle ring-inset">
    <p className="text-sm font-semibold text-error-primary">{title}</p>
    <p className="mt-1 mb-4 text-sm text-tertiary">{description}</p>
    <CommandForm destructive submitLabel={label} build={build} onCancel={onCancel} onDone={onDone} />
  </div>
}

function ManageManager({ manager, companies, onNotice }: { manager: Manager; companies: SelectChoice[]; onNotice: (text: string) => void }) {
  const [pending, setPending] = useState<{ kind: 'unlink'; company: SelectChoice } | { kind: 'disable' } | null>(null)
  const assigned = new Set(manager.companies.map(item => item.id))
  const available = companies.filter(item => !assigned.has(item.id))

  return <div className="flex flex-col gap-6">
    <div className="flex items-center gap-3">
      <Avatar size="md" initials={initials(manager.name)} alt="" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words text-primary">{manager.name}</p>
        <p className="text-sm break-all text-tertiary">{manager.email}</p>
      </div>
      <BadgeWithDot type="pill-color" color={manager.active ? 'success' : 'gray'} size="sm">{manager.active ? mgr.active : mgr.inactive}</BadgeWithDot>
    </div>

    {manager.active && <section aria-labelledby="vinculos" className="flex flex-col gap-3">
      <h3 id="vinculos" className="text-sm font-semibold text-primary">{ui.managers.linkedCompanies}</h3>
      {manager.companies.length === 0 ? <p className="text-sm text-tertiary">{mgr.noLinks}</p>
        : <ul className="divide-y divide-border-secondary rounded-lg ring-1 ring-secondary ring-inset">
          {manager.companies.map(item => <li key={item.id} className="flex flex-col gap-3 px-3 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium break-words text-secondary">{item.name}</span>
              {!(pending?.kind === 'unlink' && pending.company.id === item.id) &&
                <Button color="tertiary-destructive" size="sm" onPress={() => setPending({ kind: 'unlink', company: item })}>{mgr.unlink}</Button>}
            </div>
            {pending?.kind === 'unlink' && pending.company.id === item.id && <ConfirmStep
              title={ui.managers.unlinkTitle(item.name)} description={mgr.confirmUnlink} label={mgr.unlink} onCancel={() => setPending(null)}
              build={() => ({ action: 'manager.unlink', userId: manager.userId, companyId: item.id })}
              onDone={() => { setPending(null); onNotice(ui.managers.unlinked) }} />}
          </li>)}
        </ul>}
      {available.length > 0 && <CommandForm submitLabel={mgr.link}
        build={data => ({ action: 'manager.link', userId: manager.userId, companyId: field(data, 'companyId') })}
        onDone={(_, form) => { form.reset(); onNotice(ui.managers.linked) }}>
        <NativeSelect name="companyId" label={mgr.link} choices={available} placeholder={copy.chooseCompany} />
      </CommandForm>}
    </section>}

    <section aria-labelledby="conta" className="flex flex-col gap-3 border-t border-secondary pt-5">
      <h3 id="conta" className="text-sm font-semibold text-primary">{ui.managers.access}</h3>
      {manager.active
        ? pending?.kind === 'disable'
          ? <ConfirmStep title={ui.managers.disableTitle(manager.name)} description={mgr.confirmDisable} label={mgr.disable}
            onCancel={() => setPending(null)} build={() => ({ action: 'manager.disable', userId: manager.userId })}
            onDone={() => { setPending(null); onNotice(ui.managers.disabled) }} />
          : <Button className="self-start" color="secondary-destructive" size="md" iconLeading={UserX01} onPress={() => setPending({ kind: 'disable' })}>{mgr.disable}</Button>
        : <CommandForm submitLabel={mgr.enable} build={() => ({ action: 'manager.enable', userId: manager.userId })} onDone={() => onNotice(ui.managers.enabled)} />}
    </section>
  </div>
}

/* ---------- Página ---------- */

export function CompaniesWorkspace({ companies, managers, invites }: { companies: Company[]; managers: Manager[] | null; invites: Invite[] | null }) {
  const canManage = managers !== null && invites !== null
  const [tab, setTab] = useState<Tab>('companies')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [notice, setNotice] = useState('')
  const close = () => setDialog(null)
  const done = (text: string) => { setNotice(text); close() }
  const managing = dialog?.kind === 'manager.manage' ? managers?.find(item => item.userId === dialog.userId) : undefined

  const action = tabActions[tab]

  return <>
    <PageHeading {...page} actions={canManage && <Button color="primary" size="md" iconLeading={action.icon}
      onPress={() => setDialog({ kind: action.kind })}>{action.label}</Button>} />
    {notice && <Notice text={notice} onDismiss={() => setNotice('')} />}

    {canManage ? <UiTabs selectedKey={tab} onSelectionChange={key => setTab(key as Tab)}>
      <TabList type="underline" aria-label={ui.companies.tabs} className="mb-4 gap-3 overflow-x-auto border-b border-secondary sm:mb-5 sm:gap-5">
        <UiTab id="companies" className="px-2">{ui.companies.tabCompanies}</UiTab>
        <UiTab id="managers" className="px-2">{ui.companies.tabManagers}</UiTab>
        <UiTab id="invites" className="px-2">{ui.companies.tabInvites}</UiTab>
      </TabList>
      <TabPanel id="companies"><CompaniesTable companies={companies} managers={managers} canManage
        onEdit={company => setDialog({ kind: 'company.edit', company })} /></TabPanel>
      <TabPanel id="managers"><ManagersTable managers={managers}
        onManage={manager => setDialog({ kind: 'manager.manage', userId: manager.userId })} /></TabPanel>
      <TabPanel id="invites"><InvitesTable invites={invites}
        onRevoke={invite => setDialog({ kind: 'invite.revoke', invite })} /></TabPanel>
    </UiTabs> : <CompaniesTable companies={companies} managers={null} canManage={false}
      onEdit={company => setDialog({ kind: 'company.edit', company })} />}

    {canManage && <>
      <FormModal isOpen={dialog?.kind === 'company.create'} onOpenChange={open => !open && close()} icon={Building07}
        title={newCompany} description="Cadastre a empresa para vincular os domínios de e-mail e seus gestores.">
        {dialog?.kind === 'company.create' && <CommandForm submitLabel={org.add} onCancel={close} onDone={() => done(ui.companies.created)}
          build={data => ({ action: 'company.create', name: field(data, 'name'), slug: field(data, 'slug') })}>
          <NewCompanyFields />
        </CommandForm>}
      </FormModal>

      <FormModal isOpen={dialog?.kind === 'company.edit'} onOpenChange={open => !open && close()} icon={Edit01}
        title={dialog?.kind === 'company.edit' ? ui.companies.editTitle(dialog.company.name) : copy.edit} description={ui.companies.editDescription}>
        {dialog?.kind === 'company.edit' && <CommandForm submitLabel={copy.save} onCancel={close} onDone={() => done(ui.companies.updated)}
          build={data => ({ action: 'company.update', companyId: dialog.company.id, name: field(data, 'name'), slug: field(data, 'slug') })}>
          <CompanyFields company={dialog.company} />
        </CommandForm>}
      </FormModal>

      <FormModal isOpen={dialog?.kind === 'manager.create'} onOpenChange={open => !open && close()} icon={UserPlus01}
        title={mgr.add} description={ui.managers.createDescription}>
        <CommandForm submitLabel={mgr.add} onCancel={close} onDone={() => done(ui.managers.created)}
          build={data => ({ action: 'manager.create', ...newManager(data), password: field(data, 'password') })}>
          <ManagerFields companies={companies} />
          <Input label={mgr.initialPassword} name="password" type="password" minLength={14} maxLength={128} isRequired autoComplete="new-password"
            hint={copy.activation.passwordHint} />
        </CommandForm>
      </FormModal>

      <FormModal isOpen={dialog?.kind === 'manager.invite'} onOpenChange={open => !open && close()} icon={Send01}
        title={mgr.invite} description={mgr.inviteHint}>
        <InviteDialog companies={companies} close={close} />
      </FormModal>

      <FormModal isOpen={dialog?.kind === 'manager.manage' && !!managing} onOpenChange={open => !open && close()} icon={UserCheck01}
        title={managing ? ui.managers.manageTitle(managing.name) : ui.managers.manage} description={ui.managers.manageDescription}>
        {managing && <ManageManager key={managing.userId} manager={managing} companies={companies} onNotice={setNotice} />}
      </FormModal>

      <FormModal isOpen={dialog?.kind === 'invite.revoke'} onOpenChange={open => !open && close()} icon={Trash01} destructive
        title={ui.invites.revokeTitle} description={dialog?.kind === 'invite.revoke' ? `${dialog.invite.name} · ${dialog.invite.email}. ${mgr.confirmRevoke}` : mgr.confirmRevoke}>
        {dialog?.kind === 'invite.revoke' && <CommandForm destructive submitLabel={mgr.revoke} onCancel={close} onDone={() => done(ui.invites.revoked)}
          build={() => ({ action: 'manager.invite.revoke', inviteId: dialog.invite.id })} />}
      </FormModal>
    </>}
  </>
}
