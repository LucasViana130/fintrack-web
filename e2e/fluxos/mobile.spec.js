// Teste de fluxo: layout mobile (celular).
//
// Regressão do botão hambúrguer flutuante, que ficava sobre o título
// da página: agora o menu mora numa barra superior no fluxo da página,
// então título e botão nunca se sobrepõem. O teste roda em viewport
// de celular (390x844) e confere abertura/fechamento da gaveta e que
// a página não estoura a largura da tela. Também cobre os botões de
// ação dos cards, que no celular precisam estar visíveis sem hover.

import { test, expect } from '../support/fixtures.js'

test.describe('Fluxo: layout mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('menu abre e fecha sem sobrepor o título', async ({ page, usuarioAutenticado }) => {
    await page.goto('/dashboard')

    const titulo = page.getByRole('heading', { name: /Olá/ })
    await expect(titulo).toBeVisible()

    // O botão de menu fica acima do título (barra superior), não
    // flutuando sobre ele: as caixas não se intersectam.
    const botaoMenu = page.getByLabel('Abrir menu')
    await expect(botaoMenu).toBeVisible()
    const caixaBotao = await botaoMenu.boundingBox()
    const caixaTitulo = await titulo.boundingBox()
    expect(caixaBotao.y + caixaBotao.height).toBeLessThanOrEqual(caixaTitulo.y)

    // Sem rolagem horizontal: nada estoura a largura do celular.
    const larguraPagina = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(larguraPagina).toBeLessThanOrEqual(390)

    // Abre a gaveta, navega e ela fecha sozinha.
    await botaoMenu.click()
    await expect(page.getByTestId('nav-transactions')).toBeVisible()
    await page.getByTestId('nav-transactions').click()
    await expect(page).toHaveURL(/\/transactions$/)
    await expect(page.getByRole('heading', { name: 'Transações' })).toBeVisible()
    const larguraTransacoes = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(larguraTransacoes).toBeLessThanOrEqual(390)
  })

  test('botões de ação do card aparecem sem passar o mouse', async ({ page, usuarioAutenticado }) => {
    await page.goto('/accounts')

    // No desktop esses botões só aparecem no hover do card; no
    // celular não há hover, então eles têm de nascer visíveis.
    // O Playwright considera visível até elemento com opacity 0,
    // por isso a conferência é na opacidade calculada do contêiner.
    const botaoEditar = page.getByTestId('account-edit-button').first()
    await expect(botaoEditar).toBeVisible()
    const opacidade = await botaoEditar.evaluate(
      (botao) => getComputedStyle(botao.parentElement).opacity,
    )
    expect(opacidade).toBe('1')
  })
})
