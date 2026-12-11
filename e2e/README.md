# Testes E2E e de API (Playwright)

Suíte da Fase 3 do plano de evolução do FinTrack. São dois projetos:

- **`api`** (`e2e/api/`): testes que falam direto com a API usando o
  `request` do Playwright. Não precisam de navegador.
- **`chromium`** (`e2e/fluxos/`): testes de fluxo na interface, em
  viewport desktop.

Cada teste cria o próprio usuário com e-mail único pela API, então a
suíte pode rodar em paralelo e ser repetida sem limpar o banco.
Nenhuma credencial real é usada: as senhas são descartáveis e o
banco deve ser de teste.

## Pré-requisitos

1. Backend rodando em `http://localhost:8080` com um banco
   descartável (na máquina de desenvolvimento, o caminho mais
   simples é o `docker-compose` da Fase 5; até lá, um PostgreSQL
   local com as variáveis `DB_*` e `JWT_SECRET` definidas).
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
