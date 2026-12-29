<div align="center">

# FinTrack Web

Interface de um sistema de controle financeiro pessoal.

[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-38BDF8?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![CI frontend](https://github.com/LucasViana130/fintrack-web/actions/workflows/ci.yml/badge.svg)](https://github.com/LucasViana130/fintrack-web/actions/workflows/ci.yml)
[![E2E e API](https://github.com/LucasViana130/fintrack-web/actions/workflows/e2e.yml/badge.svg)](https://github.com/LucasViana130/fintrack-web/actions/workflows/e2e.yml)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=LucasViana130_fintrack-web&metric=alert_status)](https://sonarcloud.io/dashboard?id=LucasViana130_fintrack-web)
[![Deploy](https://img.shields.io/badge/Deploy-Vercel-black?style=flat-square&logo=vercel)](https://vercel.com)

[Aplicação](https://fintrack-web-rosy.vercel.app) ·
[Repositório do backend](https://github.com/LucasViana130/Fintrack)

</div>

## Sobre

Aplicação React que consome a [FinTrack API](https://github.com/LucasViana130/Fintrack): contas (com compartilhamento de uma conta com outra pessoa, em leitura ou edição, por convite de e-mail), categorias, transações, transferências, orçamentos, metas de economia, recorrentes, parcelamento, importação e exportação de CSV e relatórios com gráficos. Em produção roda na Vercel e chama a API no Render; os dois em planos gratuitos. Como a API hiberna após um período sem uso, o primeiro acesso depois de um tempo parado pode demorar cerca de um minuto para carregar os dados.

## Screenshots

Conta de demonstração com dados fictícios.

![Dashboard](docs/screenshots/dashboard.png)

| Transações | Relatórios |
| --- | --- |
| ![Transações](docs/screenshots/transacoes.jpg) | ![Relatórios](docs/screenshots/relatorios.jpg) |

![Orçamentos](docs/screenshots/orcamentos.jpg)

## Telas e funcionalidades

| Rota | Tela |
| --- | --- |
| `/login`, `/register` | Acesso e cadastro |
| `/forgot-password`, `/reset-password` | Recuperação de senha: pedido do link por e-mail (confirmação genérica, não revela se a conta existe) e definição da senha nova a partir do link |
| `/dashboard` | Resumo do mês, evolução do saldo e despesas por categoria |
| `/accounts` | Contas e saldos; compartilhar uma conta com outra pessoa (leitura ou edição), convites pendentes para aceitar/recusar e sair de um compartilhamento |
| `/accept-invite` | Aceite do convite de compartilhamento pelo link do e-mail (prévia pública; aceitar exige estar logado com o e-mail convidado) |
| `/categories` | Categorias de receita e despesa |
| `/transactions` | Transações com filtros; criação avulsa ou parcelada, com prévia das parcelas e selo `i/N`; botão de exportar CSV respeitando os filtros |
| `/transfers` | Transferências entre contas |
| `/budgets` | Orçamentos por categoria, com barra de progresso que muda de cor ao se aproximar e ao passar do limite |
| `/goals` | Metas de economia com barra de progresso, restante, aporte mensal sugerido e botão de aportar/retirar |
| `/recurring` | Regras de transações recorrentes (pausar, reativar, editar, excluir) |
| `/import` | Importação de extrato CSV com tabela de revisão: cada linha vem marcada como pronta, duplicada ou com erro, e a categoria pode ser ajustada antes de confirmar |
| `/reports` | Relatórios do período com gráficos |
| `/settings` | Perfil, troca de nome e de senha (exige a senha atual) e alertas por e-mail de orçamento, de recorrentes vencendo e resumo mensal (ligar/desligar) |

Detalhes de uso: valores e datas formatados em pt-BR, formulários com rótulos associados aos campos e modais com `role="dialog"`, retorno visual com toasts para sucesso e erro, e layouts próprios para telas pequenas na lista de transações.

## Como rodar

Pré-requisitos: Node.js e a API rodando localmente (o caminho mais simples é o `docker compose` do repositório do backend).

```bash
npm install
npm run dev
```

A interface sobe em `http://localhost:5173`. Em desenvolvimento **não** defina `VITE_API_URL`: sem ela, o código chama o caminho relativo `/api` e o proxy do Vite (`vite.config.js`) encaminha para a API em `http://localhost:8080`. Como o navegador enxerga tudo na mesma origem, não há erro de CORS. Definir `VITE_API_URL=http://localhost:8080/api` localmente quebra esse fluxo, porque o navegador passa a chamar a API direto, em outra origem.

Em produção, `VITE_API_URL` aponta para a URL pública da API, incluindo o sufixo `/api`:

```bash
VITE_API_URL=https://fintrack-api-xgyn.onrender.com/api
```

```bash
npm run build    # build de produção em dist/
npm run preview  # serve o build localmente
```

## Sessão

O token de acesso dura 15 minutos e fica no `localStorage`; quem mantém a pessoa logada é o refresh token, de 7 dias, que rotaciona a cada renovação e mora num cookie `httpOnly` — o JavaScript nunca lê o valor dele, então um XSS não tem o que roubar. As chamadas de autenticação vão com `withCredentials` e, em produção, pelo próprio domínio do front: o `vercel.json` tem um rewrite de `/api/:path*` para a API no Render, então login, refresh e logout são same-origin e o cookie nasce first-party no domínio da Vercel. As demais chamadas continuam diretas para a API (`VITE_API_URL`), sem passar pelo proxy. Em desenvolvimento, o proxy do Vite faz o mesmo papel para `/api`. A renovação é invisível: quando uma requisição recebe 401 por expiração, o interceptor do Axios renova a sessão e repete a requisição original com o token novo. Se a renovação falhar, a sessão é limpa e a pessoa volta para o login. O logout avisa o servidor para revogar a sessão e limpa os dados locais.

A peça delicada é a fila de renovação. Quando o acesso expira, é comum várias requisições falharem ao mesmo tempo, porque a tela carrega contas, categorias e transações juntas. Sem coordenação, cada uma dispararia o próprio refresh — e, como o refresh token rotaciona a cada uso, a segunda chamada reusaria um token já revogado, o que o servidor trata como roubo e derruba a sessão inteira. Por isso todas as requisições em voo esperam a mesma promessa de renovação e só então repetem com o acesso novo. Um 401 vindo do próprio login ou cadastro não dispara renovação nem redireciona: é credencial errada, e a pessoa precisa ler o erro na tela.

Quem esquece a senha usa o link "Esqueci minha senha" do login: a API envia um link de uso único (válido por 1 hora) pelo Brevo e responde sempre a mesma confirmação genérica, exista a conta ou não. Redefinir a senha revoga todas as sessões abertas.

Limitações conhecidas: o token de acesso continua no `localStorage`, então um XSS conseguiria usá-lo — mas só pelos 15 minutos de validade, sem como renovar a sessão. O cookie de refresh ainda é gravado com `SameSite=None` + `Secure` pelo backend, mas como em produção ele nasce numa resposta same-origin (rewrite da Vercel), o Safari o trata como first-party e não o descarta ao fechar o navegador — era esse descarte que derrubava a sessão e pedia login toda vez. Quem já estava logado antes dessa mudança precisa logar uma vez para o cookie novo nascer no domínio do front.

## Testes

A suíte Playwright tem 56 testes em dois projetos:

- **`api`** (`e2e/api/`): testes que falam direto com a API usando o `request` do Playwright, sem navegador.
- **`chromium`** (`e2e/fluxos/`): fluxos na interface, em viewport desktop — exceto os specs mobile (`mobile.spec.js` e `compartilhamento-mobile.spec.js`), que rodam em 390px para provar que o menu e o compartilhamento de conta cabem na tela do celular, sem rolagem horizontal.

Quase todo teste cria o próprio usuário com e-mail único pela API, então a suíte roda em paralelo e pode ser repetida sem limpar o banco; os specs de funcionalidades compartilham usuários em série para não gastar cadastro e login à toa. Como a rodada inteira sai do mesmo IP e encosta no rate limit de autenticação, o workflow de E2E afrouxa esses limites só no CI — em produção valem os padrões da aplicação. Nenhuma credencial real é usada.

Pré-requisitos: backend de pé em `http://localhost:8080` com um banco descartável, dependências instaladas e o navegador do Playwright instalado uma única vez. O Vite sobe sozinho durante os testes, pela configuração `webServer` do `playwright.config.js`.

```bash
npm install
npx playwright install chromium   # uma única vez

npm run test:e2e        # suíte completa (API + interface)
npm run test:e2e:api    # só os testes de API, sem navegador
npm run test:e2e:ui     # só os fluxos de interface
npm run test:e2e:report # relatório HTML da última execução
```

Variáveis opcionais: `E2E_API_URL` (padrão `http://localhost:8080/api`) e `E2E_BASE_URL` (padrão `http://localhost:5173`). Mais detalhes em [`e2e/README.md`](e2e/README.md).

No CI (GitHub Actions), um workflow faz o build a cada push e outro sobe PostgreSQL e a API de verdade para rodar a suíte E2E completa. O deploy na Vercel é automático a cada push na `main`.

A qualidade do código é analisada no [SonarQube Cloud](https://sonarcloud.io/dashboard?id=LucasViana130_fintrack-web) a cada push, com quality gate travando o CI. A análise vai sem cobertura de linha, de propósito: o front não tem suíte unitária — a prova é o E2E — e inventar um número seria pior que não ter.

## Estrutura

```
src
├── components   gráficos, layout, modais e peças de interface
├── context      estado de autenticação
├── pages        uma página por rota
├── services     chamadas à API (um módulo por recurso) e o cliente Axios
└── utils        formatação e helpers

e2e
├── api          testes diretos contra a API
├── fluxos       testes de interface
└── support      fixtures e helpers (usuário único por teste)
```
