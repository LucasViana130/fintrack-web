import { useState, useEffect } from 'react'
import { accountsService } from '../services/accounts.service'
import { categoriesService } from '../services/categories.service'
import { isSharedWithMe, writableAccounts } from '../utils/accounts'
import toast from 'react-hot-toast'

// Contas graváveis e categorias da conta escolhida, compartilhado
// pelos modais de transação e de recorrente: os dois escrevem numa
// conta, então a regra é a mesma nos dois.
//
// - Seletor de escrita: conta só-leitura (compartilhada como
//   VIEWER) nem aparece entre as opções.
// - Categoria pertence ao livro-caixa da conta: na conta
//   compartilhada comigo, as opções são padrão + as do dono dela;
//   na minha, padrão + as minhas. Trocar de conta recarrega a
//   lista e limpa a categoria se ela não existir na lista nova.
export function useAccountCategories(open, form, setForm) {
  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])

  useEffect(() => {
    if (!open) return
    accountsService.list()
      .then(accs => setAccounts(writableAccounts(accs)))
      .catch(() => toast.error('Erro ao carregar contas'))
  }, [open])

  useEffect(() => {
    if (!open) return
    const account = accounts.find(a => String(a.id) === String(form.accountId))
    categoriesService.list(isSharedWithMe(account) ? account.id : undefined)
      .then(cats => {
        setCategories(cats)
        setForm(f => (f.categoryId && !cats.some(c => String(c.id) === String(f.categoryId))
          ? { ...f, categoryId: '' }
          : f))
      })
      .catch(() => toast.error('Erro ao carregar categorias'))
    // accounts entra só para achar a conta escolhida; recarregar
    // quando a lista chega é o comportamento certo ao abrir.
  }, [open, form.accountId, accounts, setForm])

  return { accounts, categories }
}
