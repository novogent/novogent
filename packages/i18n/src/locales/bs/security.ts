import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Prijava i sigurnost",
  loadFailed: "Podaci nisu učitani. Pokušajte ponovo.",
  confirm: {
    title: "Potvrdite da ste to vi",
    body: "Zbog sigurnosti se ponovo prijavite prije nego što nastavite.",
    passkey: "Potvrdi pristupnim ključem",
    password: "Lozinka",
    submit: "Potvrdi lozinkom",
    working: "Provjera…",
  },
  passkeys: {
    title: "Pristupni ključevi",
    footer:
      "Pristupnim ključem prijavljujete se otiskom prsta, licem ili PIN-om uređaja. Radi na glavnoj adresi ovog radnog prostora.",
    unnamed: "Pristupni ključ",
    added: "Dodan: {{date}}",
    empty: "Još nema pristupnih ključeva",
    add: "Dodaj pristupni ključ",
    adding: "Čeka se vaš pristupni ključ…",
    remove: "Ukloni",
    lastWayIn:
      "Dodajte lozinku ili drugi pristupni ključ prije nego što uklonite jedini koji imate.",
    notHere: "Pristupni ključevi ne rade u ovom prozoru ili na ovoj adresi.",
  },
  password: {
    title: "Lozinka",
    footer: "Lozinku koristite tamo gdje pristupni ključevi ne rade, npr. u aplikaciji za računar.",
    isSet: "Postavljena",
    none: "Nema",
    setUp: "Postavi rezervnu lozinku",
    change: "Promijeni lozinku",
    current: "Trenutna lozinka",
    new: "Nova lozinka",
    save: "Sačuvaj lozinku",
    saving: "Čuvanje…",
    saved: "Lozinka je sačuvana.",
    changed: "Lozinka je promijenjena. Odjavljeni ste na ostalim uređajima.",
    cancel: "Otkaži",
  },
  devices: {
    title: "Uređaji",
    footer:
      "Kad odjavite uređaj, prijava na njemu prestaje važiti. Na njemu se možete ponovo prijaviti.",
    thisDevice: "Ovaj uređaj",
    lastActive: "Posljednja aktivnost: {{time}}",
    desktop: "Novogent aplikacija za računar",
    unknown: "Nepoznat uređaj",
    signOut: "Odjavi",
    signOutOthers: "Odjavi sve ostale uređaje",
  },
};
