import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Per creare un account serve un invito. Chiedi un link a chi ha installato Novogent.",
  invitationInvalid:
    "Questo link di invito non funziona. Controlla di averlo copiato per intero oppure chiedine uno nuovo.",
  invitationExpired: "Questo invito è scaduto. Chiedi un nuovo link.",
  invitationUsed: "Questo invito è già stato usato. Chiedi un nuovo link.",
  invitationRevoked: "Questo invito è stato revocato. Chiedi un nuovo link.",
  ownerCodeInvalid:
    "Il codice di configurazione non corrisponde. Usa quello mostrato alla fine dell’installazione.",
  invitationNotPending: "Questo invito non si può più revocare.",
  wrongCredentials: "Email e password non corrispondono.",
  emailTaken: "Esiste già un account con questa email. Accedi con quello.",
  passwordTooShort: "Questa password è troppo corta.",
  passwordTooLong: "Questa password è troppo lunga.",
  wrongPassword: "La password non è corretta.",
  passwordAlreadySet: "Questo account ha già una password. Per cambiarla, ricarica la pagina.",
  passkeyCancelled: "La richiesta della passkey è stata chiusa. Riprova quando vuoi.",
  passkeyWrongAddress:
    "Le passkey funzionano all’indirizzo principale di questo spazio di lavoro. Apri Novogent da lì o usa la password.",
  passkeyExists: "Questo dispositivo ha già una passkey per questo account.",
  passkeyNotRecognized:
    "Questa passkey non è più registrata qui. Accedi con la password, poi aggiungine una nuova.",
  passkeyUnsupported: "Questo dispositivo non può salvare passkey. Usa una password.",
  signUpExpired: "La registrazione è durata troppo ed è scaduta. Ricomincia.",
  sessionNotFresh: "Per sicurezza, accedi di nuovo prima di aggiungere una passkey.",
  forbidden: "Può farlo solo chi ha installato Novogent.",
  unknown: "Qualcosa è andato storto. Riprova.",
  page: "Impossibile aprire questa pagina.",
  pageUpdated: "Novogent è stato aggiornato. Caricamento della nuova versione…",
  pageRetry: "Ricarica",
};
