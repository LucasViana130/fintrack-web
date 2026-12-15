// Testes de API: funcionalidades de domínio e sessão.
//
// Cobrem transferências, orçamentos, metas de economia,
// recorrentes, parcelamento, importação/exportação CSV e refresh token — as
// regras que a interface só
// desenha, mas quem garante é o servidor (saldo, duplicidade,
// geração de ocorrências, rotação de token).
//
// Diferente dos outros specs, aqui os testes compartilham os mesmos
// dois usuários e rodam em série. O motivo é o rate limit de
// cadastro/login por IP: a suíte inteira sai do mesmo endereço, e
// um usuário novo por teste estouraria o limite no meio da rodada.
// O isolamento entre testes vem de categorias e descrições únicas
// por cenário, não de usuário novo. O usuário B existe só para
// provar o isolamento (conta alheia responde 404).

import { randomUUID } from 'node:crypto'
import { test, expect, request as playwrightRequest } from '@playwright/test'
import {
  API_URL,
  criarConta,
  criarCategoria,
  criarTransacao,
  criarUsuario,
  hoje,
} from '../support/api.js'

function auth(token) {
  return { Authorization: `Bearer ${token}` }
}

// Mês no formato yyyy-MM, deslocado de hoje: as recorrentes precisam
// de um início no passado para já nascerem com ocorrência vencida.
function mesDeslocado(meses) {
  const data = new Date()
  data.setDate(1)
  data.setMonth(data.getMonth() + meses)
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`
}

// Hoje no formato do extrato brasileiro (dd/MM/yyyy), no fuso da
// aplicação: o runner do CI roda em UTC e, entre 21h e meia-noite
// de Brasília, o "hoje" dele já é amanhã para a API, que recusaria
// a linha como data futura.
function hojeBr() {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date())
}

// Data daqui a N meses no formato yyyy-MM-dd (dia 15 para não
// esbarrar em fim de mês): a meta com prazo conta meses-calendário,
// então +2 meses significa exatamente dois aportes mensais.
function dataDeslocadaMeses(meses) {
  const data = new Date()
  data.setDate(15)
  data.setMonth(data.getMonth() + meses)
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-15`
}

test.describe.serial('API: funcionalidades', () => {
  let contexto
  let usuario
  let outroUsuario
  let contaOrigem
  let contaDestino
  let contaAlheia
  let categoriaDespesa
  // Sufixo único da rodada: descrições e categorias não colidem com
  // execuções anteriores no mesmo banco descartável.
  const sufixo = randomUUID().slice(0, 8)

  test.beforeAll(async () => {
    contexto = await playwrightRequest.newContext()
    usuario = await criarUsuario(contexto)
    contaOrigem = await criarConta(contexto, usuario.token, { nome: `Origem ${sufixo}` })
    contaDestino = await criarConta(contexto, usuario.token, {
      nome: `Destino ${sufixo}`,
      tipo: 'SAVINGS',
    })
    categoriaDespesa = await criarCategoria(contexto, usuario.token, { tipo: 'EXPENSE' })

    outroUsuario = await criarUsuario(contexto)
    contaAlheia = await criarConta(contexto, outroUsuario.token, { nome: `Alheia ${sufixo}` })
  })

  test.afterAll(async () => {
    await contexto.dispose()
  })

  async function saldoDaConta(request, contaId) {
    const resposta = await request.get(`${API_URL}/accounts/${contaId}`, {
      headers: auth(usuario.token),
    })
    expect(resposta.status()).toBe(200)
    return Number((await resposta.json()).balance)
  }

  test('transferência move o saldo entre contas e conta alheia responde 404', async ({ request }) => {
    const saldoOrigemAntes = await saldoDaConta(request, contaOrigem.id)
    const saldoDestinoAntes = await saldoDaConta(request, contaDestino.id)

    const resposta = await request.post(`${API_URL}/transfers`, {
      headers: auth(usuario.token),
      data: {
        fromAccountId: contaOrigem.id,
        toAccountId: contaDestino.id,
        amount: 300,
        description: `Transferência E2E ${sufixo}`,
        date: hoje(),
      },
    })
    expect(resposta.status()).toBe(201)
    const transferencia = await resposta.json()
    expect(transferencia.fromAccountName).toBe(contaOrigem.name)
    expect(transferencia.toAccountName).toBe(contaDestino.name)

    // Transferência não é receita nem despesa, mas o saldo das duas
    // contas tem que refletir a movimentação.
    expect(await saldoDaConta(request, contaOrigem.id)).toBe(saldoOrigemAntes - 300)
    expect(await saldoDaConta(request, contaDestino.id)).toBe(saldoDestinoAntes + 300)

    // Conta de outro usuário como destino: 404, sem confirmar que
    // ela existe — mesmo isolamento do resto da API.
    const alheia = await request.post(`${API_URL}/transfers`, {
      headers: auth(usuario.token),
      data: {
        fromAccountId: contaOrigem.id,
        toAccountId: contaAlheia.id,
        amount: 10,
        description: 'Tentativa para conta alheia',
        date: hoje(),
      },
    })
    expect(alheia.status()).toBe(404)
  })

  test('orçamento calcula gasto, restante e percentual; duplicado responde 400', async ({ request }) => {
    // Categoria própria para o gasto do mês ser só o deste teste.
    const categoria = await criarCategoria(request, usuario.token, { tipo: 'EXPENSE' })
    await criarTransacao(request, usuario.token, {
      contaId: contaOrigem.id,
      categoriaId: categoria.id,
      valor: 200,
      descricao: `Gasto do orçamento ${sufixo}`,
    })

    const resposta = await request.post(`${API_URL}/budgets`, {
      headers: auth(usuario.token),
      data: { categoryId: categoria.id, monthlyLimit: 500 },
    })
    expect(resposta.status()).toBe(201)

    const lista = await request.get(`${API_URL}/budgets`, { headers: auth(usuario.token) })
    expect(lista.status()).toBe(200)
    const orcamento = (await lista.json()).find((b) => b.categoryId === categoria.id)
    expect(orcamento).toBeTruthy()
    expect(Number(orcamento.spentThisMonth)).toBe(200)
    expect(Number(orcamento.remaining)).toBe(300)
    expect(Number(orcamento.percentageUsed)).toBe(40)

    // Um limite por categoria: o segundo cadastro é recusado.
    const duplicado = await request.post(`${API_URL}/budgets`, {
      headers: auth(usuario.token),
      data: { categoryId: categoria.id, monthlyLimit: 800 },
    })
    expect(duplicado.status()).toBe(400)
  })

  test('recorrente vencida gera as ocorrências e regra pausada não gera', async ({ request }) => {
    const categoria = await criarCategoria(request, usuario.token, { tipo: 'EXPENSE' })
    const descricao = `Recorrente E2E ${sufixo}`

    // Começando dois meses atrás, no dia 1: já venceram pelo menos
    // os dois meses passados (e o dia 1 deste mês também).
    const resposta = await request.post(`${API_URL}/recurring-transactions`, {
      headers: auth(usuario.token),
      data: {
        accountId: contaOrigem.id,
        categoryId: categoria.id,
        type: 'EXPENSE',
        amount: 90,
        description: descricao,
        dayOfMonth: 1,
        startMonth: mesDeslocado(-2),
        active: true,
      },
    })
    expect(resposta.status()).toBe(201)

    // A geração é preguiçosa: listar transações coloca em dia o que
    // venceu, sem duplicar mês já gerado.
    const lista = await request.get(
      `${API_URL}/transactions?categoryId=${categoria.id}&size=100`,
      { headers: auth(usuario.token) },
    )
    expect(lista.status()).toBe(200)
    const ocorrencias = (await lista.json()).content.filter((t) => t.description === descricao)
    expect(ocorrencias.length).toBeGreaterThanOrEqual(2)
    const meses = ocorrencias.map((t) => t.date.slice(0, 7))
    expect(new Set(meses).size).toBe(meses.length)

    // Regra já pausada, mesmo com início no passado, não gera nada
    // e não tem próxima ocorrência.
    const categoriaPausada = await criarCategoria(request, usuario.token, { tipo: 'EXPENSE' })
    const descricaoPausada = `Recorrente pausada ${sufixo}`
    const pausada = await request.post(`${API_URL}/recurring-transactions`, {
      headers: auth(usuario.token),
      data: {
        accountId: contaOrigem.id,
        categoryId: categoriaPausada.id,
        type: 'EXPENSE',
        amount: 50,
        description: descricaoPausada,
        dayOfMonth: 1,
        startMonth: mesDeslocado(-2),
        active: false,
      },
    })
    expect(pausada.status()).toBe(201)
    expect((await pausada.json()).nextOccurrence).toBeNull()

    const listaPausada = await request.get(
      `${API_URL}/transactions?categoryId=${categoriaPausada.id}&size=100`,
      { headers: auth(usuario.token) },
    )
    const geradas = (await listaPausada.json()).content.filter(
      (t) => t.description === descricaoPausada,
    )
    expect(geradas).toHaveLength(0)
  })

  test('parcelamento em 3x soma o total exato e excluir o grupo apaga tudo', async ({ request }) => {
    const resposta = await request.post(`${API_URL}/transactions/installments`, {
      headers: auth(usuario.token),
      data: {
        accountId: contaDestino.id,
        categoryId: categoriaDespesa.id,
        type: 'EXPENSE',
        // 100 em 3 não divide redondo: a divisão em centavos tem
        // que fechar a soma (33,34 + 33,33 + 33,33).
        totalAmount: 100,
        installments: 3,
        description: `Compra parcelada ${sufixo}`,
        firstDate: hoje(),
      },
    })
    expect(resposta.status()).toBe(201)
    const parcelas = await resposta.json()
    expect(parcelas).toHaveLength(3)
    const soma = parcelas.reduce((total, p) => total + Number(p.amount), 0)
    expect(soma).toBeCloseTo(100, 2)
    expect(parcelas.map((p) => p.installmentNumber)).toEqual([1, 2, 3])
    expect(parcelas.every((p) => p.installmentTotal === 3)).toBe(true)

    const grupoId = parcelas[0].installmentGroupId
    expect(grupoId).toBeTruthy()

    const exclusao = await request.delete(`${API_URL}/transactions/installments/${grupoId}`, {
      headers: auth(usuario.token),
    })
    expect(exclusao.status()).toBe(204)

    for (const parcela of parcelas) {
      const consulta = await request.get(`${API_URL}/transactions/${parcela.id}`, {
        headers: auth(usuario.token),
      })
      expect(consulta.status()).toBe(404)
    }
  })

  test('importação CSV marca duplicada e erro na prévia e confirma só a linha pronta', async ({ request }) => {
    const categoria = await criarCategoria(request, usuario.token, { tipo: 'EXPENSE' })
    const descricaoDuplicada = `Importada duplicada ${sufixo}`
    const descricaoNova = `Importada nova ${sufixo}`

    // A linha duplicada já existe no banco: mesma conta, data,
    // valor, tipo e descrição do que vem no arquivo.
    await criarTransacao(request, usuario.token, {
      contaId: contaOrigem.id,
      categoriaId: categoria.id,
      valor: 77.7,
      descricao: descricaoDuplicada,
    })

    const csv = [
      'data;descricao;valor',
      `${hojeBr()};${descricaoNova};-88,80`,
      `${hojeBr()};${descricaoDuplicada};-77,70`,
      `32/13/2026;Linha quebrada ${sufixo};-10,00`,
    ].join('\n')

    const previa = await request.post(`${API_URL}/transactions/import/preview`, {
      headers: auth(usuario.token),
      multipart: {
        accountId: String(contaOrigem.id),
        file: { name: 'extrato.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf-8') },
      },
    })
    expect(previa.status()).toBe(200)
    const corpo = await previa.json()
    expect(corpo.summary).toEqual({ total: 3, ok: 1, duplicates: 1, errors: 1 })
    const porDescricao = Object.fromEntries(corpo.rows.map((r) => [r.description, r]))
    expect(porDescricao[descricaoNova].status).toBe('OK')
    expect(porDescricao[descricaoDuplicada].status).toBe('DUPLICATE')

    // Confirma só a linha pronta, como a tela faz com as marcadas.
    const linhaPronta = corpo.rows.find((r) => r.status === 'OK')
    const confirmacao = await request.post(`${API_URL}/transactions/import`, {
      headers: auth(usuario.token),
      data: {
        accountId: contaOrigem.id,
        rows: [
          {
            date: linhaPronta.date,
            description: linhaPronta.description,
            amount: linhaPronta.amount,
            type: linhaPronta.type,
            categoryId: categoria.id,
          },
        ],
      },
    })
    expect(confirmacao.status()).toBe(201)
    expect((await confirmacao.json()).imported).toBe(1)

    const lista = await request.get(
      `${API_URL}/transactions?categoryId=${categoria.id}&size=100`,
      { headers: auth(usuario.token) },
    )
    const descricoes = (await lista.json()).content.map((t) => t.description)
    expect(descricoes).toContain(descricaoNova)
    // A duplicada continua existindo uma vez só: a do cadastro manual.
    expect(descricoes.filter((d) => d === descricaoDuplicada)).toHaveLength(1)
  })


  test('meta de economia calcula progresso e aporte mensal; aporte, retirada e isolamento', async ({ request }) => {
    const nome = `Meta E2E ${sufixo}`
    const resposta = await request.post(`${API_URL}/savings-goals`, {
      headers: auth(usuario.token),
      data: {
        name: nome,
        targetAmount: 1000,
        currentAmount: 250,
        targetDate: dataDeslocadaMeses(2),
      },
    })
    expect(resposta.status()).toBe(201)
    const meta = await resposta.json()
    expect(Number(meta.progressPercent)).toBe(25)
    expect(Number(meta.remainingAmount)).toBe(750)
    expect(meta.monthsRemaining).toBe(2)
    expect(Number(meta.suggestedMonthlyAmount)).toBe(375)

    // Aporte soma e a resposta já vem recalculada.
    const aporte = await request.post(`${API_URL}/savings-goals/${meta.id}/deposits`, {
      headers: auth(usuario.token),
      data: { amount: 250 },
    })
    expect(aporte.status()).toBe(200)
    const depoisDoAporte = await aporte.json()
    expect(Number(depoisDoAporte.currentAmount)).toBe(500)
    expect(Number(depoisDoAporte.progressPercent)).toBe(50)

    // Retirar mais do que foi guardado é recusado.
    const retirada = await request.post(`${API_URL}/savings-goals/${meta.id}/deposits`, {
      headers: auth(usuario.token),
      data: { amount: -501 },
    })
    expect(retirada.status()).toBe(400)

    // Meta de outro usuário: consultar e aportar respondem 404.
    const alheia = await request.get(`${API_URL}/savings-goals/${meta.id}`, {
      headers: auth(outroUsuario.token),
    })
    expect(alheia.status()).toBe(404)
    const aporteAlheio = await request.post(`${API_URL}/savings-goals/${meta.id}/deposits`, {
      headers: auth(outroUsuario.token),
      data: { amount: 10 },
    })
    expect(aporteAlheio.status()).toBe(404)

    // Excluir tira a meta da listagem.
    const exclusao = await request.delete(`${API_URL}/savings-goals/${meta.id}`, {
      headers: auth(usuario.token),
    })
    expect(exclusao.status()).toBe(204)
    const lista = await request.get(`${API_URL}/savings-goals`, {
      headers: auth(usuario.token),
    })
    expect((await lista.json()).some((g) => g.id === meta.id)).toBe(false)
  })

  test('exportação CSV baixa com filtros e o arquivo volta pela importação', async ({ request }) => {
    const categoria = await criarCategoria(request, usuario.token, { tipo: 'EXPENSE' })
    const descricao = `Exportável; com separador ${sufixo}`
    await criarTransacao(request, usuario.token, {
      contaId: contaOrigem.id,
      categoriaId: categoria.id,
      valor: 1234.56,
      descricao,
    })

    const exportacao = await request.get(
      `${API_URL}/transactions/export?categoryId=${categoria.id}`,
      { headers: auth(usuario.token) },
    )
    expect(exportacao.status()).toBe(200)
    expect(exportacao.headers()['content-type']).toContain('text/csv')
    expect(exportacao.headers()['content-disposition'])
      .toMatch(/attachment; filename="?fintrack-transacoes-\d{4}-\d{2}-\d{2}\.csv"?/)

    const csv = await exportacao.text()
    // BOM para o Excel, cabeçalho pt-BR, descrição escapada entre
    // aspas e despesa negativa com milhar e decimal brasileiros.
    expect(csv.startsWith('\uFEFFData;Descrição;Categoria;Conta;Tipo;Valor')).toBe(true)
    expect(csv).toContain(`"${descricao}"`)
    expect(csv).toContain('Despesa;-1.234,56')

    // Ida e volta: o arquivo exportado entra na prévia da importação
    // (noutra conta, para não cair como duplicada) como linha pronta.
    const previa = await request.post(`${API_URL}/transactions/import/preview`, {
      headers: auth(usuario.token),
      multipart: {
        accountId: String(contaDestino.id),
        file: {
          name: 'fintrack-transacoes.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(csv, 'utf-8'),
        },
      },
    })
    expect(previa.status()).toBe(200)
    const corpo = await previa.json()
    expect(corpo.summary).toEqual({ total: 1, ok: 1, duplicates: 0, errors: 0 })
    expect(corpo.rows[0].description).toBe(descricao)
    expect(Number(corpo.rows[0].amount)).toBe(1234.56)
    expect(corpo.rows[0].type).toBe('EXPENSE')

    // Filtro por conta de outro usuário não vaza nada: arquivo só
    // com o cabeçalho.
    const alheia = await request.get(
      `${API_URL}/transactions/export?accountId=${contaAlheia.id}`,
      { headers: auth(usuario.token) },
    )
    expect(alheia.status()).toBe(200)
    expect((await alheia.text()).trim().split('\r\n')).toHaveLength(1)
  })

  // Recuperação de senha sem depender de e-mail de verdade: o pedido
  // responde a mesma mensagem genérica para e-mail cadastrado e não
  // cadastrado (não revela quem tem conta), e um token inventado é
  // recusado com o 400 genérico. O fluxo completo com o link do
  // e-mail é coberto pelos testes unitários do backend, com o
  // remetente mockado.
  test('recuperação de senha responde genérico e recusa token inválido', async ({ request }) => {
    const cadastrado = await request.post(`${API_URL}/auth/forgot-password`, {
      data: { email: usuario.email },
    })
    expect(cadastrado.status()).toBe(200)
    const mensagem = (await cadastrado.json()).message
    expect(mensagem).toContain('Se o e-mail estiver cadastrado')

    const desconhecido = await request.post(`${API_URL}/auth/forgot-password`, {
      data: { email: 'ninguem-nunca-cadastrado@teste.example.com' },
    })
    expect(desconhecido.status()).toBe(200)
    // Mesma mensagem nos dois casos: nada vaza sobre o cadastro.
    expect((await desconhecido.json()).message).toBe(mensagem)

    const invalido = await request.post(`${API_URL}/auth/reset-password`, {
      data: { token: 'token-inventado-que-nao-existe', newPassword: 'nova-senha-123' },
    })
    expect(invalido.status()).toBe(400)
    expect((await invalido.json()).message).toContain('Link inválido ou expirado')
  })

  // Por último de propósito: a detecção de reuso revoga a família
  // inteira da sessão. O token de acesso continua válido até
  // expirar, mas nenhum teste depois deste deve depender do refresh.
  //
  // O refresh viaja em cookie httpOnly: o contexto de requisição do
  // Playwright guarda os cookies entre chamadas, igual ao navegador.
  // Contexto dedicado aqui porque o compartilhado já logou dois
  // usuários (o cookie dele é o do último login) e porque o reuso
  // precisa reapresentar o cookie antigo na mão, num contexto limpo.
  test('alertas por e-mail nascem desligados, ligam e são isolados por usuário', async ({ request }) => {
    const inicial = await request.get(`${API_URL}/alert-preferences`, {
      headers: auth(usuario.token),
    })
    expect(inicial.status()).toBe(200)
    const preferenciasIniciais = await inicial.json()
    expect(preferenciasIniciais.budgetAlertsEnabled).toBe(false)
    expect(preferenciasIniciais.monthlySummaryEnabled).toBe(false)

    const ligando = await request.put(`${API_URL}/alert-preferences`, {
      headers: auth(usuario.token),
      data: { budgetAlertsEnabled: true, recurringAlertsEnabled: true, monthlySummaryEnabled: true },
    })
    expect(ligando.status()).toBe(200)
    const preferenciasLigadas = await ligando.json()
    expect(preferenciasLigadas.budgetAlertsEnabled).toBe(true)
    expect(preferenciasLigadas.recurringAlertsEnabled).toBe(true)
    expect(preferenciasLigadas.monthlySummaryEnabled).toBe(true)

    // Ligar para um usuário não liga para o outro.
    const doOutro = await request.get(`${API_URL}/alert-preferences`, {
      headers: auth(outroUsuario.token),
    })
    const preferenciasDoOutro = await doOutro.json()
    expect(preferenciasDoOutro.budgetAlertsEnabled).toBe(false)
    expect(preferenciasDoOutro.recurringAlertsEnabled).toBe(false)
    expect(preferenciasDoOutro.monthlySummaryEnabled).toBe(false)

    // Desliga de volta para não afetar os demais testes da suíte.
    const desligando = await request.put(`${API_URL}/alert-preferences`, {
      headers: auth(usuario.token),
      data: { budgetAlertsEnabled: false, recurringAlertsEnabled: false, monthlySummaryEnabled: false },
    })
    const preferenciasDesligadas = await desligando.json()
    expect(preferenciasDesligadas.budgetAlertsEnabled).toBe(false)
    expect(preferenciasDesligadas.recurringAlertsEnabled).toBe(false)
    expect(preferenciasDesligadas.monthlySummaryEnabled).toBe(false)

    // Sem autenticação, nada de preferência.
    const anonimo = await request.get(`${API_URL}/alert-preferences`)
    expect(anonimo.status()).toBe(401)
  })

  test('refresh em cookie rotaciona, reuso derruba a família e logout revoga', async () => {
    const sessao = await playwrightRequest.newContext()
    try {
      const login = await sessao.post(`${API_URL}/auth/login`, {
        data: { email: usuario.email, password: usuario.senha },
      })
      expect(login.status()).toBe(200)
      // O refresh não aparece no corpo: só no cookie, httpOnly e
      // restrito às rotas de autenticação.
      expect((await login.json()).refreshToken).toBeUndefined()
      const cookieInicial = login.headers()['set-cookie']
      expect(cookieInicial).toContain('fintrack_refresh=')
      expect(cookieInicial).toContain('HttpOnly')
      expect(cookieInicial).toContain('Path=/api/auth')
      const valorInicial = /fintrack_refresh=([^;]+)/.exec(cookieInicial)[1]

      // Renovar não manda corpo: o contexto anexa o cookie sozinho e
      // guarda o cookie rotacionado da resposta.
      const renovacao = await sessao.post(`${API_URL}/auth/refresh`)
      expect(renovacao.status()).toBe(200)
      expect((await renovacao.json()).token).toBeTruthy()
      const cookieNovo = renovacao.headers()['set-cookie']
      expect(cookieNovo).toContain('fintrack_refresh=')
      expect(/fintrack_refresh=([^;]+)/.exec(cookieNovo)[1]).not.toBe(valorInicial)

      // Reapresentar o cookie antigo é sinal de roubo: 401 e a
      // família inteira cai, inclusive o token recém-emitido — a
      // renovação seguinte, já com o cookie novo, também é recusada.
      const reusoContexto = await playwrightRequest.newContext()
      try {
        const reuso = await reusoContexto.post(`${API_URL}/auth/refresh`, {
          headers: { Cookie: `fintrack_refresh=${valorInicial}` },
        })
        expect(reuso.status()).toBe(401)
      } finally {
        await reusoContexto.dispose()
      }
      const depoisDoReuso = await sessao.post(`${API_URL}/auth/refresh`)
      expect(depoisDoReuso.status()).toBe(401)

      // Logout revoga a sessão de verdade e apaga o cookie: login
      // novo no mesmo contexto, logout sem corpo e a renovação
      // seguinte é recusada.
      const loginNovo = await sessao.post(`${API_URL}/auth/login`, {
        data: { email: usuario.email, password: usuario.senha },
      })
      expect(loginNovo.status()).toBe(200)

      const logout = await sessao.post(`${API_URL}/auth/logout`)
      expect(logout.status()).toBe(204)
      expect(logout.headers()['set-cookie']).toContain('Max-Age=0')

      const depoisDoLogout = await sessao.post(`${API_URL}/auth/refresh`)
      expect(depoisDoLogout.status()).toBe(401)
    } finally {
      await sessao.dispose()
    }
  })
})
