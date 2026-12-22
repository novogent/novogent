import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Voor een nieuw account heb je een uitnodiging nodig. Vraag een link aan degene die Novogent heeft geïnstalleerd.",
  invitationInvalid:
    "Deze uitnodigingslink werkt niet. Controleer of je de hele link hebt gekopieerd of vraag om een nieuwe.",
  invitationExpired: "Deze uitnodiging is verlopen. Vraag om een nieuwe link.",
  invitationUsed: "Deze uitnodiging is al gebruikt. Vraag om een nieuwe link.",
  invitationRevoked: "Deze uitnodiging is ingetrokken. Vraag om een nieuwe link.",
  ownerCodeInvalid:
    "Deze installatiecode klopt niet. Gebruik de code die je aan het eind van de installatie zag.",
  invitationNotPending: "Deze uitnodiging kun je niet meer intrekken.",
  wrongCredentials: "Dit e-mailadres en wachtwoord horen niet bij elkaar.",
  emailTaken: "Er is al een account met dit e-mailadres. Log daarmee in.",
  passwordTooShort: "Dit wachtwoord is te kort.",
  passwordTooLong: "Dit wachtwoord is te lang.",
  wrongPassword: "Dat wachtwoord klopt niet.",
  passwordAlreadySet:
    "Dit account heeft al een wachtwoord. Laad de pagina opnieuw om het te wijzigen.",
  passkeyCancelled:
    "Het venster voor de toegangssleutel is gesloten. Probeer het opnieuw als je zover bent.",
  passkeyWrongAddress:
    "Toegangssleutels werken op het hoofdadres van deze werkruimte. Open Novogent daar of gebruik je wachtwoord.",
  passkeyExists: "Dit apparaat heeft al een toegangssleutel voor dit account.",
  passkeyNotRecognized:
    "Deze toegangssleutel is hier niet meer bekend. Log in met je wachtwoord en voeg een nieuwe toe.",
  passkeyUnsupported: "Dit apparaat kan geen toegangssleutel bewaren. Gebruik een wachtwoord.",
  signUpExpired: "Het aanmaken van je account heeft te lang geduurd. Begin opnieuw.",
  sessionNotFresh: "Log voor de veiligheid opnieuw in voordat je een toegangssleutel toevoegt.",
  forbidden: "Alleen degene die Novogent heeft geïnstalleerd, kan dit doen.",
  unknown: "Er is iets misgegaan. Probeer het opnieuw.",
  page: "Deze pagina openen is niet gelukt.",
  pageUpdated: "Novogent is bijgewerkt. De nieuwe versie wordt geladen…",
  pageRetry: "Opnieuw laden",
};
