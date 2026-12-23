import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Prijava i bezbednost",
  loadFailed: "Ovo nije učitano. Pokušajte ponovo.",
  confirm: {
    title: "Potvrdite da ste to vi",
    body: "Radi bezbednosti se ponovo prijavite pre nego što nastavite.",
    passkey: "Potvrdi pristupnim ključem",
    password: "Lozinka",
    submit: "Potvrdi lozinkom",
    working: "Proverava se…",
  },
  passkeys: {
    title: "Pristupni ključevi",
    footer:
      "Pristupnim ključem se prijavljujete pomoću otiska prsta, lica ili PIN-a uređaja. Radi na glavnoj adresi ovog radnog prostora.",
    unnamed: "Pristupni ključ",
    added: "Dodat: {{date}}",
    empty: "Još nema pristupnih ključeva",
    add: "Dodaj pristupni ključ",
    adding: "Čeka se vaš pristupni ključ…",
    remove: "Ukloni",
    lastWayIn:
      "Pre nego što uklonite jedini pristupni ključ, dodajte lozinku ili još jedan pristupni ključ.",
    notHere: "Pristupni ključevi ne rade u ovom prozoru ili na ovoj adresi.",
  },
  password: {
    title: "Lozinka",
    footer:
      "Koristite lozinku tamo gde pristupni ključevi ne rade, na primer u aplikaciji za računar.",
    isSet: "Postavljena",
    none: "Nema",
    setUp: "Postavi rezervnu lozinku",
    change: "Promeni lozinku",
    current: "Trenutna lozinka",
    new: "Nova lozinka",
    save: "Sačuvaj lozinku",
    saving: "Čuva se…",
    saved: "Lozinka je sačuvana.",
    changed: "Lozinka je promenjena. Odjavljeni ste sa ostalih uređaja.",
    cancel: "Otkaži",
  },
  devices: {
    title: "Uređaji",
    footer:
      "Kad odjavite uređaj, prijava na njemu prestaje da važi. Na njemu možete ponovo da se prijavite.",
    thisDevice: "Ovaj uređaj",
    lastActive: "Poslednja aktivnost: {{time}}",
    desktop: "Aplikacija Novogent za računar",
    unknown: "Nepoznat uređaj",
    signOut: "Odjavi",
    signOutOthers: "Odjavi sve ostale uređaje",
  },
};
