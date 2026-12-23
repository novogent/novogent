import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed: "Új fiókhoz meghívó kell. Kérj linket attól, aki a Novogentet telepítette.",
  invitationInvalid:
    "Ez a meghívólink nem működik. Ellenőrizd, hogy az egészet kimásoltad-e, vagy kérj újat.",
  invitationExpired: "Ez a meghívó lejárt. Kérj új linket.",
  invitationUsed: "Ezt a meghívót már felhasználták. Kérj új linket.",
  invitationRevoked: "Ezt a meghívót visszavonták. Kérj új linket.",
  ownerCodeInvalid: "Hibás beállítási kód. Azt használd, amelyik a telepítés végén jelent meg.",
  invitationNotPending: "Ezt a meghívót már nem lehet visszavonni.",
  wrongCredentials: "Hibás e-mail-cím vagy jelszó.",
  emailTaken: "Ezzel az e-mail-címmel már van fiók. Jelentkezz be vele.",
  passwordTooShort: "Ez a jelszó túl rövid.",
  passwordTooLong: "Ez a jelszó túl hosszú.",
  wrongPassword: "Hibás jelszó.",
  passwordAlreadySet: "Ennek a fióknak már van jelszava. Ha módosítanád, töltsd újra az oldalt.",
  passkeyCancelled: "Bezárult az azonosítókulcs ablaka. Próbáld újra, amikor készen állsz.",
  passkeyWrongAddress:
    "Az azonosítókulcsok a munkaterület fő címén működnek. Nyisd meg ott a Novogentet, vagy használd a jelszavadat.",
  passkeyExists: "Ezen a készüléken már van azonosítókulcs ehhez a fiókhoz.",
  passkeyNotRecognized:
    "Ez az azonosítókulcs itt már nincs regisztrálva. Jelentkezz be a jelszavaddal, majd adj hozzá újat.",
  passkeyUnsupported: "Ez a készülék nem tud azonosítókulcsot menteni. Használj inkább jelszót.",
  signUpExpired: "A regisztráció túl sokáig tartott, ezért lejárt. Kezdd elölről.",
  sessionNotFresh:
    "A biztonságod érdekében jelentkezz be újra, mielőtt azonosítókulcsot adsz hozzá.",
  forbidden: "Ezt csak az teheti meg, aki a Novogentet telepítette.",
  unknown: "Hiba történt. Próbáld újra.",
  page: "Ezt az oldalt nem sikerült megnyitni.",
  pageUpdated: "A Novogent frissült. Új verzió betöltése…",
  pageRetry: "Újratöltés",
};
