import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed: "Konto loomiseks on vaja kutset. Küsi linki Novogenti seadistajalt.",
  invitationInvalid:
    "See kutselink ei tööta. Kontrolli, kas kopeerisid selle tervenisti, või küsi uus.",
  invitationExpired: "See kutse on aegunud. Küsi uus link.",
  invitationUsed: "Seda kutset on juba kasutatud. Küsi uus link.",
  invitationRevoked: "See kutse on tühistatud. Küsi uus link.",
  ownerCodeInvalid: "See seadistuskood ei sobi. Kasuta koodi, mida näidati installimise lõpus.",
  invitationNotPending: "Seda kutset ei saa enam tühistada.",
  wrongCredentials: "E-posti aadress ja parool ei sobi kokku.",
  emailTaken: "Selle e-posti aadressiga konto on juba olemas. Logi hoopis sisse.",
  passwordTooShort: "See parool on liiga lühike.",
  passwordTooLong: "See parool on liiga pikk.",
  wrongPassword: "See parool pole õige.",
  passwordAlreadySet: "Sellel kontol on juba parool. Selle muutmiseks laadi leht uuesti.",
  passkeyCancelled: "Pääsuvõtme aken suleti. Proovi uuesti, kui oled valmis.",
  passkeyWrongAddress:
    "Pääsuvõtmed töötavad selle tööruumi põhiaadressil. Ava Novogent seal või kasuta parooli.",
  passkeyExists: "Selles seadmes on selle konto pääsuvõti juba olemas.",
  passkeyNotRecognized:
    "See pääsuvõti pole siin enam registreeritud. Logi sisse parooliga ja lisa siis uus.",
  passkeyUnsupported: "Selles seadmes ei saa pääsuvõtit salvestada. Kasuta selle asemel parooli.",
  signUpExpired: "Konto loomine võttis liiga kaua aega ja aegus. Alusta uuesti.",
  sessionNotFresh: "Turvalisuse huvides logi enne pääsuvõtme lisamist uuesti sisse.",
  forbidden: "Seda saab teha ainult Novogenti seadistaja.",
  unknown: "Midagi läks valesti. Proovi uuesti.",
  page: "Seda lehte ei õnnestunud avada.",
  pageUpdated: "Novogent on uuendatud. Uue versiooni laadimine…",
  pageRetry: "Laadi uuesti",
};
