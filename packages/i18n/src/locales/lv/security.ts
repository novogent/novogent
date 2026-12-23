import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Pierakstīšanās un drošība",
  loadFailed: "Neizdevās ielādēt. Mēģiniet vēlreiz.",
  confirm: {
    title: "Apstipriniet, ka tas esat jūs",
    body: "Drošības dēļ pirms turpināšanas pierakstieties vēlreiz.",
    passkey: "Apstiprināt ar piekļuves atslēgu",
    password: "Parole",
    submit: "Apstiprināt ar paroli",
    working: "Pārbauda…",
  },
  passkeys: {
    title: "Piekļuves atslēgas",
    footer:
      "Ar piekļuves atslēgu pierakstāties, izmantojot pirksta nospiedumu, seju vai ierīces PIN kodu. Tā darbojas šīs darbvietas galvenajā adresē.",
    unnamed: "Piekļuves atslēga",
    added: "Pievienota: {{date}}",
    empty: "Piekļuves atslēgu vēl nav",
    add: "Pievienot piekļuves atslēgu",
    adding: "Gaida piekļuves atslēgu…",
    remove: "Noņemt",
    lastWayIn:
      "Šī ir vienīgā piekļuves atslēga. Pirms noņemat to, pievienojiet paroli vai citu piekļuves atslēgu.",
    notHere: "Šajā logā vai adresē piekļuves atslēgas nedarbojas.",
  },
  password: {
    title: "Parole",
    footer: "Parole noder tur, kur piekļuves atslēgas nedarbojas, piemēram, datora lietotnē.",
    isSet: "Iestatīta",
    none: "Nav",
    setUp: "Iestatīt rezerves paroli",
    change: "Mainīt paroli",
    current: "Pašreizējā parole",
    new: "Jaunā parole",
    save: "Saglabāt paroli",
    saving: "Saglabā…",
    saved: "Parole saglabāta.",
    changed: "Parole nomainīta. Citās ierīcēs jūsu konts ir izrakstīts.",
    cancel: "Atcelt",
  },
  devices: {
    title: "Ierīces",
    footer: "Izrakstītā ierīcē jūsu kontu nevar izmantot, līdz tajā pierakstāties no jauna.",
    thisDevice: "Šī ierīce",
    lastActive: "Pēdējoreiz aktīva: {{time}}",
    desktop: "Novogent datora lietotne",
    unknown: "Nezināma ierīce",
    signOut: "Izrakstīt",
    signOutOthers: "Izrakstīt visas pārējās ierīces",
  },
};
