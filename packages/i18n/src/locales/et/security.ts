import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Sisselogimine ja turvalisus",
  loadFailed: "Seda ei õnnestunud laadida. Proovi uuesti.",
  confirm: {
    title: "Tõesta, et see oled sina",
    body: "Turvalisuse huvides logi enne jätkamist uuesti sisse.",
    passkey: "Jätka pääsuvõtmega",
    password: "Parool",
    submit: "Jätka parooliga",
    working: "Kontrollimine…",
  },
  passkeys: {
    title: "Pääsuvõtmed",
    footer:
      "Pääsuvõtmega logid sisse sõrmejälje, näo või seadme PIN-koodiga. See töötab tööruumi põhiaadressil.",
    unnamed: "Pääsuvõti",
    added: "Lisatud: {{date}}",
    empty: "Pääsuvõtmeid veel pole",
    add: "Lisa pääsuvõti",
    adding: "Pääsuvõtme ootamine…",
    remove: "Eemalda",
    lastWayIn: "Enne ainsa pääsuvõtme eemaldamist lisa parool või teine pääsuvõti.",
    notHere: "Pääsuvõtmed ei tööta selles aknas või sellel aadressil.",
  },
  password: {
    title: "Parool",
    footer: "Kasuta parooli seal, kus pääsuvõtmed ei tööta, näiteks töölauarakenduses.",
    isSet: "Määratud",
    none: "Puudub",
    setUp: "Määra varuparool",
    change: "Muuda parooli",
    current: "Praegune parool",
    new: "Uus parool",
    save: "Salvesta parool",
    saving: "Salvestamine…",
    saved: "Parool salvestatud.",
    changed: "Parool muudetud. Sinu teised seadmed logiti välja.",
    cancel: "Loobu",
  },
  devices: {
    title: "Seadmed",
    footer:
      "Kui logid seadme välja, ei pääse sealt enam tööruumi enne, kui seal uuesti sisse logitakse.",
    thisDevice: "See seade",
    lastActive: "Viimati kasutusel: {{time}}",
    desktop: "Novogenti töölauarakendus",
    unknown: "Tundmatu seade",
    signOut: "Logi välja",
    signOutOthers: "Logi kõik teised seadmed välja",
  },
};
