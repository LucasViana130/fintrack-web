// Configuração do Playwright (Fase 3 do plano de evolução).
//
// Dois projetos:
// - "api": testes que falam direto com a API usando o `request` do
//   Playwright. Não precisam de navegador, então rodam em qualquer
//   máquina, inclusive onde o download do Chromium não é possível.
// - "chromium": testes de fluxo na interface, em viewport desktop.
//
// Pré-requisitos para rodar a suíte completa:
// - backend de pé em http://localhost:8080 (ou E2E_API_URL apontando
//   para outra API) com um banco descartável;
// - navegador instalado uma única vez: npx playwright install chromium
import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.E2E_BASE_URL || 'http://localhost:5173'

export default defineConfig({
  // Cada teste cria o próprio usuário, então podem rodar em paralelo.
  fullyParallel: true,
  // Em CI, um teste esquecido com test.only deve quebrar a pipeline.
  forbidOnly: !!process.env.CI,
  // Retry só em CI: localmente, falha deve aparecer na hora para ser
  // investigada, não escondida atrás de uma segunda tentativa.
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL,
    // Artefatos só quando algo falha: ajudam a depurar sem encher o
    // disco (e nunca são commitados, estão no .gitignore).
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'api',
      testDir: './e2e/api',
    },
    {
      name: 'chromium',
      testDir: './e2e/fluxos',
      use: { ...devices['Desktop Chrome'] },
    },
    // Projeto mobile fica de fora por enquanto: a tela de transações
    // tem layout próprio em telas pequenas (cards), mas dobrar a suíte
    // agora aumentaria o tempo sem cobrir regra nova. Os data-testid
    // já existem nos dois layouts para quando ele entrar.
  ],

  // Sobe o Vite automaticamente para os testes de interface. Fora de
  // CI reaproveita um servidor que já esteja rodando na 5173, para o
  // ciclo de desenvolvimento não precisar reiniciar a cada execução.
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5173',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
