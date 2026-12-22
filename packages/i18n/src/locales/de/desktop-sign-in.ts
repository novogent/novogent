import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Im Browser anmelden",
  withBrowserHint: "Dein Browser kann deinen Passkey verwenden.",
  starting: "Dein Browser wird geöffnet…",
  waitingTitle: "Mach im Browser weiter",
  waitingBody:
    "Melde dich dort an und gib diesen Code frei. Dieses Fenster meldet dich dann von selbst an.",
  code: "Code",
  openAgain: "Browser noch einmal öffnen",
  cancel: "Abbrechen",
  denied: "Die Anmeldung wurde im Browser abgelehnt.",
  expired: "Der Code ist abgelaufen, bevor er freigegeben wurde.",
  failed:
    "Die Anmeldung konnte nicht gestartet werden. Prüfe die Verbindung und versuch es noch einmal.",
  tryAgain: "Erneut versuchen",
  approval: {
    title: "In der Desktop-App anmelden",
    signInFirst:
      "Melde dich zuerst hier an. Gib danach den Code frei, den die Desktop-App anzeigt.",
    body: "Die Desktop-App von Novogent möchte sich als {{name}} anmelden. Gib das nur frei, wenn deine Desktop-App gerade denselben Code anzeigt.",
    approve: "Freigeben",
    deny: "Ablehnen",
    working: "Wird gespeichert…",
    approved: "Die Desktop-App ist angemeldet. Du kannst diese Seite schließen.",
    denied: "Abgelehnt. Die Desktop-App bleibt abgemeldet.",
    invalid: "Dieser Code funktioniert nicht. Fang in der Desktop-App noch einmal an.",
    expired: "Dieser Code ist abgelaufen. Fang in der Desktop-App noch einmal an.",
    used: "Dieser Code wurde schon verwendet. Fang bei Bedarf in der Desktop-App noch einmal an.",
    enterCode: "Code aus der Desktop-App",
    continue: "Weiter",
    loadFailed: "Der Code konnte nicht geprüft werden. Versuch es noch einmal.",
  },
};
