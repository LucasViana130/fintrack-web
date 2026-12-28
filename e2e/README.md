# Testes E2E e de API (Playwright)

Suíte de testes do FinTrack. São dois projetos:

- **`api`** (`e2e/api/`): testes que falam direto com a API usando o
  `request` do Playwright. Não precisam de navegador.
- **`chromium`** (`e2e/fluxos/`): testes de fluxo na interface, em
  viewport desktop — exceto os specs mobile (`mobile.spec.js` e
  `compartilhamento-mobile.spec.js`), em 390px.

Quase todo teste cria o próprio usuário com e-mail único pela API,
então a suíte pode rodar em paralelo e ser repetida sem limpar o
banco. A exceção são os specs `funcionalidades.spec.js` (API e
interface), que compartilham usuários e rodam em série para não
gastar cadastro e login à toa. Nenhuma credencial real é usada: as
senhas são descartáveis e o banco deve ser de teste.

Atenção ao rate limit de autenticação: uma rodada completa faz
dezenas de cadastros e logins do mesmo IP em poucos minutos e
encosta nos limites de produção (cadastro 30, login 40 a cada 5
minutos). No CI o workflow afrouxa os limites via
`AUTH_RATE_LIMIT_*`; rodando local contra uma API com os padrões,
suba a API com esses limites maiores ou espaçe as rodadas.

## Pré-requisitos

1. Backend rodando em `http://localhost:8080` com um banco
   descartável (na máquina de desenvolvimento, o caminho mais
   simples é o `docker compose` do repositório do backend).
2. Dependências do frontend instaladas: `npm install`
3. Navegador do Playwright, uma única vez:
   `npx playwright install chromium`
   (no Linux, se faltarem bibliotecas do sistema:
   `npx playwright install --with-deps chromium`)

O frontend (Vite, porta 5173) sobe sozinho durante os testes, pela
configuração `webServer` do `playwright.config.js`.

## Comandos

```bash
npm run test:e2e        # suíte completa (API + interface)
npm run test:e2e:api    # só os testes de API (sem navegador)
npm run test:e2e:ui     # só os fluxos de interface
npm run test:e2e:report # abre o relatório HTML da última execução
```

## Variáveis de ambiente

- `E2E_API_URL`: URL da API sob teste
  (padrão `http://localhost:8080/api`).
- `E2E_BASE_URL`: URL do frontend
  (padrão `http://localhost:5173`).
