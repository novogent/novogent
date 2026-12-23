import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed: "Na nový účet treba pozvánku. O odkaz požiadajte toho, kto nainštaloval Novogent.",
  invitationInvalid:
    "Tento odkaz s pozvánkou nefunguje. Skontrolujte, či ste ho skopírovali celý, alebo požiadajte o nový.",
  invitationExpired: "Platnosť pozvánky vypršala. Požiadajte o nový odkaz.",
  invitationUsed: "Táto pozvánka sa už použila. Požiadajte o nový odkaz.",
  invitationRevoked: "Táto pozvánka je zrušená. Požiadajte o nový odkaz.",
  ownerCodeInvalid:
    "Tento inštalačný kód nesedí. Použite ten, ktorý sa zobrazil na konci inštalácie.",
  invitationNotPending: "Táto pozvánka sa už nedá zrušiť.",
  wrongCredentials: "E-mail alebo heslo nie je správne.",
  emailTaken: "Účet s týmto e-mailom už existuje. Prihláste sa doň.",
  passwordTooShort: "Toto heslo je príliš krátke.",
  passwordTooLong: "Toto heslo je príliš dlhé.",
  wrongPassword: "Heslo nie je správne.",
  passwordAlreadySet: "Tento účet už heslo má. Ak ho chcete zmeniť, načítajte stránku znova.",
  passkeyCancelled: "Okno prístupového kľúča sa zavrelo. Keď budete chcieť, skúste to znova.",
  passkeyWrongAddress:
    "Prístupové kľúče fungujú na hlavnej adrese tohto pracovného priestoru. Otvorte Novogent tam alebo použite heslo.",
  passkeyExists: "Toto zariadenie už má prístupový kľúč k tomuto účtu.",
  passkeyNotRecognized:
    "Tento prístupový kľúč tu už nie je zaregistrovaný. Prihláste sa heslom a potom pridajte nový.",
  passkeyUnsupported: "Toto zariadenie nevie uložiť prístupový kľúč. Použite radšej heslo.",
  signUpExpired: "Registrácia trvala príliš dlho a vypršala. Začnite odznova.",
  sessionNotFresh: "Z bezpečnostných dôvodov sa pred pridaním prístupového kľúča prihláste znova.",
  forbidden: "Toto môže urobiť iba ten, kto nainštaloval Novogent.",
  unknown: "Niečo sa pokazilo. Skúste to znova.",
  page: "Túto stránku sa nepodarilo otvoriť.",
  pageUpdated: "Novogent sa aktualizoval. Načítava sa nová verzia…",
  pageRetry: "Načítať znova",
};
