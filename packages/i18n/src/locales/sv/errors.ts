import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Det krävs en inbjudan för att skapa konto. Be den som installerade Novogent om en länk.",
  invitationInvalid:
    "Inbjudningslänken fungerar inte. Kontrollera att du fick med hela länken eller be om en ny.",
  invitationExpired: "Inbjudan har gått ut. Be om en ny länk.",
  invitationUsed: "Inbjudan har redan använts. Be om en ny länk.",
  invitationRevoked: "Inbjudan har återkallats. Be om en ny länk.",
  ownerCodeInvalid:
    "Installationskoden stämmer inte. Använd den som visades i slutet av installationen.",
  invitationNotPending: "Inbjudan går inte längre att återkalla.",
  wrongCredentials: "E-postadressen och lösenordet stämmer inte överens.",
  emailTaken: "Det finns redan ett konto med den e-postadressen. Logga in i stället.",
  passwordTooShort: "Lösenordet är för kort.",
  passwordTooLong: "Lösenordet är för långt.",
  wrongPassword: "Fel lösenord.",
  passwordAlreadySet: "Kontot har redan ett lösenord. Ladda om sidan om du vill ändra det.",
  passkeyCancelled: "Rutan för lösennyckeln stängdes. Försök igen när du är redo.",
  passkeyWrongAddress:
    "Lösennycklar fungerar på arbetsytans huvudadress. Öppna Novogent där eller använd ditt lösenord.",
  passkeyExists: "Den här enheten har redan en lösennyckel för kontot.",
  passkeyNotRecognized:
    "Lösennyckeln är inte längre registrerad här. Logga in med lösenordet och lägg till en ny.",
  passkeyUnsupported: "Den här enheten kan inte spara lösennycklar. Använd ett lösenord i stället.",
  signUpExpired: "Det tog för lång tid att skapa kontot. Börja om från början.",
  sessionNotFresh:
    "För säkerhets skull behöver du logga in igen innan du lägger till en lösennyckel.",
  forbidden: "Bara den som installerade Novogent kan göra det här.",
  unknown: "Något gick fel. Försök igen.",
  page: "Det gick inte att öppna sidan.",
  pageUpdated: "Novogent har uppdaterats. Laddar den nya versionen…",
  pageRetry: "Ladda om",
};
