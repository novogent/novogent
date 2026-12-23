import type { Translated } from "../../translation";

export const botPage: Translated = {
  chat: "Čet",
  mainBot: "Váš hlavný Bot",
  yourBot: "Váš Bot",
  face: "{{name}}, {{state}}",
  model: "Model: {{model}}. Zmeniť",
  chooseModel: "Vybrať model",
  tiles: "Čo dokáže {{name}}",
  week: {
    title: "Tento týždeň",
    messages_one: "správa",
    messages_few: "správy",
    messages_many: "správy",
    messages_other: "správ",
    thisMonth: "tento mesiac",
    estimate: "Odhad Hermesu podľa cien jednotlivých modelov",
    chart_one:
      "Vaše správy Botovi {{name}} za jednotlivé dni tohto týždňa. Najviac: {{day}}, {{count}} správa.",
    chart_few:
      "Vaše správy Botovi {{name}} za jednotlivé dni tohto týždňa. Najviac: {{day}}, {{count}} správy.",
    chart_many:
      "Vaše správy Botovi {{name}} za jednotlivé dni tohto týždňa. Najviac: {{day}}, {{count}} správy.",
    chart_other:
      "Vaše správy Botovi {{name}} za jednotlivé dni tohto týždňa. Najviac: {{day}}, {{count}} správ.",
    mostUsed: "Najpoužívanejšie",
  },
  kinds: {
    web: "Web",
    browser: "Prehliadač",
    commands: "Príkazy",
    files: "Súbory",
    code: "Kód",
    helpers: "Pomocníci",
    memory: "Pamäť",
    skills: "Zručnosti",
    plans: "Plány",
    images: "Obrázky",
    voice: "Hlas",
    messages: "Správy",
    routines: "Rutiny",
    pastChats: "Staršie čety",
    board: "Nástenka",
  },
  look: {
    title: "Vzhľad a správanie",
    save: "Uložiť zmeny",
    discard: "Zahodiť",
  },
  manage: {
    title: "Spravovať",
  },
  details: {
    title: "Podrobnosti",
    profile: "Profil v Hermese",
    model: "ID modelu",
    service: "Poskytovateľ modelu",
    skills: "Zručnosti",
    none: "Nenastavené",
  },
  notGiven: {
    title: "Toto pri Botovi {{name}} nemôžete otvoriť",
    body: "Vlastník vám to môže sprístupniť na stránke „Štruktúra tímu“.",
    owner: "Otvoriť to môže iba vlastník.",
    change: "Zmeniť to môže iba vlastník.",
    lost: "{{name}} už nepatrí medzi Boty, ktoré môžete meniť, preto sa nič neuložilo. Vlastník vám môže oprávnenie vrátiť na stránke „Štruktúra tímu“.",
  },
  notFound: "Tento Bot tu už nie je.",
  notFoundBody: "Možno ho niekto odstránil. Ak chcete pokračovať, vyberte iného Bota.",
  allBots: "Všetky Boty",
  loadError: "Nedá sa spojiť s Hermesom. Skontrolujte, či beží, a skúste to znova.",
};
