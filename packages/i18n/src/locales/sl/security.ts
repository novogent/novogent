import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Prijava in varnost",
  loadFailed: "Tega ni bilo mogoče naložiti. Poskusite znova.",
  confirm: {
    title: "Potrdite, da ste to vi",
    body: "Zaradi varnosti se pred nadaljevanjem znova prijavite.",
    passkey: "Potrdi s ključem za dostop",
    password: "Geslo",
    submit: "Potrdi z geslom",
    working: "Preverjanje…",
  },
  passkeys: {
    title: "Ključi za dostop",
    footer:
      "S ključem za dostop se prijavite s prstnim odtisom, obrazom ali kodo PIN naprave. Deluje na glavnem naslovu tega delovnega prostora.",
    unnamed: "Ključ za dostop",
    added: "Dodano: {{date}}",
    empty: "Ni še ključev za dostop",
    add: "Dodaj ključ za dostop",
    adding: "Čakanje na ključ za dostop…",
    remove: "Odstrani",
    lastWayIn: "Preden odstranite edini ključ za dostop, dodajte geslo ali še en ključ.",
    notHere: "Ključi za dostop ne delujejo v tem oknu ali na tem naslovu.",
  },
  password: {
    title: "Geslo",
    footer:
      "Geslo uporabite tam, kjer ključi za dostop ne delujejo, na primer v namizni aplikaciji.",
    isSet: "Nastavljeno",
    none: "Ni nastavljeno",
    setUp: "Nastavi rezervno geslo",
    change: "Spremeni geslo",
    current: "Trenutno geslo",
    new: "Novo geslo",
    save: "Shrani geslo",
    saving: "Shranjevanje…",
    saved: "Geslo je shranjeno.",
    changed: "Geslo je spremenjeno. Vaše druge naprave so odjavljene.",
    cancel: "Prekliči",
  },
  devices: {
    title: "Naprave",
    footer: "Odjava konča prijavo v tisti napravi. Pozneje se lahko v njej znova prijavite.",
    thisDevice: "Ta naprava",
    lastActive: "Nazadnje v uporabi: {{time}}",
    desktop: "Namizna aplikacija Novogent",
    unknown: "Neznana naprava",
    signOut: "Odjavi",
    signOutOthers: "Odjavi vse druge naprave",
  },
};
