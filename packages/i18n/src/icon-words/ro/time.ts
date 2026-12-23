import type { Translated } from "../../translation";

export const time: Translated = {
  name: "Timp și calendar",
  icons: {
    calendar: "Calendar, dată, zi, lună, an, programare, eveniment",
    "calendar-1": "Calendar cu cifra 1, prima zi, azi, întâi ale lunii, o singură zi",
    "calendar-arrow-down": "Calendar cu săgeată în jos, descarcă calendarul, sortare, dată",
    "calendar-arrow-left":
      "Calendar cu săgeată la stânga, devansează, anterior, trecut, reprogramare, dată",
    "calendar-arrow-right": "Calendar cu săgeată la dreapta, amână, următor, viitor, reprogramare",
    "calendar-arrow-up": "Calendar cu săgeată în sus, încarcă calendarul, sortare, dată",
    "calendar-check": "Calendar cu bifă, programare confirmată, planificat, dată stabilită, azi",
    "calendar-check-2":
      "Calendar cu bifă în colț, programare confirmată, planificat, dată stabilită",
    "calendar-chevrons-left": "Calendar cu săgeți duble la stânga, înapoi, luna trecută, trecut",
    "calendar-chevrons-right":
      "Calendar cu săgeți duble la dreapta, înainte, luna viitoare, viitor",
    "calendar-clock": "Calendar cu ceas, programare, orar, termen-limită, program",
    "calendar-cog": "Calendar cu roată dințată, setările calendarului, eveniment, planificare",
    "calendar-days": "Calendar cu zile, săptămână, plan săptămânal, agendă, zilele lunii",
    "calendar-fold": "Calendar cu colț îndoit, dată, agendă, filă",
    "calendar-heart":
      "Calendar cu inimă, aniversare, Ziua Îndrăgostiților, Valentine, Dragobete, nuntă, zi specială",
    "calendar-minus": "Calendar cu minus în colț, șterge evenimentul, programare anulată, dată",
    "calendar-minus-2": "Calendar cu minus, șterge evenimentul, elimină data, programare",
    "calendar-off":
      "Calendar cu linie oblică, zi liberă, concediu, vacanță, fără evenimente, indisponibil",
    "calendar-plus": "Calendar cu plus în colț, eveniment nou, fă o programare, adaugă o dată",
    "calendar-plus-2": "Calendar cu plus, eveniment nou, fă o programare, adaugă o dată",
    "calendar-range": "Calendar cu interval, perioadă, săptămânal, concediu, durată",
    "calendar-rss": "Calendar cu flux RSS, abonare la calendar, evenimente, feed, urmărește",
    "calendar-search": "Calendar cu lupă, caută un eveniment, găsește o dată, zi liberă",
    "calendar-sync": "Calendar cu sincronizare, recurent, periodic, actualizare, backup",
    "calendar-x": "Calendar cu X, anulat, zi ocupată, eveniment anulat",
    "calendar-x-2": "Calendar cu X în colț, anulat, eveniment anulat, programare ștearsă",
    calendars: "Calendare, date, evenimente, luni, agendă",
    "clipboard-clock":
      "Clipboard cu ceas, pontaj, ore lucrate, fișă de prezență, programare, jurnal",
    clock: "Ceas, oră, timp, durată, program",
    "clock-1": "Ceas la ora 1, ora unu, timp, 01:00, 13:00",
    "clock-10": "Ceas la ora 10, ora zece, timp, 10:00, 22:00",
    "clock-11": "Ceas la ora 11, ora unsprezece, timp, 11:00, 23:00",
    "clock-12": "Ceas la ora 12, ora douăsprezece, amiază, prânz, miezul nopții, 12:00, 00:00",
    "clock-2": "Ceas la ora 2, ora două, timp, 02:00, 14:00",
    "clock-3": "Ceas la ora 3, ora trei, timp, 03:00, 15:00",
    "clock-4": "Ceas la ora 4, ora patru, timp, 04:00, 16:00",
    "clock-5": "Ceas la ora 5, ora cinci, timp, 05:00, 17:00",
    "clock-6": "Ceas la ora 6, ora șase, timp, 06:00, 18:00",
    "clock-7": "Ceas la ora 7, ora șapte, timp, 07:00, 19:00",
    "clock-8": "Ceas la ora 8, ora opt, timp, 08:00, 20:00",
    "clock-9": "Ceas la ora 9, ora nouă, timp, 09:00, 21:00",
    "clock-arrow-down": "Ceas cu săgeată în jos, scurtează durata, timp, sortare",
    "clock-arrow-left":
      "Ceas cu săgeată la stânga, ora anterioară, mai devreme, dă înapoi, interval",
    "clock-arrow-right": "Ceas cu săgeată la dreapta, ora următoare, mai târziu, amână, interval",
    "clock-arrow-up": "Ceas cu săgeată în sus, prelungește durata, timp, sortare",
    "clock-check": "Ceas cu bifă, la timp, punctual, timp încheiat, a venit ora",
    "clock-exclamation-point":
      "Ceas cu semnul exclamării, întârziere, urgent, ultimul moment, atenție la oră",
    "clock-fading": "Ceas estompat, așteptare, timp scurs, timpul trece",
    "clock-plus": "Ceas cu plus, timp suplimentar, ore suplimentare, adaugă timp, prelungire",
    "clock-x": "Ceas cu X, expirat, timp depășit, timeout, întârziat, anulat",
    "file-clock": "Fișier cu ceas, istoric, document în așteptare, jurnal, versiuni",
    "folder-clock": "Folder cu ceas, istoric, documente recente, în așteptare",
    hourglass: "Clepsidră, așteaptă, timp, durată, se încarcă",
    "hourglass-cog":
      "Clepsidră cu roată dințată, numărătoare inversă, se procesează, expirare, durată",
    "list-clock": "Listă cu ceas, istoric, jurnal, activitate recentă, program",
    metronome: "Metronom, muzică, tempo, ritm, exersare",
    "rotate-ccw-clock":
      "Ceas cu săgeată înapoi, istoric, istoricul versiunilor, versiune anterioară, activitate recentă",
    "rotate-cw-clock": "Ceas cu săgeată înainte, actualizare, reînnoire, revizie, timp",
    "rotate-cw-fading-clock":
      "Ceas estompat cu săgeată înainte, în așteptare, se încarcă, durată, pauză",
    timeline: "Cronologie, axa timpului, istoric, etape, timeline",
    timer: "Cronometru, temporizator, numărătoare inversă, durată, timer, sport",
    "timer-off": "Cronometru cu linie oblică, temporizator oprit, fără limită de timp, timer oprit",
    "timer-reset":
      "Cronometru cu săgeată de resetare, resetează timpul, ia-o de la capăt, temporizator",
    watch: "Ceas de mână, smartwatch, oră, timp, accesoriu",
  },
};
