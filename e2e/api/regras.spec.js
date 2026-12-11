// Testes de API: regras de negócio e isolamento entre usuários.
//
// A regra mais importante aqui é o isolamento: um usuário nunca pode
// enxergar nem alterar dados de outro. A API responde 404 nesses
// casos (e não 403) para não confirmar que o registro existe.

import { test, expect } from '@playwright/test'
import {
  API_URL,
  criarCenarioBasico,
  criarTransacao,
  criarUsuario,
  hoje,
} from '../support/api.js'

function auth(token) {
  return { Authorization: `Bearer ${token}` }
}

test.describe('API: isolamento entre usuários', () => {
  test('usuário B não acessa conta, categoria nem transação do usuário A', async ({ request }) => {
    const a = await criarCenarioBasico(request)
    const transacao = await criarTransacao(request, a.usuario.token, {
      contaId: a.conta.id,
      categoriaId: a.categoriaDespesa.id,
    })
    const b = await criarUsuario(request)

    for (const caminho of [
      `/accounts/${a.conta.id}`,
      `/categories/${a.categoriaDespesa.id}`,
      `/transactions/${transacao.id}`,
    ]) {
      const resposta = await request.get(`${API_URL}${caminho}`, { headers: auth(b.token) })
      expect(resposta.status(), caminho).toBe(404)
    }
  })

  test('usuário B não cria transação na conta do usuário A', async ({ request }) => {
    const a = await criarCenarioBasico(request)
    const b = await criarCenarioBasico(request)

    const resposta = await request.post(`${API_URL}/transactions`, {
      headers: auth(b.usuario.token),
      data: {
        accountId: a.conta.id,
        categoryId: b.categoriaDespesa.id,
        type: 'EXPENSE',
        amount: 50,
        description: 'Tentativa em conta alheia',
        date: hoje(),
      },
    })

    expect(resposta.status()).toBe(404)
  })
})

test.describe('API: validação de paginação e filtros', () => {
  test('size acima do limite, page negativa e datas invertidas devolvem 400 com details', async ({ request }) => {
    const { usuario } = await criarCenarioBasico(request)

    const casos = [
      '/transactions?size=100000',
      '/transactions?size=0',
      '/transactions?page=-1',
      '/transactions?startDate=2026-02-01&endDate=2026-01-01',
    ]
    for (const caminho of casos) {
      const resposta = await request.get(`${API_URL}${caminho}`, { headers: auth(usuario.token) })
      expect(resposta.status(), caminho).toBe(400)
      const corpo = await resposta.json()
      expect(corpo.message, caminho).toBeTruthy()
      expect(Array.isArray(corpo.details) && corpo.details.length > 0, caminho).toBe(true)
    }
  })

  test('paginação válida continua funcionando', async ({ request }) => {
    const { usuario } = await criarCenarioBasico(request)

    const resposta = await request.get(`${API_URL}/transactions?page=0&size=10`, {
      headers: auth(usuario.token),
    })

    expect(resposta.status()).toBe(200)
    const corpo = await resposta.json()
    expect(Array.isArray(corpo.content)).toBe(true)
  })
})

test.describe('API: relatórios', () => {
  test('resumo mensal confere com a massa criada', async ({ request }) => {
    const { usuario, conta, categoriaDespesa, categoriaReceita } = await criarCenarioBasico(request)
    await criarTransacao(request, usuario.token, {
      contaId: conta.id, categoriaId: categoriaReceita.id, tipo: 'INCOME', valor: 1000,
    })
    await criarTransacao(request, usuario.token, {
      contaId: conta.id, categoriaId: categoriaDespesa.id, tipo: 'EXPENSE', valor: 250,
    })

    const agora = new Date()
    const resposta = await request.get(
      `${API_URL}/reports/monthly-summary?year=${agora.getFullYear()}&month=${agora.getMonth() + 1}`,
      { headers: auth(usuario.token) },
    )

    expect(resposta.status()).toBe(200)
    const resumo = await resposta.json()
    expect(Number(resumo.totalIncome)).toBe(1000)
    expect(Number(resumo.totalExpense)).toBe(250)
    expect(Number(resumo.balance)).toBe(750)
  })

  test('evolução do saldo sempre traz 12 meses', async ({ request }) => {
    const { usuario, conta, categoriaDespesa } = await criarCenarioBasico(request)
    await criarTransacao(request, usuario.token, {
      contaId: conta.id, categoriaId: categoriaDespesa.id, valor: 80,
    })

    const resposta = await request.get(`${API_URL}/reports/balance-evolution`, {
      headers: auth(usuario.token),
    })

    expect(resposta.status()).toBe(200)
    const evolucao = await resposta.json()
    // Meses sem movimento vêm zerados, não omitidos: o gráfico do
    // frontend depende de receber sempre a janela completa.
    expect(evolucao).toHaveLength(12)
    const ultimo = evolucao[evolucao.length - 1]
    expect(Number(ultimo.expense)).toBe(80)
  })
})

test.describe('API: tipo imutável', () => {
  test('trocar o tipo da conta ou da categoria devolve 400', async ({ request }) => {
    const { usuario, conta, categoriaDespesa } = await criarCenarioBasico(request)

    const contaResposta = await request.put(`${API_URL}/accounts/${conta.id}`, {
      headers: auth(usuario.token),
      data: { name: conta.name, type: 'SAVINGS', description: conta.description },
    })
    expect(contaResposta.status()).toBe(400)

    const categoriaResposta = await request.put(`${API_URL}/categories/${categoriaDespesa.id}`, {
      headers: auth(usuario.token),
      data: { name: categoriaDespesa.name, type: 'INCOME', color: categoriaDespesa.color },
    })
    expect(categoriaResposta.status()).toBe(400)
  })

  test('editar mantendo o tipo continua funcionando', async ({ request }) => {
    const { usuario, conta } = await criarCenarioBasico(request)

    const resposta = await request.put(`${API_URL}/accounts/${conta.id}`, {
      headers: auth(usuario.token),
      data: { name: 'Conta Renomeada', type: conta.type, description: conta.description },
    })

    expect(resposta.status()).toBe(200)
    expect((await resposta.json()).name).toBe('Conta Renomeada')
  })
})

test.describe('API: troca de senha', () => {
  test('exige a senha atual e a nova passa a valer no login', async ({ request }) => {
    const usuario = await criarUsuario(request)
    const novaSenha = 'nova-senha-de-teste-456'

    // Sem a senha atual: recusado, nada muda.
    let resposta = await request.put(`${API_URL}/users/me`, {
      headers: auth(usuario.token),
      data: { password: novaSenha },
    })
    expect(resposta.status()).toBe(400)

    // Com a senha atual errada: recusado também.
    resposta = await request.put(`${API_URL}/users/me`, {
      headers: auth(usuario.token),
      data: { password: novaSenha, currentPassword: 'senha-atual-errada' },
    })
    expect(resposta.status()).toBe(400)
    expect((await resposta.json()).message).toContain('Senha atual incorreta')

    // Com a senha atual correta: troca feita.
    resposta = await request.put(`${API_URL}/users/me`, {
      headers: auth(usuario.token),
      data: { password: novaSenha, currentPassword: usuario.senha },
    })
    expect(resposta.status()).toBe(200)

    // A senha antiga para de funcionar e a nova entra.
    const loginAntigo = await request.post(`${API_URL}/auth/login`, {
      data: { email: usuario.email, password: usuario.senha },
    })
    expect(loginAntigo.status()).toBe(401)

    const loginNovo = await request.post(`${API_URL}/auth/login`, {
      data: { email: usuario.email, password: novaSenha },
    })
    expect(loginNovo.status()).toBe(200)
  })
})
