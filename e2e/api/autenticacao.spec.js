// Testes de API: autenticação e formato dos erros.
//
// Estes testes falam direto com a API (sem navegador) e travam o
// contrato que o frontend consome: status HTTP certo e corpo no
// formato { status, error, message }, porque é o campo `message`
// que aparece nos toasts da interface.

import { test, expect } from '@playwright/test'
import { API_URL, SENHA_TESTE, criarUsuario } from '../support/api.js'

test.describe('API: autenticação', () => {
  test('cadastro e login devolvem token e usuário', async ({ request }) => {
    const usuario = await criarUsuario(request)

    expect(usuario.token).toBeTruthy()
    expect(usuario.user.email).toBe(usuario.email)
    // A resposta nunca pode expor a senha, nem o hash dela.
    expect(usuario.user.password).toBeUndefined()
  })

  test('login com senha errada devolve 401 com message', async ({ request }) => {
    const usuario = await criarUsuario(request)

    const resposta = await request.post(`${API_URL}/auth/login`, {
      data: { email: usuario.email, password: 'senha-errada-456' },
    })

    expect(resposta.status()).toBe(401)
    const corpo = await resposta.json()
    expect(corpo.message).toContain('inválidos')
  })

  test('requisição sem token devolve 401 em JSON', async ({ request }) => {
    const resposta = await request.get(`${API_URL}/accounts`)

    expect(resposta.status()).toBe(401)
    expect(resposta.headers()['content-type']).toContain('application/json')
    const corpo = await resposta.json()
    expect(corpo.status).toBe(401)
    expect(corpo.message).toBeTruthy()
  })

  test('token adulterado devolve 401 em JSON', async ({ request }) => {
    const usuario = await criarUsuario(request)
    // Troca o primeiro caractere da assinatura: o token continua com
    // formato de JWT, mas a assinatura deixa de conferir.
    const [cabecalho, payload, assinatura] = usuario.token.split('.')
    const adulterado = `${cabecalho}.${payload}.${assinatura[0] === 'A' ? 'B' : 'A'}${assinatura.slice(1)}`

    const resposta = await request.get(`${API_URL}/accounts`, {
      headers: { Authorization: `Bearer ${adulterado}` },
    })

    expect(resposta.status()).toBe(401)
    expect((await resposta.json()).message).toBeTruthy()
  })

  test('cadastro com e-mail repetido é rejeitado', async ({ request }) => {
    const usuario = await criarUsuario(request)

    const resposta = await request.post(`${API_URL}/auth/register`, {
      data: { name: 'Outra Pessoa', email: usuario.email, password: SENHA_TESTE },
    })

    expect(resposta.status()).toBe(400)
    expect((await resposta.json()).message).toBeTruthy()
  })
})

test.describe('API: formato dos erros', () => {
  test('rota inexistente devolve 404, não 500', async ({ request }) => {
    const { token } = await criarUsuario(request)

    const resposta = await request.get(`${API_URL}/nao-existe`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    expect(resposta.status()).toBe(404)
    expect((await resposta.json()).message).toBeTruthy()
  })

  test('método errado devolve 405, não 500', async ({ request }) => {
    const { token } = await criarUsuario(request)

    const resposta = await request.patch(`${API_URL}/accounts`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    expect(resposta.status()).toBe(405)
    expect((await resposta.json()).message).toBeTruthy()
  })

  test('id não numérico devolve 400, não 500', async ({ request }) => {
    const { token } = await criarUsuario(request)

    const resposta = await request.get(`${API_URL}/transactions/abc`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    expect(resposta.status()).toBe(400)
    expect((await resposta.json()).message).toContain('id')
  })
})
