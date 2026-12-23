import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Prijava i sigurnost",
  loadFailed: "Učitavanje nije uspjelo. Pokušajte ponovno.",
  confirm: {
    title: "Potvrdite da ste to vi",
    body: "Radi sigurnosti se prije nastavka ponovno prijavite.",
    passkey: "Potvrdi pristupnim ključem",
    password: "Lozinka",
    submit: "Potvrdi lozinkom",
    working: "Provjera…",
  },
  passkeys: {
    title: "Pristupni ključevi",
    footer:
      "S pristupnim ključem prijavljujete se otiskom prsta, licem ili PIN-om uređaja. Radi na glavnoj adresi ovog radnog prostora.",
    unnamed: "Pristupni ključ",
    added: "Dodano: {{date}}",
    empty: "Još nema pristupnih ključeva",
    add: "Dodaj pristupni ključ",
    adding: "Čeka se pristupni ključ…",
    remove: "Ukloni",
    lastWayIn:
      "Prije nego što uklonite jedini pristupni ključ, dodajte lozinku ili drugi pristupni ključ.",
    notHere: "Pristupni ključevi ne rade u ovom prozoru ili na ovoj adresi.",
  },
  password: {
    title: "Lozinka",
    footer:
      "Koristite lozinku ondje gdje pristupni ključevi ne rade, npr. u aplikaciji za računalo.",
    isSet: "Postavljena",
    none: "Nema",
    setUp: "Postavi pričuvnu lozinku",
    change: "Promijeni lozinku",
    current: "Sadašnja lozinka",
    new: "Nova lozinka",
    save: "Spremi lozinku",
    saving: "Spremanje…",
    saved: "Lozinka je spremljena.",
    changed: "Lozinka je promijenjena. Na ostalim ste uređajima odjavljeni.",
    cancel: "Odustani",
  },
  devices: {
    title: "Uređaji",
    footer:
      "Kad odjavite uređaj, prijava na njemu prestaje vrijediti. Na njemu se možete ponovno prijaviti.",
    thisDevice: "Ovaj uređaj",
    lastActive: "Posljednja aktivnost: {{time}}",
    desktop: "Aplikacija Novogent za računalo",
    unknown: "Nepoznat uređaj",
    signOut: "Odjavi",
    signOutOthers: "Odjavi sve ostale uređaje",
  },
};
