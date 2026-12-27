// Caminho da API para o token do convite de compartilhamento.
//
// O token vem da URL ou do sessionStorage, ou seja, de fora da
// aplicação: sem validar, um valor malicioso poderia virar outro
// caminho na API (ex.: "../../auth/..."). O backend gera 32 bytes
// aleatórios em Base64URL sem padding — sempre 43 caracteres de
// [A-Za-z0-9_-]. Qualquer coisa fora desse formato nem sai daqui;
// encodeURIComponent é a segunda trava, caso o formato um dia mude.
const FORMATO_TOKEN_CONVITE = /^[A-Za-z0-9_-]{43}$/

export function caminhoDoConvite(token) {
  if (!FORMATO_TOKEN_CONVITE.test(token ?? '')) {
    throw new Error('Convite inválido ou expirado. Peça um novo convite para quem compartilhou a conta.')
  }
  return `/share-invites/${encodeURIComponent(token)}`
}
