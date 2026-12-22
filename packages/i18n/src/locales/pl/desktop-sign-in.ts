import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Zaloguj się w przeglądarce",
  withBrowserHint: "W przeglądarce możesz użyć klucza dostępu.",
  starting: "Otwieranie przeglądarki…",
  waitingTitle: "Dokończ w przeglądarce",
  waitingBody: "Zaloguj się tam i zatwierdź ten kod. Logowanie w tym oknie dokończy się samo.",
  code: "Kod",
  openAgain: "Otwórz przeglądarkę ponownie",
  cancel: "Anuluj",
  denied: "Logowanie odrzucono w przeglądarce.",
  expired: "Kod wygasł, zanim go zatwierdzono.",
  failed: "Nie udało się rozpocząć logowania. Sprawdź połączenie i spróbuj ponownie.",
  tryAgain: "Spróbuj ponownie",
  approval: {
    title: "Logowanie w aplikacji na komputer",
    signInFirst:
      "Najpierw zaloguj się tutaj. Potem zatwierdź kod, który pokazuje aplikacja na komputer.",
    body: "Aplikacja Novogent na komputer chce się zalogować jako {{name}}. Zatwierdź tylko wtedy, gdy pokazuje teraz ten sam kod.",
    approve: "Zatwierdź",
    deny: "Odrzuć",
    working: "Zapisywanie…",
    approved: "Aplikacja na komputer jest zalogowana. Możesz zamknąć tę stronę.",
    denied: "Odrzucono. Aplikacja na komputer pozostaje wylogowana.",
    invalid: "Ten kod nie działa. Zacznij od nowa w aplikacji na komputer.",
    expired: "Ten kod wygasł. Zacznij od nowa w aplikacji na komputer.",
    used: "Ten kod został już użyty. W razie potrzeby zacznij od nowa w aplikacji na komputer.",
    enterCode: "Kod z aplikacji na komputer",
    continue: "Dalej",
    loadFailed: "Nie udało się sprawdzić kodu. Spróbuj ponownie.",
  },
};
