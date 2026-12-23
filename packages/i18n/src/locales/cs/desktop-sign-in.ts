import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Přihlásit se přes prohlížeč",
  withBrowserHint: "V prohlížeči můžete použít přístupový klíč.",
  starting: "Otevírání prohlížeče…",
  waitingTitle: "Pokračujte v prohlížeči",
  waitingBody: "Přihlaste se tam a schvalte tento kód. Toto okno se pak přihlásí samo.",
  code: "Kód",
  openAgain: "Otevřít prohlížeč znovu",
  cancel: "Zrušit",
  denied: "Přihlášení bylo v prohlížeči odmítnuto.",
  expired: "Kód vypršel dřív, než ho někdo schválil.",
  failed: "Přihlášení se nepodařilo spustit. Zkontrolujte připojení a zkuste to znovu.",
  tryAgain: "Zkusit znovu",
  approval: {
    title: "Přihlášení do aplikace pro počítač",
    signInFirst:
      "Nejdřív se přihlaste tady. Potom schvalte kód, který ukazuje aplikace pro počítač.",
    body: "Aplikace Novogent pro počítač se chce přihlásit k účtu {{name}}. Schvalte to jen tehdy, když vaše aplikace právě teď ukazuje stejný kód.",
    approve: "Schválit",
    deny: "Odmítnout",
    working: "Ukládání…",
    approved: "Aplikace pro počítač je přihlášená. Tuto stránku můžete zavřít.",
    denied: "Odmítnuto. Aplikace pro počítač zůstává odhlášená.",
    invalid: "Tento kód nefunguje. Začněte v aplikaci pro počítač znovu.",
    expired: "Tento kód vypršel. Začněte v aplikaci pro počítač znovu.",
    used: "Tento kód už byl použitý. Pokud je potřeba, začněte v aplikaci pro počítač znovu.",
    enterCode: "Kód z aplikace pro počítač",
    continue: "Pokračovat",
    loadFailed: "Kód se nepodařilo ověřit. Zkuste to znovu.",
  },
};
