import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Iniciar sesión con el navegador",
  withBrowserHint: "Tu navegador puede usar tu llave de acceso.",
  starting: "Abriendo el navegador…",
  waitingTitle: "Continúa en el navegador",
  waitingBody:
    "Inicia sesión ahí y aprueba este código. En esta ventana la sesión se iniciará sola.",
  code: "Código",
  openAgain: "Volver a abrir el navegador",
  cancel: "Cancelar",
  denied: "El inicio de sesión se rechazó en el navegador.",
  expired: "El código venció antes de que se aprobara.",
  failed: "No se pudo empezar el inicio de sesión. Revisa la conexión e inténtalo de nuevo.",
  tryAgain: "Reintentar",
  approval: {
    title: "Iniciar sesión en la app de escritorio",
    signInFirst:
      "Primero inicia sesión aquí. Después aprueba el código que muestra la app de escritorio.",
    body: "La app de escritorio de Novogent pide iniciar sesión con la cuenta de {{name}}. Aprueba solo si tu app de escritorio muestra ahora este mismo código.",
    approve: "Aprobar",
    deny: "Rechazar",
    working: "Guardando…",
    approved: "La app de escritorio ya inició sesión. Puedes cerrar esta página.",
    denied: "Rechazado. La app de escritorio sigue sin iniciar sesión.",
    invalid: "Este código no funciona. Empieza de nuevo en la app de escritorio.",
    expired: "Este código venció. Empieza de nuevo en la app de escritorio.",
    used: "Este código ya se usó. Si hace falta, empieza de nuevo en la app de escritorio.",
    enterCode: "Código de la app de escritorio",
    continue: "Continuar",
    loadFailed: "No se pudo revisar el código. Inténtalo de nuevo.",
  },
};
