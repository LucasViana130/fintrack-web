// Testes de fluxo: cadastro, login e rota protegida.
//
// O teste da senha errada é a regressão do bug do toast que sumia:
// antes da Fase 3, o interceptor de 401 recarregava a página no erro
// do próprio login e a mensagem desaparecia antes de ser lida.

import { randomUUID } from 'node:crypto'
import { test, expect } from '../support/fixtures.js'
import { SENHA_TESTE, criarUsuario } from '../support/api.js'

test.describe('Fluxo: autenticação', () => {
  test('cadastro cria a conta e redireciona para o login', async ({ page }) => {
    const email = `e2e-${randomUUID()}@example.com`

    await page.goto('/register')
    await page.getByLabel('Nome completo').fill('Pessoa de Teste')
    await page.getByLabel('E-mail').fill(email)
    await page.getByLabel('Senha', { exact: true }).fill(SENHA_TESTE)
    await page.getByTestId('register-submit').click()

    // Cadastro não autentica sozinho: volta para o login com o aviso.
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByText('Conta criada! Faça o login.')).toBeVisible()
  })

  test('login com senha errada mostra o erro e permanece na tela', async ({ page, request }) => {
    const usuario = await criarUsuario(request)

    await page.goto('/login')
    await page.getByLabel('E-mail').fill(usuario.email)
    await page.getByLabel('Senha', { exact: true }).fill('senha-errada-456')
    await page.getByTestId('login-submit').click()

    await expect(page.getByText('E-mail ou senha inválidos.')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('login correto entra no dashboard', async ({ page, request }) => {
    const usuario = await criarUsuario(request)

    await page.goto('/login')
    await page.getByLabel('E-mail').fill(usuario.email)
    await page.getByLabel('Senha', { exact: true }).fill(usuario.senha)
    await page.getByTestId('login-submit').click()

    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole('heading', { name: /Olá,/ })).toBeVisible()
  })

  test('rota protegida sem login redireciona para o login', async ({ page }) => {
    await page.goto('/accounts')

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Entrar na conta' })).toBeVisible()
  })

  test('sair encerra a sessão e volta para o login', async ({ page, usuarioAutenticado }) => {
    await page.goto('/dashboard')
    await expect(page.getByTestId('nav-accounts')).toBeVisible()

    await page.getByTestId('logout-button').click()

    await expect(page).toHaveURL(/\/login$/)
    // Depois de sair, rota protegida não abre mais.
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login$/)
  })
})
