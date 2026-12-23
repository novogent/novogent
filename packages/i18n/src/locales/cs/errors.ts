import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Nový účet jde vytvořit jen na pozvání. O odkaz požádejte toho, kdo nainstaloval Novogent.",
  invitationInvalid:
    "Tento odkaz s pozvánkou nefunguje. Zkontrolujte, jestli je zkopírovaný celý, nebo si vyžádejte nový.",
  invitationExpired: "Tato pozvánka vypršela. Vyžádejte si nový odkaz.",
  invitationUsed: "Tato pozvánka už byla použitá. Vyžádejte si nový odkaz.",
  invitationRevoked: "Tato pozvánka byla zrušená. Vyžádejte si nový odkaz.",
  ownerCodeInvalid:
    "Tento instalační kód nesouhlasí. Použijte ten, který se ukázal na konci instalace.",
  invitationNotPending: "Tuto pozvánku už nejde zrušit.",
  wrongCredentials: "E-mail nebo heslo není správné.",
  emailTaken: "Účet s tímto e-mailem už existuje. Přihlaste se k němu.",
  passwordTooShort: "Toto heslo je příliš krátké.",
  passwordTooLong: "Toto heslo je příliš dlouhé.",
  wrongPassword: "Heslo není správné.",
  passwordAlreadySet: "Tento účet už heslo má. Pokud ho chcete změnit, načtěte stránku znovu.",
  passkeyCancelled:
    "Okno pro přístupový klíč se zavřelo. Zkuste to znovu, až se vám to bude hodit.",
  passkeyWrongAddress:
    "Přístupové klíče fungují jen na hlavní adrese tohoto pracovního prostoru. Otevřete Novogent tam, nebo použijte heslo.",
  passkeyExists: "Toto zařízení už přístupový klíč k tomuto účtu má.",
  passkeyNotRecognized:
    "Tento přístupový klíč tu už není zaregistrovaný. Přihlaste se heslem a pak přidejte nový.",
  passkeyUnsupported: "Toto zařízení neumí uložit přístupový klíč. Použijte místo něj heslo.",
  signUpExpired: "Registrace trvala příliš dlouho a vypršela. Začněte znovu.",
  sessionNotFresh: "Než přidáte přístupový klíč, z bezpečnostních důvodů se znovu přihlaste.",
  forbidden: "Toto může udělat jen ten, kdo nainstaloval Novogent.",
  unknown: "Něco se pokazilo. Zkuste to znovu.",
  page: "Tuto stránku se nepodařilo otevřít.",
  pageUpdated: "Novogent se aktualizoval. Načítání nové verze…",
  pageRetry: "Načíst znovu",
};
