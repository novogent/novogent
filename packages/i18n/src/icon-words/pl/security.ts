import type { Translated } from "../../translation";

export const security: Translated = {
  name: "Bezpieczeństwo",
  icons: {
    "book-key": "Książka z kluczem, ukryte, dostęp, hasło, prywatne",
    "book-lock": "Książka z kłódką, tajne, prywatne, pamiętnik, chronione",
    "brick-wall-fire": "Mur z ogniem, zapora sieciowa, firewall, ochrona, kominek",
    "brick-wall-shield": "Mur z tarczą, zapora sieciowa, firewall, antywirus, ochrona",
    cctv: "Kamera monitoringu, monitoring, nagranie, nadzór, alarm",
    "cctv-off": "Przekreślona kamera monitoringu, monitoring wyłączony, bez nagrywania, nadzór",
    certificate: "Certyfikat, dyplom, świadectwo, nagroda, osiągnięcie, ukończenie studiów",
    "door-closed": "Zamknięte drzwi, wejście, wyjście, pokój, dom",
    "door-closed-cog": "Drzwi z zębatką, inteligentny dom, dostęp, pokój, automatyka",
    "door-closed-locked": "Drzwi zamknięte na klucz, zamek, brak wstępu, bezpieczeństwo, pokój",
    "door-open": "Otwarte drzwi, wejście, wyjście, wyjdź, zapraszamy",
    "earth-lock":
      "Kula ziemska z kłódką, VPN, bezpieczny internet, szyfrowane połączenie, prywatność",
    "file-key": "Plik z kluczem, zaszyfrowany, dostęp, bezpieczeństwo, poufny dokument",
    "file-lock": "Plik z kłódką, poufny dokument, chroniony, zaszyfrowany, prywatny",
    "fingerprint-pattern":
      "Odcisk palca, tożsamość, bezpieczeństwo, logowanie, biometria, Touch ID",
    "folder-key": "Folder z kluczem, dostęp, hasło, bezpieczeństwo, ukryty",
    "folder-lock": "Folder z kłódką, tajny, prywatny, chroniony, zaszyfrowany",
    "globe-ban":
      "Globus ze znakiem zakazu, blokada strony, zakaz dostępu, filtr, kontrola rodzicielska",
    "globe-lock": "Globus z kłódką, VPN, bezpieczny internet, prywatność, szyfrowanie",
    "hat-glasses":
      "Kapelusz i okulary, incognito, anonimowo, detektyw, szpieg, tryb prywatny, przebranie",
    "id-card": "Dowód osobisty, legitymacja, prawo jazdy, tożsamość, karta członkowska",
    "id-card-lanyard": "Identyfikator na smyczy, plakietka, pracownik, przepustka, wydarzenie",
    key: "Klucz, hasło, zamek, logowanie, dostęp, klucz do domu",
    "key-round": "Okrągły klucz, hasło, zamek, dostęp, klucz API",
    "key-square": "Kwadratowy klucz, kluczyk do samochodu, zamek, dostęp, wynajem",
    lock: "Kłódka, blokada, bezpieczeństwo, tajne, prywatne, hasło, zamek",
    "lock-keyhole": "Kłódka z dziurką od klucza, bezpieczeństwo, tajne, prywatne, hasło",
    "lock-keyhole-open": "Otwarta kłódka z dziurką od klucza, odblokuj, dostęp, wolne",
    "lock-open": "Otwarta kłódka, odblokuj, dostęp, publiczne",
    "message-square-lock": "Kwadratowy dymek z kłódką, tajny czat, prywatna wiadomość, szyfrowana",
    radar: "Radar, skanowanie, wykrywanie, śledzenie, położenie",
    "rotate-ccw-key":
      "Klucz ze strzałką obrotu, zresetuj hasło, zmień hasło, wymiana klucza, bezpieczeństwo",
    "scan-eye": "Skan oka, siatkówka, tęczówka, weryfikacja tożsamości, podgląd",
    "scan-face": "Skan twarzy, rozpoznawanie twarzy, Face ID, logowanie, biometria, bezpieczeństwo",
    shield: "Tarcza, bezpieczeństwo, ubezpieczenie, ochrona, antywirus",
    "shield-arrow-right-enter":
      "Strzałka wchodząca w tarczę, bezpieczne logowanie, chroniony dostęp, zapora sieciowa",
    "shield-ban": "Tarcza ze znakiem zakazu, zablokowane, brak ochrony, bezpieczeństwo",
    "shield-check": "Tarcza z haczykiem, bezpieczne, chronione, ubezpieczone, gwarancja",
    "shield-cog": "Tarcza z zębatką, ustawienia bezpieczeństwa, ochrona, zarządzanie",
    "shield-cog-corner": "Tarcza z zębatką w rogu, ustawienia bezpieczeństwa, ochrona, zarządzanie",
    "shield-ellipsis":
      "Tarcza z trzema kropkami, skanowanie zabezpieczeń, zabezpieczanie, w toku, oczekiwanie",
    "shield-half": "Tarcza podzielona na pół, herb, drużyna, klub, godło szkoły",
    "shield-house": "Tarcza z domem, ubezpieczenie mieszkania, ochrona domu, alarm, nieruchomość",
    "shield-keyhole": "Tarcza z dziurką od klucza, bezpieczeństwo, hasło, dostęp, prywatność",
    "shield-lock":
      "Tarcza z kłódką, ochrona danych, szyfrowanie, bezpieczne logowanie, prywatność, RODO",
    "shield-minus":
      "Tarcza z minusem, usuń ochronę, mniejsze bezpieczeństwo, rezygnacja z ubezpieczenia",
    "shield-off": "Przekreślona tarcza, bez ochrony, niezabezpieczone, nieubezpieczone",
    "shield-question-mark":
      "Tarcza ze znakiem zapytania, pytanie zabezpieczające, nieznane ryzyko, podejrzane",
    "shield-user": "Tarcza z osobą, administrator, użytkownik, bezpieczeństwo konta, ochroniarz",
    "shield-x": "Tarcza z krzyżykiem, niebezpieczne, zagrożenie, błąd ochrony",
    shredder: "Niszczarka, niszczenie dokumentów, poufne, biuro, papier, zniszcz",
    "square-asterisk": "Asterysk w kwadracie, gwiazdka, hasło, pole wymagane, obowiązkowe, ukryte",
    "user-key": "Osoba z kluczem, użytkownik, uprawnienia, rola, prawo dostępu, logowanie",
    "user-lock": "Osoba z kłódką, użytkownik, zablokowane konto, prywatny profil",
    "user-round-key": "Sylwetka z kluczem, użytkownik, uprawnienia, rola, prawo dostępu, logowanie",
    "user-round-shield":
      "Sylwetka z tarczą, użytkownik, administrator, ochroniarz, bezpieczeństwo konta",
    waypoints: "Punkty trasy, trasa, przystanki, połączenie, VPN, proxy",
    "wifi-lock": "Wi-Fi z kłódką, wifi, zabezpieczona sieć, hasło do Wi-Fi, sieć dla gości",
  },
};
