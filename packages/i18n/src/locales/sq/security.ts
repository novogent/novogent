import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Hyrja dhe siguria",
  loadFailed: "Kjo pjesë nuk u ngarkua. Provo përsëri.",
  confirm: {
    title: "Konfirmo që je ti",
    body: "Për sigurinë tënde, hyr përsëri para se të vazhdosh.",
    passkey: "Konfirmo me çelës kalimi",
    password: "Fjalëkalimi",
    submit: "Konfirmo me fjalëkalim",
    working: "Po kontrollohet…",
  },
  passkeys: {
    title: "Çelësat e kalimit",
    footer:
      "Me një çelës kalimi hyn me gjurmën e gishtit, me fytyrën ose me PIN-in e pajisjes. Funksionon në adresën kryesore të kësaj hapësire pune.",
    unnamed: "Çelës kalimi",
    added: "U shtua: {{date}}",
    empty: "Ende pa çelësa kalimi",
    add: "Shto një çelës kalimi",
    adding: "Në pritje të çelësit të kalimit…",
    remove: "Hiq",
    lastWayIn:
      "Para se të heqësh të vetmin çelës kalimi, shto një fjalëkalim ose një çelës tjetër kalimi.",
    notHere: "Çelësat e kalimit nuk funksionojnë në këtë dritare ose në këtë adresë.",
  },
  password: {
    title: "Fjalëkalimi",
    footer:
      "Përdore fjalëkalimin aty ku nuk funksionojnë çelësat e kalimit, si në aplikacionin për kompjuter.",
    isSet: "I vendosur",
    none: "Asnjë",
    setUp: "Vendos një fjalëkalim rezervë",
    change: "Ndrysho fjalëkalimin",
    current: "Fjalëkalimi i tanishëm",
    new: "Fjalëkalimi i ri",
    save: "Ruaj fjalëkalimin",
    saving: "Po ruhet…",
    saved: "Fjalëkalimi u ruajt.",
    changed: "Fjalëkalimi u ndryshua. Pajisjet e tua të tjera dolën nga llogaria.",
    cancel: "Anulo",
  },
  devices: {
    title: "Pajisjet",
    footer:
      "Kur del nga llogaria në një pajisje, sesioni atje mbyllet. Mund të hysh përsëri prej saj.",
    thisDevice: "Kjo pajisje",
    lastActive: "Përdorur së fundi: {{time}}",
    desktop: "Aplikacioni Novogent për kompjuter",
    unknown: "Pajisje e panjohur",
    signOut: "Dil",
    signOutOthers: "Dil nga të gjitha pajisjet e tjera",
  },
};
