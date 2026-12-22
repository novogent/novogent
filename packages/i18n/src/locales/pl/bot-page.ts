import type { Translated } from "../../translation";

export const botPage: Translated = {
  chat: "Czat",
  mainBot: "Twój główny Bot",
  yourBot: "Twój Bot",
  face: "{{name}}, {{state}}",
  model: "Model: {{model}}. Zmień",
  chooseModel: "Wybierz model",
  tiles: "Co potrafi {{name}}",
  week: {
    title: "Ten tydzień",
    messages_one: "wiadomość",
    messages_few: "wiadomości",
    messages_many: "wiadomości",
    messages_other: "wiadomości",
    thisMonth: "w tym miesiącu",
    estimate: "Szacunek Hermesa na podstawie cen poszczególnych modeli",
    chart_one:
      "Twoje wiadomości do Bota {{name}} w kolejnych dniach tego tygodnia. Najwięcej: {{day}}, {{count}} wiadomość.",
    chart_few:
      "Twoje wiadomości do Bota {{name}} w kolejnych dniach tego tygodnia. Najwięcej: {{day}}, {{count}} wiadomości.",
    chart_many:
      "Twoje wiadomości do Bota {{name}} w kolejnych dniach tego tygodnia. Najwięcej: {{day}}, {{count}} wiadomości.",
    chart_other:
      "Twoje wiadomości do Bota {{name}} w kolejnych dniach tego tygodnia. Najwięcej: {{day}}, {{count}} wiadomości.",
    mostUsed: "Najczęściej używane",
  },
  kinds: {
    web: "Internet",
    browser: "Przeglądarka",
    commands: "Polecenia",
    files: "Pliki",
    code: "Kod",
    helpers: "Pomocnicy",
    memory: "Pamięć",
    skills: "Umiejętności",
    plans: "Plany",
    images: "Obrazy",
    voice: "Głos",
    messages: "Wiadomości",
    routines: "Rutyny",
    pastChats: "Wcześniejsze czaty",
    board: "Tablica",
  },
  look: {
    title: "Wygląd i zachowanie",
    save: "Zapisz zmiany",
    discard: "Odrzuć",
  },
  manage: {
    title: "Zarządzanie",
  },
  details: {
    title: "Szczegóły",
    profile: "Profil w Hermesie",
    model: "ID modelu",
    service: "Dostawca modelu",
    skills: "Umiejętności",
    none: "Nie ustawiono",
  },
  notGiven: {
    title: "Nie masz dostępu do tej części Bota {{name}}",
    body: "Właściciel może ci go przyznać na stronie „Struktura zespołu”.",
    owner: "Dostęp ma tylko właściciel.",
    change: "Może to zmienić tylko właściciel.",
    lost: "Nie możesz już zmieniać Bota {{name}}, więc nic nie zapisano. Właściciel może przywrócić ci to uprawnienie na stronie „Struktura zespołu”.",
  },
  notFound: "Tego Bota już tu nie ma.",
  notFoundBody: "Możliwe, że ktoś go usunął. Wybierz innego Bota, żeby kontynuować.",
  allBots: "Wszystkie Boty",
  loadError: "Brak połączenia z Hermesem. Sprawdź, czy działa, i spróbuj ponownie.",
};
