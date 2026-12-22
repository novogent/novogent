import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed: "Nowe konto wymaga zaproszenia. Poproś o link osobę, która zainstalowała Novogent.",
  invitationInvalid:
    "Ten link z zaproszeniem nie działa. Sprawdź, czy jest skopiowany w całości, albo poproś o nowy.",
  invitationExpired: "To zaproszenie wygasło. Poproś o nowy link.",
  invitationUsed: "To zaproszenie zostało już wykorzystane. Poproś o nowy link.",
  invitationRevoked: "To zaproszenie anulowano. Poproś o nowy link.",
  ownerCodeInvalid: "Ten kod konfiguracji się nie zgadza. Użyj kodu podanego na końcu instalacji.",
  invitationNotPending: "Tego zaproszenia nie można już anulować.",
  wrongCredentials: "Adres e-mail i hasło do siebie nie pasują.",
  emailTaken: "Konto z tym adresem e-mail już istnieje. Zaloguj się na nie.",
  passwordTooShort: "To hasło jest za krótkie.",
  passwordTooLong: "To hasło jest za długie.",
  wrongPassword: "To hasło jest nieprawidłowe.",
  passwordAlreadySet: "To konto ma już hasło. Odśwież stronę, żeby je zmienić.",
  passkeyCancelled: "Zamknięto okno klucza dostępu. Spróbuj ponownie w dowolnej chwili.",
  passkeyWrongAddress:
    "Klucze dostępu działają pod głównym adresem tego obszaru roboczego. Otwórz Novogent pod tym adresem albo użyj hasła.",
  passkeyExists: "Na tym urządzeniu jest już klucz dostępu do tego konta.",
  passkeyNotRecognized:
    "Ten klucz dostępu nie jest już tu zarejestrowany. Zaloguj się hasłem, a potem dodaj nowy.",
  passkeyUnsupported: "Na tym urządzeniu nie można zapisać klucza dostępu. Użyj hasła.",
  signUpExpired: "Rejestracja trwała zbyt długo i wygasła. Zacznij od nowa.",
  sessionNotFresh: "Ze względów bezpieczeństwa zaloguj się ponownie, zanim dodasz klucz dostępu.",
  forbidden: "Może to zrobić tylko osoba, która zainstalowała Novogent.",
  unknown: "Coś poszło nie tak. Spróbuj ponownie.",
  page: "Nie udało się otworzyć tej strony.",
  pageUpdated: "Novogent ma nową wersję. Wczytywanie…",
  pageRetry: "Wczytaj ponownie",
};
