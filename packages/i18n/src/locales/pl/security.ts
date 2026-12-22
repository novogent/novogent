import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Logowanie i bezpieczeństwo",
  loadFailed: "Nie udało się tego wczytać. Spróbuj ponownie.",
  confirm: {
    title: "Potwierdź, że to ty",
    body: "Dla bezpieczeństwa zaloguj się ponownie, zanim przejdziesz dalej.",
    passkey: "Potwierdź kluczem dostępu",
    password: "Hasło",
    submit: "Potwierdź hasłem",
    working: "Sprawdzanie…",
  },
  passkeys: {
    title: "Klucze dostępu",
    footer:
      "Dzięki kluczowi dostępu logujesz się odciskiem palca, twarzą lub PIN-em urządzenia. Klucz działa pod głównym adresem tego obszaru roboczego.",
    unnamed: "Klucz dostępu",
    added: "Dodano {{date}}",
    empty: "Nie ma jeszcze kluczy dostępu",
    add: "Dodaj klucz dostępu",
    adding: "Oczekiwanie na klucz dostępu…",
    remove: "Usuń",
    lastWayIn: "Zanim usuniesz jedyny klucz dostępu, dodaj hasło lub inny klucz dostępu.",
    notHere: "Klucze dostępu nie działają w tym oknie lub pod tym adresem.",
  },
  password: {
    title: "Hasło",
    footer:
      "Używaj hasła tam, gdzie klucze dostępu nie działają, na przykład w aplikacji na komputer.",
    isSet: "Ustawione",
    none: "Brak",
    setUp: "Ustaw hasło zapasowe",
    change: "Zmień hasło",
    current: "Obecne hasło",
    new: "Nowe hasło",
    save: "Zapisz hasło",
    saving: "Zapisywanie…",
    saved: "Zapisano hasło.",
    changed: "Zmieniono hasło. Wylogowano pozostałe urządzenia.",
    cancel: "Anuluj",
  },
  devices: {
    title: "Urządzenia",
    footer: "Wylogowanie urządzenia kończy na nim sesję. Można się na nim zalogować ponownie.",
    thisDevice: "To urządzenie",
    lastActive: "Ostatnia aktywność: {{time}}",
    desktop: "Aplikacja Novogent na komputer",
    unknown: "Nieznane urządzenie",
    signOut: "Wyloguj",
    signOutOthers: "Wyloguj wszystkie inne urządzenia",
  },
};
