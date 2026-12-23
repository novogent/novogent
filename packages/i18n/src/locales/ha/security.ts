import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Shiga da tsaro",
  loadFailed: "An kasa loda wannan. Ku sake gwadawa.",
  confirm: {
    title: "Ku tabbatar ku ne",
    body: "Don tsaronku, ku sake shiga kafin ku ci gaba.",
    passkey: "Tabbatar da mabuɗin shiga",
    password: "Kalmar sirri",
    submit: "Tabbatar da kalmar sirri",
    working: "Ana dubawa…",
  },
  passkeys: {
    title: "Mabuɗan shiga",
    footer:
      "Da mabuɗin shiga kuna shiga ta zanen yatsa, fuska ko PIN na na’ura. Yana aiki a babban adireshin wannan wurin aiki.",
    unnamed: "Mabuɗin shiga",
    added: "An ƙara {{date}}",
    empty: "Babu mabuɗan shiga tukuna",
    add: "Ƙara mabuɗin shiga",
    adding: "Ana jiran mabuɗin shigarku…",
    remove: "Cire",
    lastWayIn: "Ku ƙara kalmar sirri ko wani mabuɗin shiga kafin ku cire wanda ya rage muku.",
    notHere: "Mabuɗan shiga ba sa aiki a wannan tagar ko a wannan adireshin.",
  },
  password: {
    title: "Kalmar sirri",
    footer: "Ku yi amfani da kalmar sirri inda mabuɗan shiga ba sa aiki, kamar manhajar kwamfuta.",
    isSet: "An saita",
    none: "Babu",
    setUp: "Saita kalmar sirri ta ajiya",
    change: "Canza kalmar sirri",
    current: "Kalmar sirri ta yanzu",
    new: "Sabuwar kalmar sirri",
    save: "Ajiye kalmar sirri",
    saving: "Ana ajiyewa…",
    saved: "An ajiye kalmar sirri.",
    changed: "An canza kalmar sirri. An fita daga sauran na’urorinku.",
    cancel: "Soke",
  },
  devices: {
    title: "Na’urori",
    footer:
      "Idan kuka fita daga wata na’ura, sai an sake shiga kafin a yi amfani da Novogent a kanta.",
    thisDevice: "Wannan na’urar",
    lastActive: "Amfanin ƙarshe: {{time}}",
    desktop: "Manhajar Novogent ta kwamfuta",
    unknown: "Na’urar da ba a sani ba",
    signOut: "Fita",
    signOutOthers: "Fita daga duk sauran na’urori",
  },
};
