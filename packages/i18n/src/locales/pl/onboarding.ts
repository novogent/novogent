import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Pomiń",
  welcome: {
    title: "Poznaj Novogent",
    body: "Boty, które pracują dla ciebie na twoim komputerze.",
    start: "Zaczynamy",
  },
  look: {
    title: "Ustaw po swojemu",
    body: "Wybierz język i wygląd. W ustawieniach zmienisz je w każdej chwili.",
    detected: "Wybrany na podstawie języka tego urządzenia.",
    fallback: "Novogent nie zna jeszcze języka tego urządzenia, więc zaczyna po angielsku.",
    continue: "Dalej",
  },
  ready: {
    title: "Przygotowywanie",
    body: "Novogent łączy się z Hermesem.",
    slow: "To jeszcze trwa. Pierwsze uruchomienie może zająć minutę lub dwie.",
    failedTitle: "Brak połączenia z Hermesem",
    failedBody:
      "Serwer Novogent nie może połączyć się z Hermesem. Sprawdź, czy Hermes działa, i spróbuj ponownie.",
    retry: "Spróbuj ponownie",
    later: "Na razie pomiń",
  },
  connect: {
    title: "Połącz model",
    body: "Żeby myśleć, Boty potrzebują modelu. W ustawieniach zmienisz go w każdej chwili.",
    checking: "Sprawdzanie, czy Hermes może go używać…",
    unusable:
      "Usługa {{name}} jest połączona, ale Hermes nie może jeszcze z niej korzystać. Spróbuj innego sposobu albo pomiń ten krok i dokończ go w ustawieniach.",
    unusableUnnamed:
      "Połączono usługę, ale Hermes nie może jeszcze z niej korzystać. Spróbuj innego sposobu albo pomiń ten krok i dokończ go w ustawieniach.",
    unreachable:
      "Nie można sprawdzić modelu, bo nie ma połączenia z Hermesem. Sprawdź, czy działa, i spróbuj ponownie.",
    localUnsupported: "Ten Hermes nie może uruchamiać modeli na tym serwerze. Wybierz inny sposób.",
    localEmpty: "Hermes nie ma modeli, które zmieszczą się na tym serwerze. Wybierz inny sposób.",
    localStarting: "Rozpoczynanie pobierania…",
  },
  name: {
    title: "Jak ma się nazywać twój Bot?",
    body: "To pierwszy Bot, z którym porozmawiasz. Jego nazwę zmienisz w każdej chwili.",
  },
  purpose: {
    title: "Do czego chcesz używać Novogent?",
    body: "Od wyboru zależą menu i pierwsza rozmowa z Botem. Wszystkie funkcje i tak są dostępne.",
    personal: {
      title: "Osobisty asystent",
      body: "Zaplanuj mój dzień i pilnuj moich spraw.",
    },
    study: {
      title: "Nauka i badania",
      body: "Uporządkuj moje lektury i śledź moje postępy.",
    },
    freelance: {
      title: "Zlecenia i projekty",
      body: "Zajmij się pracą dla klientów i pilnuj terminów.",
    },
    company: {
      title: "Firma i zespół",
      body: "Dziel pracę między mój zespół i Boty.",
    },
    custom: {
      title: "Coś innego",
      body: "Opowiem Botowi, o co mi chodzi.",
    },
  },
  done: {
    title: "Bot {{name}} jest gotowy",
    body: "Napisz Botowi, w czym ma ci pomóc na początek.",
    meet: "Poznaj Bota {{name}}",
    needsModel: "Połącz model w ustawieniach, żeby Bot mógł odpowiadać.",
    start: "Zacznij rozmowę",
    lookFailed:
      "Nie udało się nadać głównemu Botowi nazwy i wyglądu. Możesz je zmienić na jego stronie.",
    setupFailed:
      "Bot {{name}} nie mógł zacząć rozmowy. Spróbuj ponownie albo pomiń ten krok, żeby otworzyć czat.",
  },
  arrived: {
    title_one: "Twój Bot już tu jest",
    title_few: "Twoje Boty już tu są",
    title_many: "Twoje Boty już tu są",
    title_other: "Twoje Boty już tu są",
    withChats: "Przeniesiono ze wszystkimi czatami: {{who}}.",
    ready_one: "{{who}} czeka na rozmowę z tobą.",
    ready_few: "{{who}} czekają na rozmowę z tobą.",
    ready_many: "{{who}} czekają na rozmowę z tobą.",
    ready_other: "{{who}} czekają na rozmowę z tobą.",
    more_one: "jeszcze {{count}}",
    more_few: "jeszcze {{count}}",
    more_many: "jeszcze {{count}}",
    more_other: "jeszcze {{count}}",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_few: "{{count}} Boty",
    bots_many: "{{count}} Botów",
    bots_other: "{{count}} Bota",
    chats_one: "{{count}} czat",
    chats_few: "{{count}} czaty",
    chats_many: "{{count}} czatów",
    chats_other: "{{count}} czatu",
    chatsCapped: "Ponad 100 czatów",
    openChat: "Zacznij rozmowę",
    openRoster: "Zobacz swoje Boty",
  },
  waiting: {
    title: "Twój obszar roboczy jeszcze się przygotowuje",
    body: "Osoba, która instaluje Novogent, jeszcze nie skończyła. Ta strona sama przejdzie dalej, gdy wszystko będzie gotowe.",
    model: "Brakuje jeszcze modelu, dzięki któremu Boty myślą.",
    bot: "Główny Bot jeszcze się przygotowuje.",
    lookAround: "Rozejrzyj się mimo to",
  },
};
