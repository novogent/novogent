import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Pentru un cont nou este nevoie de o invitație. Cere un link de la persoana care a instalat Novogent.",
  invitationInvalid:
    "Linkul de invitație nu funcționează. Verifică dacă l-ai copiat în întregime sau cere unul nou.",
  invitationExpired: "Invitația a expirat. Cere un link nou.",
  invitationUsed: "Invitația a fost deja folosită. Cere un link nou.",
  invitationRevoked: "Invitația a fost revocată. Cere un link nou.",
  ownerCodeInvalid:
    "Codul de configurare nu se potrivește. Folosește-l pe cel afișat la sfârșitul instalării.",
  invitationNotPending: "Invitația nu mai poate fi revocată.",
  wrongCredentials: "E-mailul și parola nu se potrivesc.",
  emailTaken: "Există deja un cont cu acest e-mail. Conectează-te la el.",
  passwordTooShort: "Parola este prea scurtă.",
  passwordTooLong: "Parola este prea lungă.",
  wrongPassword: "Parola nu este corectă.",
  passwordAlreadySet: "Contul are deja o parolă. Reîncarcă pagina ca să o schimbi.",
  passkeyCancelled: "Fereastra pentru cheia de acces s-a închis. Încearcă din nou când vrei.",
  passkeyWrongAddress:
    "Cheile de acces funcționează la adresa principală a spațiului de lucru. Deschide Novogent acolo sau folosește parola.",
  passkeyExists: "Pe acest dispozitiv există deja o cheie de acces pentru cont.",
  passkeyNotRecognized:
    "Cheia de acces nu mai este înregistrată aici. Conectează-te cu parola, apoi adaugă una nouă.",
  passkeyUnsupported: "Acest dispozitiv nu poate salva chei de acces. Folosește o parolă.",
  signUpExpired: "Crearea contului a durat prea mult și a expirat. Ia-o de la capăt.",
  sessionNotFresh:
    "Pentru siguranța contului, conectează-te din nou înainte să adaugi o cheie de acces.",
  forbidden: "Doar persoana care a instalat Novogent poate face asta.",
  unknown: "Ceva nu a mers bine. Încearcă din nou.",
  page: "Nu s-a putut deschide pagina.",
  pageUpdated: "Novogent s-a actualizat. Se încarcă versiunea nouă…",
  pageRetry: "Reîncarcă",
};
