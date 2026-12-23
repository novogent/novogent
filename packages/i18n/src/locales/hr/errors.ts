import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Za novi račun potrebna je pozivnica. Zatražite poveznicu od osobe koja je postavila Novogent.",
  invitationInvalid:
    "Ova pozivnica ne radi. Provjerite jeste li kopirali cijelu poveznicu ili zatražite novu.",
  invitationExpired: "Ova je pozivnica istekla. Zatražite novu poveznicu.",
  invitationUsed: "Ova je pozivnica već iskorištena. Zatražite novu poveznicu.",
  invitationRevoked: "Ova je pozivnica povučena. Zatražite novu poveznicu.",
  ownerCodeInvalid:
    "Kod za postavljanje nije točan. Upišite kod koji ste dobili na kraju instalacije.",
  invitationNotPending: "Ova se pozivnica više ne može povući.",
  wrongCredentials: "Adresa e-pošte ili lozinka nije točna.",
  emailTaken: "Račun s ovom adresom e-pošte već postoji. Prijavite se njime.",
  passwordTooShort: "Lozinka je prekratka.",
  passwordTooLong: "Lozinka je preduga.",
  wrongPassword: "Lozinka nije točna.",
  passwordAlreadySet:
    "Ovaj račun već ima lozinku. Ako je želite promijeniti, ponovno učitajte stranicu.",
  passkeyCancelled: "Prozor za pristupni ključ je zatvoren. Pokušajte ponovno kad budete spremni.",
  passkeyWrongAddress:
    "Pristupni ključevi rade samo na glavnoj adresi ovog radnog prostora. Otvorite Novogent ondje ili upišite lozinku.",
  passkeyExists: "Na ovom uređaju već postoji pristupni ključ za ovaj račun.",
  passkeyNotRecognized:
    "Ovaj pristupni ključ ovdje više nije registriran. Prijavite se lozinkom pa dodajte novi.",
  passkeyUnsupported:
    "Ovaj uređaj ne može spremiti pristupni ključ. Umjesto njega upotrijebite lozinku.",
  signUpExpired: "Izrada računa trajala je predugo i istekla je. Počnite ispočetka.",
  sessionNotFresh: "Radi sigurnosti se ponovno prijavite prije dodavanja pristupnog ključa.",
  forbidden: "To može samo osoba koja je postavila Novogent.",
  unknown: "Došlo je do pogreške. Pokušajte ponovno.",
  page: "Stranica se nije otvorila.",
  pageUpdated: "Novogent je ažuriran. Učitavanje nove verzije…",
  pageRetry: "Učitaj ponovno",
};
