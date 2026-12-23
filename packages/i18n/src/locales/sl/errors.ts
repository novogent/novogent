import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Za nov račun potrebujete vabilo. Za povezavo prosite osebo, ki je namestila Novogent.",
  invitationInvalid:
    "Ta povezava z vabilom ne deluje. Preverite, ali ste jo kopirali v celoti, ali prosite za novo.",
  invitationExpired: "To vabilo je poteklo. Prosite za novo povezavo.",
  invitationUsed: "To vabilo je že bilo uporabljeno. Prosite za novo povezavo.",
  invitationRevoked: "To vabilo je bilo preklicano. Prosite za novo povezavo.",
  ownerCodeInvalid:
    "Ta koda za nastavitev se ne ujema. Uporabite tisto, ki se izpiše na koncu namestitve.",
  invitationNotPending: "Tega vabila ni več mogoče preklicati.",
  wrongCredentials: "E-poštni naslov in geslo se ne ujemata.",
  emailTaken: "Račun s tem e-poštnim naslovom že obstaja. Prijavite se vanj.",
  passwordTooShort: "To geslo je prekratko.",
  passwordTooLong: "To geslo je predolgo.",
  wrongPassword: "Geslo ni pravilno.",
  passwordAlreadySet: "Ta račun že ima geslo. Če ga želite spremeniti, znova naložite stran.",
  passkeyCancelled: "Okno za ključ za dostop se je zaprlo. Ko boste pripravljeni, poskusite znova.",
  passkeyWrongAddress:
    "Ključi za dostop delujejo na glavnem naslovu tega delovnega prostora. Odprite Novogent tam ali uporabite geslo.",
  passkeyExists: "Ta naprava že ima ključ za dostop do tega računa.",
  passkeyNotRecognized:
    "Ta ključ za dostop tukaj ni več registriran. Prijavite se z geslom in nato dodajte novega.",
  passkeyUnsupported: "Ta naprava ne more shraniti ključa za dostop. Uporabite geslo.",
  signUpExpired: "Registracija je trajala predolgo in je potekla. Začnite znova.",
  sessionNotFresh: "Zaradi varnosti se pred dodajanjem ključa za dostop znova prijavite.",
  forbidden: "To lahko naredi samo oseba, ki je namestila Novogent.",
  unknown: "Prišlo je do napake. Poskusite znova.",
  page: "Te strani ni bilo mogoče odpreti.",
  pageUpdated: "Novogent je posodobljen. Nalaganje nove različice…",
  pageRetry: "Znova naloži",
};
