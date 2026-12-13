// Helpers para falar direto com a API nos testes.
//
// Por que criar massa pela API em vez de clicar na tela? Porque o
// objetivo de cada teste é um fluxo específico: se o teste do
// dashboard precisasse cadastrar, logar, criar conta, categoria e
// transação clicando, ele ficaria lento e quebraria por qualquer
// mudança nas outras telas. Aqui montamos o cenário rápido pela API
// e deixamos os cliques só para o comportamento sob teste.

import { randomUUID } from 'node:crypto'

// URL da API sob teste. O padrão é o backend local; em CI ou em outra
// máquina, aponte E2E_API_URL para onde a API estiver rodando.
export const API_URL = process.env.E2E_API_URL || 'http://localhost:8080/api'

// Senha descartável de teste. Não é segredo de verdade: cada usuário
// de teste é criado na hora, num banco descartável, e abandonado.
export const SENHA_TESTE = 'senha-de-teste-123'

// Data de hoje no formato que a API espera (yyyy-MM-dd), calculada na
// hora para os testes caírem sempre no mês corrente dos relatórios.
export function hoje() {
  return new Date().toISOString().slice(0, 10)
}

function cabecalhoAuth(token) {
  return { Authorization: `Bearer ${token}` }
}

// Registra um usuário novo com e-mail único e já faz login.
// E-mail único por teste é o que permite rodar tudo em paralelo e
// repetir a suíte sem limpar o banco entre execuções.
export async function criarUsuario(request, { nome = 'Usuário de Teste', senha = SENHA_TESTE } = {}) {
  const email = `e2e-${randomUUID()}@example.com`

  const cadastro = await request.post(`${API_URL}/auth/register`, {
    data: { name: nome, email, password: senha },
  })
  if (!cadastro.ok()) {
    throw new Error(`Falha ao registrar usuário de teste: ${cadastro.status()} ${await cadastro.text()}`)
  }

  const login = await request.post(`${API_URL}/auth/login`, {
    data: { email, password: senha },
  })
  if (!login.ok()) {
    throw new Error(`Falha ao logar usuário de teste: ${login.status()} ${await login.text()}`)
  }
  const { token, user } = await login.json()
  // O refresh não vem no corpo: ele fica no cookie httpOnly que o
  // contexto de requisição guarda sozinho. Quem testa sessão faz o
  // próprio login num contexto dedicado (ver funcionalidades.spec).
  return { nome, email, senha, token, user }
}

export async function criarConta(request, token, { nome = 'Conta de Teste', tipo = 'CHECKING' } = {}) {
  const resposta = await request.post(`${API_URL}/accounts`, {
    headers: cabecalhoAuth(token),
    data: { name: nome, type: tipo, description: 'Conta criada pela suíte E2E' },
  })
  if (!resposta.ok()) {
    throw new Error(`Falha ao criar conta de teste: ${resposta.status()} ${await resposta.text()}`)
  }
  return resposta.json()
}

export async function criarCategoria(request, token, { nome, tipo = 'EXPENSE', cor = '#0c8de4' } = {}) {
  const resposta = await request.post(`${API_URL}/categories`, {
    headers: cabecalhoAuth(token),
    // Nome único por padrão para não colidir com categorias de outros
    // testes do mesmo usuário (a API rejeita nome duplicado).
    data: { name: nome || `Categoria ${randomUUID().slice(0, 8)}`, type: tipo, color: cor },
  })
  if (!resposta.ok()) {
    throw new Error(`Falha ao criar categoria de teste: ${resposta.status()} ${await resposta.text()}`)
  }
  return resposta.json()
}

export async function criarTransacao(
  request,
  token,
  { contaId, categoriaId, tipo = 'EXPENSE', valor = 100, descricao = 'Transação de teste', data = hoje() },
) {
  const resposta = await request.post(`${API_URL}/transactions`, {
    headers: cabecalhoAuth(token),
    data: {
      accountId: contaId,
      categoryId: categoriaId,
      type: tipo,
      amount: valor,
      description: descricao,
      date: data,
    },
  })
  if (!resposta.ok()) {
    throw new Error(`Falha ao criar transação de teste: ${resposta.status()} ${await resposta.text()}`)
  }
  return resposta.json()
}

// Cenário pronto mais comum: usuário logado com uma conta, uma
// categoria de despesa e uma de receita, para os testes que só
// precisam de um ponto de partida válido.
export async function criarCenarioBasico(request) {
  const usuario = await criarUsuario(request)
  const conta = await criarConta(request, usuario.token)
  const categoriaDespesa = await criarCategoria(request, usuario.token, { tipo: 'EXPENSE' })
  const categoriaReceita = await criarCategoria(request, usuario.token, { tipo: 'INCOME' })
  return { usuario, conta, categoriaDespesa, categoriaReceita }
}
