import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Du skal have en invitation for at oprette en konto. Bed den, der har installeret Novogent, om et link.",
  invitationInvalid:
    "Invitationslinket virker ikke. Tjek, at du har kopieret det hele, eller bed om et nyt.",
  invitationExpired: "Invitationen er udløbet. Bed om et nyt link.",
  invitationUsed: "Invitationen er allerede brugt. Bed om et nyt link.",
  invitationRevoked: "Invitationen er trukket tilbage. Bed om et nyt link.",
  ownerCodeInvalid: "Opsætningskoden passer ikke. Brug den, du fik til sidst i installationen.",
  invitationNotPending: "Invitationen kan ikke længere trækkes tilbage.",
  wrongCredentials: "Mailadressen og adgangskoden passer ikke sammen.",
  emailTaken: "Der findes allerede en konto med den mailadresse. Log ind i stedet.",
  passwordTooShort: "Adgangskoden er for kort.",
  passwordTooLong: "Adgangskoden er for lang.",
  wrongPassword: "Adgangskoden er forkert.",
  passwordAlreadySet: "Kontoen har allerede en adgangskode. Genindlæs siden for at ændre den.",
  passkeyCancelled: "Vinduet til adgangsnøglen blev lukket. Prøv igen, når du er klar.",
  passkeyWrongAddress:
    "Adgangsnøgler virker kun på arbejdsområdets hovedadresse. Åbn Novogent der, eller brug din adgangskode.",
  passkeyExists: "Enheden har allerede en adgangsnøgle til denne konto.",
  passkeyNotRecognized:
    "Adgangsnøglen er ikke længere registreret her. Log ind med din adgangskode, og tilføj en ny.",
  passkeyUnsupported: "Enheden kan ikke gemme en adgangsnøgle. Brug en adgangskode i stedet.",
  signUpExpired: "Det tog for lang tid at oprette kontoen, så tiden er udløbet. Start forfra.",
  sessionNotFresh: "Log ind igen, før du tilføjer en adgangsnøgle. Det er for din egen sikkerhed.",
  forbidden: "Kun den, der har installeret Novogent, kan gøre det.",
  unknown: "Noget gik galt. Prøv igen.",
  page: "Siden kunne ikke åbnes.",
  pageUpdated: "Novogent er opdateret. Indlæser den nye version…",
  pageRetry: "Genindlæs",
};
