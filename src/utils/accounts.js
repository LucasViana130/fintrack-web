// Regras de exibição das contas compartilhadas, num lugar só para o
// dashboard e a página de contas contarem a mesma história.
//
// A API devolve em cada conta o papel de quem está chamando:
// OWNER (a conta é da pessoa), EDITOR ou VIEWER (alguém compartilhou
// a conta com ela). O saldo de uma conta compartilhada com você não é
// seu dinheiro, então ele nunca entra no seu total: aparece separado,
// só como informação. Já a conta sua que você compartilhou continua
// sendo sua e segue no seu total normalmente.
//
// Respostas antigas, sem o campo role, são tratadas como conta
// própria: era o único tipo de conta que existia antes do
// compartilhamento, e assim a tela não quebra se falar com uma API
// anterior à fatia 2.

export function isSharedWithMe(account) {
  return account?.role === 'EDITOR' || account?.role === 'VIEWER'
}

export function isOwnAccount(account) {
  return !isSharedWithMe(account)
}

// Separa os saldos em dois totais: o das contas próprias (o número
// principal das telas) e o das compartilhadas com a pessoa (mostrado
// à parte, sem somar). Também diz se existe alguma compartilhada,
// para a tela só mostrar a linha separada quando ela faz sentido.
export function splitAccountTotals(accounts = []) {
  let ownTotal = 0
  let sharedWithMeTotal = 0
  let hasSharedWithMe = false

  for (const account of accounts) {
    const balance = account?.balance || 0
    if (isSharedWithMe(account)) {
      hasSharedWithMe = true
      sharedWithMeTotal += balance
    } else {
      ownTotal += balance
    }
  }

  return { ownTotal, sharedWithMeTotal, hasSharedWithMe }
}

// Texto do selo de compartilhamento de uma conta, ou null quando não
// há selo para mostrar. Para o convidado, diz o papel dele e de quem
// a conta é; para o dono que compartilhou, só marca que a conta é
// compartilhada.
export function sharingBadge(account) {
  if (isSharedWithMe(account)) {
    const roleLabel = account.role === 'EDITOR' ? 'Edição' : 'Leitura'
    const owner = account.ownerName ? ` · de ${account.ownerName}` : ''
    return `Compartilhada com você · ${roleLabel}${owner}`
  }
  if (account?.shared) return 'Compartilhada'
  return null
}
