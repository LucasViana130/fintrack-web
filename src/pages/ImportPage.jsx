import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload, FileUp, AlertTriangle, Copy, CheckCircle2 } from 'lucide-react'
import { transactionsService } from '../services/transactions.service'
import { accountsService } from '../services/accounts.service'
import { categoriesService } from '../services/categories.service'
import Spinner from '../components/ui/Spinner'
import { formatCurrency, formatDate } from '../utils/format'
import { accountOptionLabel, isSharedWithMe, writableAccounts } from '../utils/accounts'
import toast from 'react-hot-toast'

// Página de importação de extrato em CSV. É página própria, e não
// modal, porque o fluxo tem tabela de prévia com até centenas de
// linhas para revisar — num modal isso ficaria apertado e difícil
// de conferir no celular.
//
// O fluxo tem duas etapas e nenhum estado guardado no servidor:
// primeiro a prévia interpreta o arquivo e marca cada linha; depois
// a confirmação manda só as linhas marcadas, com a categoria
// escolhida, e o servidor grava tudo de uma vez.
export default function ImportPage() {
  const navigate = useNavigate()
  const [accounts, setAccounts]     = useState([])
  const [categories, setCategories] = useState([])
  const [accountId, setAccountId]   = useState('')
  const [file, setFile]             = useState(null)
  const [preview, setPreview]       = useState(null)
  // Estado de revisão por linha: marcada ou não, e categoria
  // escolhida. Chave é o número da linha no arquivo.
  const [selection, setSelection]   = useState({})
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [importing, setImporting]   = useState(false)

  useEffect(() => {
    accountsService.list()
      .then(accs => {
        // Importar é escrita: só conta ativa onde sou dono/editor.
        // A pré-seleção é a primeira dessas, nunca uma só-leitura.
        const writable = writableAccounts(accs.filter(a => a.active))
        setAccounts(writable)
        if (writable.length > 0) setAccountId(String(writable[0].id))
      })
      .catch(() => toast.error('Erro ao carregar contas'))
  }, [])

  // Categorias do livro-caixa da conta de destino: na compartilhada
  // comigo, padrão + as do dono dela; na minha, padrão + as minhas.
  useEffect(() => {
    if (!accountId) return
    const account = accounts.find(a => String(a.id) === String(accountId))
    categoriesService.list(isSharedWithMe(account) ? account.id : undefined)
      .then(cats => setCategories(cats.filter(c => c.active)))
      .catch(() => toast.error('Erro ao carregar categorias'))
  }, [accountId, accounts])

  // Categoria padrão de cada tipo, para a linha já vir preenchida:
  // "Outros (despesa)"/"Outros (receita)" do sistema, ou a primeira
  // categoria do tipo se a padrão não existir mais.
  function defaultCategoryId(type) {
    const ofType = categories.filter(c => c.type === type)
    const outros = ofType.find(c => c.name.toLowerCase().startsWith('outros'))
    return outros?.id ?? ofType[0]?.id ?? ''
  }

  async function handlePreview() {
    if (!accountId) { toast.error('Escolha a conta de destino'); return }
    if (!file) { toast.error('Selecione o arquivo CSV do extrato'); return }
    setLoadingPreview(true)
    try {
      const data = await transactionsService.previewImport(file, accountId)
      setPreview(data)
      // Só linha pronta vem marcada; duplicada e erro ficam de fora
      // até a pessoa marcar de propósito (erro nem pode marcar).
      const initial = {}
      for (const row of data.rows) {
        initial[row.line] = {
          checked: row.status === 'OK',
          categoryId: row.type ? defaultCategoryId(row.type) : '',
        }
      }
      setSelection(initial)
    } catch (err) {
      setPreview(null)
      toast.error(err.response?.data?.message || 'Erro ao ler o arquivo')
    } finally {
      setLoadingPreview(false)
    }
  }

  const selectedRows = useMemo(() => {
    if (!preview) return []
    return preview.rows.filter(row =>
      row.status !== 'ERROR' && selection[row.line]?.checked)
  }, [preview, selection])

  async function handleImport() {
    if (selectedRows.length === 0) return
    setImporting(true)
    try {
      const { imported } = await transactionsService.importRows({
        accountId: Number(accountId),
        rows: selectedRows.map(row => ({
          date: row.date,
          description: row.description,
          amount: row.amount,
          type: row.type,
          categoryId: Number(selection[row.line].categoryId),
        })),
      })
      toast.success(`${imported} lançamento${imported === 1 ? '' : 's'} importado${imported === 1 ? '' : 's'}!`)
      navigate('/transactions')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao importar. Nada foi gravado.')
    } finally {
      setImporting(false)
    }
  }

  function toggleRow(line, checked) {
    setSelection(prev => ({ ...prev, [line]: { ...prev[line], checked } }))
  }

  function changeCategory(line, categoryId) {
    setSelection(prev => ({ ...prev, [line]: { ...prev[line], categoryId } }))
  }

  return (
    <div className="space-y-6">
      <div className="animate-fade-in">
        <h1 className="font-display text-2xl font-bold text-white">Importar extrato</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          Envie o CSV do banco, revise a prévia e importe só o que quiser.
        </p>
      </div>

      <div className="card p-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="import-account">Conta de destino</label>
            <select id="import-account" data-testid="import-account-select" className="input"
              value={accountId} onChange={e => setAccountId(e.target.value)}>
              {accounts.map(account => (
                <option key={account.id} value={account.id}>{accountOptionLabel(account)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="import-file">Arquivo CSV</label>
            <input id="import-file" data-testid="import-file-input" type="file" accept=".csv,text/csv"
              className="input file:mr-3 file:rounded-lg file:border-0 file:bg-brand-500/15 file:px-3 file:py-1 file:text-sm file:text-brand-400"
              onChange={e => setFile(e.target.files?.[0] ?? null)} />
          </div>
        </div>

        <div className="text-sm text-slate-500 space-y-1">
          <p>
            O arquivo precisa ter cabeçalho com <strong className="text-slate-300">data</strong>,{' '}
            <strong className="text-slate-300">descrição</strong> e{' '}
            <strong className="text-slate-300">valor</strong>, separados por ponto e vírgula ou vírgula.
            Valor negativo vira despesa e positivo vira receita. Limite de 1 MB e 1000 linhas.
          </p>
          <pre className="rounded-xl bg-surface-100 border border-white/5 px-4 py-3 text-xs text-slate-400 overflow-x-auto">{`data;descricao;valor
10/03/2026;Salário;5.000,00
11/03/2026;Mercado;-150,00`}</pre>
        </div>

        <button className="btn-primary flex items-center gap-2" data-testid="import-preview-button"
          onClick={handlePreview} disabled={loadingPreview || !file || !accountId}>
          {loadingPreview ? <Spinner size="sm" /> : <FileUp size={16} />}
          Ver prévia
        </button>
      </div>

      {preview && (
        <div className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <span className="flex items-center gap-1.5 text-emerald-400">
              <CheckCircle2 size={15} /> {preview.summary.ok} pronta{preview.summary.ok === 1 ? '' : 's'}
            </span>
            <span className="flex items-center gap-1.5 text-amber-400">
              <Copy size={15} /> {preview.summary.duplicates} duplicada{preview.summary.duplicates === 1 ? '' : 's'}
            </span>
            <span className="flex items-center gap-1.5 text-red-400">
              <AlertTriangle size={15} /> {preview.summary.errors} com erro
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-white/5">
                  <th className="py-2 pr-3 font-medium"><span className="sr-only">Importar</span></th>
                  <th className="py-2 pr-3 font-medium">Data</th>
                  <th className="py-2 pr-3 font-medium">Descrição</th>
                  <th className="py-2 pr-3 font-medium text-right">Valor</th>
                  <th className="py-2 pr-3 font-medium">Categoria</th>
                  <th className="py-2 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map(row => {
                  const state = selection[row.line] ?? { checked: false, categoryId: '' }
                  const isError = row.status === 'ERROR'
                  return (
                    <tr key={row.line} data-testid="import-preview-row"
                      className={`border-b border-white/5 ${isError ? 'opacity-60' : ''}`}>
                      <td className="py-2.5 pr-3">
                        <input type="checkbox" data-testid="import-row-checkbox"
                          aria-label={`Importar linha ${row.line}: ${row.description ?? ''}`}
                          checked={state.checked} disabled={isError}
                          onChange={e => toggleRow(row.line, e.target.checked)} />
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-slate-300">
                        {row.date ? formatDate(row.date) : '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-200">{row.description || '—'}</td>
                      <td className={`py-2.5 pr-3 text-right whitespace-nowrap font-medium ${
                        row.type === 'INCOME' ? 'text-emerald-400' : 'text-red-400'}`}>
                        {row.amount != null
                          ? `${row.type === 'INCOME' ? '+' : '−'} ${formatCurrency(row.amount)}`
                          : '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        {isError ? (
                          <span className="text-slate-500">—</span>
                        ) : (
                          <select className="input !py-1.5 !px-2.5 text-sm min-w-36"
                            data-testid="import-row-category"
                            aria-label={`Categoria da linha ${row.line}`}
                            value={state.categoryId}
                            onChange={e => changeCategory(row.line, e.target.value)}>
                            {categories.filter(c => c.type === row.type).map(category => (
                              <option key={category.id} value={category.id}>{category.name}</option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="py-2.5">
                        {row.status === 'OK' && <span className="badge-income">Pronta</span>}
                        {row.status === 'DUPLICATE' && (
                          <span className="inline-flex items-center text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full px-2.5 py-0.5">
                            Duplicada
                          </span>
                        )}
                        {isError && (
                          <span className="inline-flex items-center text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 rounded-full px-2.5 py-0.5">
                            Erro
                          </span>
                        )}
                        {row.message && (
                          <p className="text-xs text-slate-500 mt-1">{row.message}</p>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <button className="btn-primary flex items-center gap-2" data-testid="import-confirm-button"
            onClick={handleImport} disabled={importing || selectedRows.length === 0}>
            {importing ? <Spinner size="sm" /> : <Upload size={16} />}
            Importar {selectedRows.length} lançamento{selectedRows.length === 1 ? '' : 's'}
          </button>
        </div>
      )}
    </div>
  )
}
