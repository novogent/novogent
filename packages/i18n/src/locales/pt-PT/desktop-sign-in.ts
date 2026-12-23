import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Iniciar sessão com o browser",
  withBrowserHint: "No browser podes usar a tua chave de acesso.",
  starting: "A abrir o browser…",
  waitingTitle: "Continua no browser",
  waitingBody:
    "Inicia sessão no browser e aprova este código. Nesta janela, a sessão inicia-se automaticamente.",
  code: "Código",
  openAgain: "Abrir novamente o browser",
  cancel: "Cancelar",
  denied: "O início de sessão foi recusado no browser.",
  expired: "O código expirou antes de ser aprovado.",
  failed: "Não foi possível iniciar sessão. Verifica a ligação e tenta novamente.",
  tryAgain: "Tentar novamente",
  approval: {
    title: "Iniciar sessão na app para computador",
    signInFirst:
      "Inicia sessão aqui primeiro. Depois, aprova o código que aparece na app para computador.",
    body: "A app do Novogent para computador quer iniciar sessão como {{name}}. Aprova só se a tua app estiver a mostrar este mesmo código neste momento.",
    approve: "Aprovar",
    deny: "Recusar",
    working: "A guardar…",
    approved: "Sessão iniciada na app para computador. Podes fechar esta página.",
    denied: "Pedido recusado. A app para computador continua sem sessão iniciada.",
    invalid: "Este código não funciona. Recomeça na app para computador.",
    expired: "Este código expirou. Recomeça na app para computador.",
    used: "Este código já foi usado. Se precisares, recomeça na app para computador.",
    enterCode: "Código da app para computador",
    continue: "Continuar",
    loadFailed: "Não foi possível verificar o código. Tenta novamente.",
  },
};
