import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, CreditCard, Users, LogOut } from 'lucide-react'
import { accountsService } from '../services/accounts.service'
import AccountModal from '../components/modals/AccountModal'
import ShareAccountModal from '../components/modals/ShareAccountModal'
import { sharingService } from '../services/sharing.service'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import EmptyState from '../components/ui/EmptyState'
import Spinner from '../components/ui/Spinner'
import { formatCurrency, ACCOUNT_TYPE_LABELS } from '../utils/format'
import { isOwnAccount, shareRoleLabel, sharingBadge, splitAccountTotals } from '../utils/accounts'
import toast from 'react-hot-toast'
import clsx from 'clsx'

const TYPE_ICONS = { CHECKING: '🏦', SAVINGS: '🐖', CASH: '💵', CREDIT: '💳' }

export default function AccountsPage() {
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading]   = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing]   = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [delLoading, setDelLoading] = useState(false)
  const [sharingAccount, setSharingAccount] = useState(null)
  const [leaving, setLeaving] = useState(null)
  const [leaveLoading, setLeaveLoading] = useState(false)
  const [pendingInvites, setPendingInvites] = useState([])
  const [inviteBusyId, setInviteBusyId] = useState(null)
  // Quantas pessoas perdem acesso ao desativar, para o aviso da
  // confirmação; null enquanto não sabemos.
  const [deletingSharedCount, setDeletingSharedCount] = useState(null)

  // O erro de carregamento é tratado aqui dentro, com toast, então
  // quem chama não precisa esperar a promessa: o void nos chamadores
  // marca isso como intencional, e não como promessa esquecida.
  async function load() {
    setLoading(true)
    try { setAccounts(await accountsService.list()) }
    catch (err) { toast.error(err.response?.data?.message || 'Erro ao carregar contas') }
    finally { setLoading(false) }
  }

  // Convites pendentes para o meu e-mail: aceitar/recusar sem
  // depender do e-mail. Se a chamada falhar, a página de contas
  // continua de pé — convite é aviso, não o conteúdo principal.
  async function loadPendingInvites() {
    try { setPendingInvites(await sharingService.listPending()) }
    catch { setPendingInvites([]) }
  }

  useEffect(() => { void load(); void loadPendingInvites() }, [])

  async function handleAcceptInvite(invite) {
    setInviteBusyId(invite.inviteId)
    try {
      await sharingService.acceptPending(invite.inviteId)
      toast.success(`Você agora tem acesso à conta "${invite.accountName}".`)
      void load()
      void loadPendingInvites()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao aceitar o convite')
    } finally { setInviteBusyId(null) }
  }

  async function handleDeclineInvite(invite) {
    setInviteBusyId(invite.inviteId)
    try {
      await sharingService.declinePending(invite.inviteId)
      toast.success('Convite recusado.')
      void loadPendingInvites()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao recusar o convite')
    } finally { setInviteBusyId(null) }
  }

  async function handleLeave() {
    setLeaveLoading(true)
    try {
      await sharingService.leave(leaving.id)
      toast.success(`Você saiu do compartilhamento de "${leaving.name}".`)
      setLeaving(null)
      void load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao sair do compartilhamento')
    } finally { setLeaveLoading(false) }
  }

  // Desativar conta compartilhada encerra o acesso de todo mundo:
  // busca quantas pessoas são para avisar antes de confirmar.
  async function openDelete(account) {
    setDeleting(account)
    setDeletingSharedCount(null)
    if (account.shared) {
      try {
        const sharing = await sharingService.listSharing(account.id)
        setDeletingSharedCount(sharing.members.length + sharing.invites.length)
      } catch { setDeletingSharedCount(null) }
    }
  }

  async function handleDelete() {
    setDelLoading(true)
    try {
      await accountsService.deactivate(deleting.id)
      toast.success('Conta desativada!')
      setDeleting(null)
      void load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao desativar conta')
    } finally { setDelLoading(false) }
  }

  // Mesma regra do dashboard (fatia 5): o consolidado é só das contas
  // próprias; o saldo compartilhado com a pessoa fica numa linha
  // separada, sem somar no total dela.
  const { ownTotal, sharedWithMeTotal, hasSharedWithMe } = splitAccountTotals(accounts)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-in">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Contas</h1>
          <p className="text-slate-500 text-sm mt-0.5">Suas contas e as compartilhadas com você</p>
        </div>
        <button className="btn-primary flex items-center gap-2" data-testid="new-account-button" onClick={() => { setEditing(null); setShowModal(true) }}>
          <Plus size={16} /> Nova conta
        </button>
      </div>

      {/* Total */}
      {!loading && accounts.length > 0 && (
        <div className="card p-5 border border-brand-500/20 animate-fade-in">
          <p className="text-sm text-slate-500 mb-1">
            {hasSharedWithMe ? 'Saldo das suas contas' : 'Saldo total consolidado'}
          </p>
          <p data-testid="accounts-total-balance" className={clsx('font-display text-3xl font-bold', ownTotal >= 0 ? 'text-white' : 'text-red-400')}>
            {formatCurrency(ownTotal)}
          </p>
          {hasSharedWithMe && (
            <p data-testid="accounts-shared-balance" className="text-sm text-slate-500 mt-1">
              Compartilhadas com você: {formatCurrency(sharedWithMeTotal)}
            </p>
          )}
        </div>
      )}

      {pendingInvites.length > 0 && (
        <div className="card p-5 border border-brand-500/30 animate-fade-in" data-testid="pending-invites">
          <h2 className="font-display text-base font-semibold text-white mb-3 flex items-center gap-2">
            <Users size={16} className="text-brand-400" />
            Convites para você
          </h2>
          <ul className="divide-y divide-white/5">
            {pendingInvites.map(invite => (
              <li key={invite.inviteId} data-testid="pending-invite-row"
                className="flex flex-wrap items-center gap-3 py-3">
                <p className="flex-1 min-w-0 text-sm text-slate-400">
                  <span className="text-slate-200 font-medium">{invite.inviterName}</span>
                  {' '}convidou você para a conta{' '}
                  <span className="text-slate-200 font-medium">"{invite.accountName}"</span>
                  {' '}com permissão de {shareRoleLabel(invite.role).toLowerCase()}.
                </p>
                <div className="flex gap-2">
                  <button className="btn-primary text-sm px-3 py-1.5"
                    data-testid="pending-invite-accept"
                    disabled={inviteBusyId === invite.inviteId}
                    onClick={() => void handleAcceptInvite(invite)}>
                    Aceitar
                  </button>
                  <button className="btn-secondary text-sm px-3 py-1.5"
                    data-testid="pending-invite-decline"
                    disabled={inviteBusyId === invite.inviteId}
                    onClick={() => void handleDeclineInvite(invite)}>
                    Recusar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
      ) : accounts.length === 0 ? (
        <div className="card">
          <EmptyState icon={CreditCard} title="Nenhuma conta cadastrada"
            description="Crie sua primeira conta para começar a registrar transações."
            action={<button className="btn-primary flex items-center gap-2 text-sm" onClick={() => setShowModal(true)}><Plus size={14}/>Nova conta</button>} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((a, i) => (
            <div key={a.id} data-testid="account-card" className={`card p-5 group hover:border-white/10 transition-all animate-slide-up stagger-${Math.min(i+1,6)}`}>
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-500/10 flex items-center justify-center text-lg">
                    {TYPE_ICONS[a.type]}
                  </div>
                  <div>
                    <p className="font-medium text-slate-200">{a.name}</p>
                    <p className="text-xs text-slate-500">{ACCOUNT_TYPE_LABELS[a.type]}</p>
                    {sharingBadge(a) && (
                      <p data-testid="account-sharing-badge" className="text-xs text-brand-400 mt-0.5">
                        {sharingBadge(a)}
                      </p>
                    )}
                  </div>
                </div>
                {/* Renomear/desativar é só do dono: para o convidado os
                    botões nem aparecem (o backend também recusa). */}
                {isOwnAccount(a) ? (
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button className="btn-ghost p-1.5 rounded-lg text-sm" aria-label={`Compartilhar conta ${a.name}`} data-testid="account-share-button" onClick={() => setSharingAccount(a)}>
                    <Users size={14} />
                  </button>
                  <button className="btn-ghost p-1.5 rounded-lg text-sm" aria-label={`Editar conta ${a.name}`} data-testid="account-edit-button" onClick={() => { setEditing(a); setShowModal(true) }}>
                    <Pencil size={14} />
                  </button>
                  <button className="btn-ghost p-1.5 rounded-lg hover:text-red-400 text-sm" aria-label={`Excluir conta ${a.name}`} data-testid="account-delete-button" onClick={() => void openDelete(a)}>
                    <Trash2 size={14} />
                  </button>
                </div>
                ) : (
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button className="btn-ghost p-1.5 rounded-lg hover:text-red-400 text-sm" aria-label={`Sair do compartilhamento de ${a.name}`} data-testid="account-leave-button" onClick={() => setLeaving(a)}>
                    <LogOut size={14} />
                  </button>
                </div>
                )}
              </div>

              <div>
                <p className="text-xs text-slate-500 mb-1">Saldo atual</p>
                <p className={clsx('font-display text-2xl font-bold', a.balance >= 0 ? 'text-white' : 'text-red-400')}>
                  {formatCurrency(a.balance)}
                </p>
              </div>

              {a.description && <p className="text-xs text-slate-500 mt-3 truncate">{a.description}</p>}
            </div>
          ))}
        </div>
      )}

      <AccountModal open={showModal} onClose={() => { setShowModal(false); setEditing(null) }}
        onSuccess={load} account={editing} />
      <ShareAccountModal open={!!sharingAccount} onClose={() => setSharingAccount(null)}
        account={sharingAccount} onChanged={load} />
      <ConfirmDialog open={!!leaving} onClose={() => setLeaving(null)} onConfirm={handleLeave}
        loading={leaveLoading} title="Sair do compartilhamento"
        message={`Sair do compartilhamento de "${leaving?.name}"? A conta some para você, `
          + 'as regras recorrentes que você criou nela param de gerar, e os '
          + 'lançamentos já feitos ficam no extrato.'} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={handleDelete}
        loading={delLoading} title="Desativar conta"
        message={`Tem certeza que deseja desativar a conta "${deleting?.name}"? Ela não aparecerá mais nas listagens.`
          + (deletingSharedCount
            ? ` ${deletingSharedCount} pessoa${deletingSharedCount === 1 ? '' : 's'} `
              + 'com acesso ou convite pendente perde o acesso e os convites são invalidados.'
            : '')} />
    </div>
  )
}
