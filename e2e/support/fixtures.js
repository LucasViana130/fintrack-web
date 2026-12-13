// Fixtures compartilhadas pelos testes de fluxo (interface).
//
// A fixture `usuarioAutenticado` entrega uma página já logada: cria o
// usuário pela API e injeta token e dados do usuário no localStorage,
// que é onde o frontend guarda a sessão (chaves fintrack_token e
// fintrack_user). Assim cada teste começa direto na tela que quer
// exercitar, sem repetir o login clicando — o login pela tela tem
// testes próprios em e2e/fluxos/autenticacao.spec.js.
//
// O cookie httpOnly de refresh não é injetado — nem daria: ele nasceu
// no contexto de API, não no navegador, e httpOnly não se escreve
// pelo JavaScript da página. Não faz falta: o acesso injetado vale
// 15 minutos, muito além da duração de um teste. Se um dia um fluxo
// precisar exercitar a renovação pela tela, o caminho é logar pela
// interface, que é quando o navegador recebe o cookie de verdade.

import { test as base, expect } from '@playwright/test'
import { criarCenarioBasico } from './api.js'

export const test = base.extend({
  // Usuário novo, com conta e categorias, já autenticado na página.
  usuarioAutenticado: async ({ page, request }, use) => {
    const cenario = await criarCenarioBasico(request)

    // addInitScript roda antes de qualquer script da página, então o
    // React já nasce enxergando a sessão no localStorage. A trava com
    // sessionStorage garante injeção única: sem ela, cada navegação
    // recriaria a sessão e o teste de logout nunca sairia de verdade.
    await page.addInitScript(
      ({ token, user }) => {
        if (sessionStorage.getItem('e2e-sessao-injetada')) return
        sessionStorage.setItem('e2e-sessao-injetada', '1')
        localStorage.setItem('fintrack_token', token)
        localStorage.setItem('fintrack_user', JSON.stringify(user))
      },
      {
        token: cenario.usuario.token,
        user: cenario.usuario.user,
      },
    )

    await use(cenario)
  },
})

export { expect }
