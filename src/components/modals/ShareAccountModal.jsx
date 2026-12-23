import { useState, useEffect, useCallback } from 'react'
import { Mail, Trash2, RotateCw, X } from 'lucide-react'
import Modal from '../ui/Modal'
import Spinner from '../ui/Spinner'
import ConfirmDialog from '../ui/ConfirmDialog'
import { sharingService } from '../../services/sharing.service'
import { shareRoleLabel } from '../../utils/accounts'
import { formatDate } from '../../utils/format'
import toast from 'react-hot-toast'

// Modal de compartilhamento de uma conta, aberto pelo dono no card
// da conta: quem já tem acesso (trocar papel, revogar), convites
// pendentes (reenviar, cancelar) e o formulário de convidar.
//
// Convidar não revela se o e-mail já tem conta no FinTrack — nem
// aqui nem na API. Se o e-mail do convite não sair (emailSent
// falso), a tela avisa e o convite continua na lista para reenviar.
export default function ShareAccountModal({ open, onClose, account, onChanged }) {
  const [members, setMembers]   = useState([])
  const [invites, setInvites]   = useState([])
  const [loading, setLoading]   = useState(false)
  const [email, setEmail]       = useState('')
  const [role, setRole]         = useState('VIEWER')
  const [inviting, setInviting] = useState(false)
  const [revoking, setRevoking] = useState(null)
  const [busyId, setBusyId]     = useState(null)

  const load = useCallback(async () => {
    if (!account) return
    setLoading(true)
    try {
      const data = await sharingService.listSharing(account.id)
      setMembers(data.members)
      setInvites(data.invites)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao carregar o compartilhamento')
    } finally {
      setLoading(false)
    }
  }, [account])

  useEffect(() => {
    if (open) {
      setEmail('')
      setRole('VIEWER')
      void load()
    }
  }, [open, load])

  async function handleInvite(e) {
    e.preventDefault()
    setInviting(true)
    try {
      const created = await sharingService.invite(account.id, email.trim(), role)
      if (created.emailSent) {
        toast.success(`Convite enviado para ${created.email}!`)
      } else {
        toast.error('Convite criado, mas o e-mail não foi enviado. '
          + 'Você pode reenviar pela lista abaixo.')
      }
      setEmail('')
      await load()
      onChanged?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao convidar')
    } finally {
      setInviting(false)
    }
  }

  async function handleChangeRole(member, newRole) {
    setBusyId(`member-${member.userId}`)
    try {
      await sharingService.changeRole(account.id, member.userId, newRole)
      toast.success(`${member.name} agora tem permissão de ${shareRoleLabel(newRole).toLowerCase()}.`)
      await load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao trocar o papel')
    } finally {
      setBusyId(null)
    }
  }

  async function handleRevoke() {
    setBusyId(`member-${revoking.userId}`)
    try {
      await sharingService.revoke(account.id, revoking.userId)
      toast.success(`Acesso de ${revoking.name} revogado.`)
      setRevoking(null)
      await load()
      onChanged?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao revogar o acesso')
    } finally {
      setBusyId(null)
    }
  }

  async function handleResend(invite) {
    setBusyId(`invite-${invite.inviteId}`)
    try {
      const resent = await sharingService.resendInvite(account.id, invite.inviteId)
      if (resent.emailSent) {
        toast.success(`Convite reenviado para ${resent.email}! O link anterior não vale mais.`)
      } else {
        toast.error('Convite renovado, mas o e-mail não foi enviado.')
      }
      await load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao reenviar o convite')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCancel(invite) {
    setBusyId(`invite-${invite.inviteId}`)
    try {
      await sharingService.cancelInvite(account.id, invite.inviteId)
      toast.success('Convite cancelado.')
      await load()
      onChanged?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao cancelar o convite')
    } finally {
      setBusyId(null)
    }
  }

  if (!account) return null

  return (
    <Modal open={open} onClose={onClose} title={`Compartilhar "${account.name}"`} size="lg">
      <div className="space-y-6">
        <p className="text-sm text-slate-400">
          Quem você convidar vê só esta conta — o resto das suas finanças
          continua privado. Ao lançar nesta conta, a pessoa escolhe entre
          as suas categorias, então ela verá os nomes delas.
        </p>

        <form onSubmit={handleInvite} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <label className="label" htmlFor="share-email">E-mail de quem vai receber</label>
              <input className="input" id="share-email" data-testid="share-email"
                type="email" required autoComplete="email"
                value={email} onChange={e => setEmail(e.target.value)}
                placeholder="pessoa@email.com" />
            </div>
            <div>
              <label className="label" htmlFor="share-role">Permissão</label>
              <select className="input" id="share-role" data-testid="share-role"
                value={role} onChange={e => setRole(e.target.value)}>
                <option value="VIEWER">Leitura — só vê</option>
                <option value="EDITOR">Edição — vê e lança</option>
              </select>
            </div>
          </div>
          <button type="submit" data-testid="share-invite-submit"
            className="btn-primary flex items-center gap-2" disabled={inviting}>
            {inviting ? <Spinner size="sm" /> : <Mail size={15} />}
            {inviting ? 'Convidando...' : 'Enviar convite'}
          </button>
          <p className="text-xs text-slate-500">
            O convite vale por 7 dias e só pode ser aceito por quem estiver
            logado com esse e-mail. Quem ainda não tem conta cria uma pelo link.
          </p>
        </form>

        {loading ? (
          <div className="flex items-center justify-center py-8"><Spinner size="lg" /></div>
        ) : (
          <>
            <div>
              <h3 className="text-sm font-semibold text-slate-200 mb-2">
                Quem tem acesso
              </h3>
              {members.length === 0 ? (
                <p className="text-sm text-slate-500" data-testid="share-members-empty">
                  Ninguém ainda. Convide alguém pelo formulário acima.
                </p>
              ) : (
                <ul className="divide-y divide-white/5">
                  {members.map(member => (
                    <li key={member.userId} data-testid="share-member-row"
                      className="flex flex-wrap items-center gap-3 py-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-200 truncate">{member.name}</p>
                        <p className="text-xs text-slate-500 truncate">{member.email}</p>
                      </div>
                      <label className="sr-only" htmlFor={`share-member-role-${member.userId}`}>
                        Permissão de {member.name}
                      </label>
                      <select className="input text-sm py-1.5 w-auto"
                        id={`share-member-role-${member.userId}`}
                        data-testid="share-member-role"
                        value={member.role}
                        disabled={busyId === `member-${member.userId}`}
                        onChange={e => void handleChangeRole(member, e.target.value)}>
                        <option value="VIEWER">Leitura</option>
                        <option value="EDITOR">Edição</option>
                      </select>
                      <button type="button" className="btn-ghost p-1.5 rounded-lg hover:text-red-400"
                        aria-label={`Revogar acesso de ${member.name}`}
                        data-testid="share-member-revoke"
                        disabled={busyId === `member-${member.userId}`}
                        onClick={() => setRevoking(member)}>
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {invites.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-slate-200 mb-2">
                  Convites pendentes
                </h3>
                <ul className="divide-y divide-white/5">
                  {invites.map(invite => (
                    <li key={invite.inviteId} data-testid="share-invite-row"
                      className="flex flex-wrap items-center gap-3 py-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-200 truncate">{invite.email}</p>
                        <p className="text-xs text-slate-500">
                          {shareRoleLabel(invite.role)} · vale até {formatDate(invite.expiresAt?.slice(0, 10))}
                        </p>
                      </div>
                      <button type="button" className="btn-ghost p-1.5 rounded-lg"
                        aria-label={`Reenviar convite para ${invite.email}`}
                        data-testid="share-invite-resend"
                        disabled={busyId === `invite-${invite.inviteId}`}
                        onClick={() => void handleResend(invite)}>
                        <RotateCw size={15} />
                      </button>
                      <button type="button" className="btn-ghost p-1.5 rounded-lg hover:text-red-400"
                        aria-label={`Cancelar convite para ${invite.email}`}
                        data-testid="share-invite-cancel"
                        disabled={busyId === `invite-${invite.inviteId}`}
                        onClick={() => void handleCancel(invite)}>
                        <X size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog open={!!revoking} onClose={() => setRevoking(null)}
        onConfirm={handleRevoke} loading={busyId === `member-${revoking?.userId}`}
        title="Revogar acesso"
        message={`Revogar o acesso de ${revoking?.name} a "${account.name}"? `
          + 'A conta some para essa pessoa na hora, as regras recorrentes que '
          + 'ela criou nesta conta param de gerar, e os lançamentos já feitos '
          + 'ficam no extrato.'} />
    </Modal>
  )
}
