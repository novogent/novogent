import type { Translated } from "../../translation";

export const time: Translated = {
  name: "Laiks un kalendārs",
  icons: {
    calendar: "Kalendārs, datums, diena, mēnesis, tikšanās, pasākums",
    "calendar-1": "Kalendārs ar vieninieku, pirmais datums, šodien, viena diena, vienreiz",
    "calendar-arrow-down":
      "Kalendārs ar lejupvērstu bultiņu, lejupielādēt kalendāru, kārtot, datums",
    "calendar-arrow-left":
      "Kalendārs ar bultiņu pa kreisi, iepriekšējais, agrāk, pagājis, pārcelt, datums",
    "calendar-arrow-right":
      "Kalendārs ar bultiņu pa labi, atlikt, nākamais, vēlāk, turpmāk, pārcelt",
    "calendar-arrow-up":
      "Kalendārs ar augšupvērstu bultiņu, augšupielādēt kalendāru, kārtot, datums",
    "calendar-check":
      "Kalendārs ar ķeksīti, ieplānots, tikšanās apstiprināta, datums apstiprināts, šodien",
    "calendar-check-2": "Kalendārs ar ķeksīti stūrī, ieplānots, tikšanās apstiprināta, datums",
    "calendar-chevrons-left":
      "Kalendārs ar divām stūrveida bultiņām pa kreisi, atpakaļ, iepriekšējais mēnesis, pagājis",
    "calendar-chevrons-right":
      "Kalendārs ar divām stūrveida bultiņām pa labi, uz priekšu, nākamais mēnesis, nākotne",
    "calendar-clock": "Kalendārs ar pulksteni, tikšanās, grafiks, termiņš, ieplānot",
    "calendar-cog": "Kalendārs ar zobratu, kalendāra iestatījumi, pasākuma iestatījumi, plānošana",
    "calendar-days": "Kalendārs ar dienām, nedēļa, nedēļas plāns, dienas kārtība, dienas",
    "calendar-fold": "Kalendārs ar atlocītu stūri, datums, dienasgrāmata, kalendāra lapa",
    "calendar-heart": "Kalendārs ar sirdi, gadadiena, valentīndiena, kāzas, īpaša diena",
    "calendar-minus": "Kalendārs ar mīnuszīmi, dzēst pasākumu, atcelt tikšanos, datums",
    "calendar-minus-2": "Kalendārs ar mīnuszīmi vidū, dzēst pasākumu, noņemt datumu, tikšanās",
    "calendar-off": "Pārsvītrots kalendārs, atvaļinājums, brīvdiena, nav pasākumu, nav pieejams",
    "calendar-plus":
      "Kalendārs ar pluszīmi, pievienot kalendāram, jauns pasākums, pieteikt tikšanos",
    "calendar-plus-2":
      "Kalendārs ar pluszīmi vidū, jauns pasākums, pieteikt tikšanos, pievienot datumu",
    "calendar-range":
      "Kalendārs ar periodu, datumu diapazons, no līdz, nedēļa, atvaļinājums, ilgums",
    "calendar-rss": "Kalendārs ar RSS zīmi, abonēt kalendāru, pasākumu plūsma, sekot, jaunumi",
    "calendar-search": "Kalendārs ar lupu, meklēt pasākumu, atrast datumu, brīva diena",
    "calendar-sync":
      "Kalendārs ar sinhronizēšanas bultiņām, sinhronizēt, regulārs pasākums, atsvaidzināt, rezerves kopija",
    "calendar-x": "Kalendārs ar krustiņu, atcelts, aizņemts, pasākums atcelts",
    "calendar-x-2": "Kalendārs ar krustiņu stūrī, atcelts, pasākums atcelts, tikšanās dzēsta",
    calendars: "Kalendāri, datumi, pasākumi, mēneši, gadi",
    "clipboard-clock":
      "Starpliktuve ar pulksteni, darba laika uzskaite, žurnāls, tikšanās, atgādinājums",
    clock: "Pulkstenis, laiks, stunda, ilgums, darba laiks",
    "clock-1": "Pulkstenis viens, laiks, stunda, 01:00, 13:00",
    "clock-10": "Pulkstenis desmit, laiks, stunda, 10:00, 22:00",
    "clock-11": "Pulkstenis vienpadsmit, laiks, stunda, 11:00, 23:00",
    "clock-12": "Pulkstenis divpadsmit, pusdienlaiks, pusnakts, 12:00, 00:00",
    "clock-2": "Pulkstenis divi, laiks, stunda, 02:00, 14:00",
    "clock-3": "Pulkstenis trīs, laiks, stunda, 03:00, 15:00",
    "clock-4": "Pulkstenis četri, laiks, stunda, 04:00, 16:00",
    "clock-5": "Pulkstenis pieci, laiks, stunda, 05:00, 17:00",
    "clock-6": "Pulkstenis seši, laiks, stunda, 06:00, 18:00",
    "clock-7": "Pulkstenis septiņi, laiks, stunda, 07:00, 19:00",
    "clock-8": "Pulkstenis astoņi, laiks, stunda, 08:00, 20:00",
    "clock-9": "Pulkstenis deviņi, laiks, stunda, 09:00, 21:00",
    "clock-arrow-down": "Pulkstenis ar lejupvērstu bultiņu, laiks, samazināt laiku, kārtot",
    "clock-arrow-left":
      "Pulkstenis ar bultiņu pa kreisi, agrāk, pagriezt atpakaļ, iepriekšējais laiks",
    "clock-arrow-right": "Pulkstenis ar bultiņu pa labi, vēlāk, atlikt, nākamais laiks",
    "clock-arrow-up": "Pulkstenis ar augšupvērstu bultiņu, laiks, palielināt laiku, kārtot",
    "clock-check": "Pulkstenis ar ķeksīti, laikā, precīzi, laiks pienācis",
    "clock-exclamation-point":
      "Pulkstenis ar izsaukuma zīmi, kavējas, steidzami, laiks beidzas, pēdējais brīdis",
    "clock-fading": "Izgaistošs pulkstenis, gaidīšana, laiks iet, atlikušais laiks",
    "clock-plus": "Pulkstenis ar pluszīmi, pievienot laiku, papildu laiks, virsstundas",
    "clock-x": "Pulkstenis ar krustiņu, beidzies, termiņš beidzies, noildze, nokavēts, atcelts",
    "file-clock": "Fails ar pulksteni, vēsture, žurnāls, neizskatīts dokuments, termiņš",
    "folder-clock": "Mape ar pulksteni, vēsture, nesenie dokumenti, gaida",
    hourglass: "Smilšu pulkstenis, gaidīt, laiks, ilgums, ielādē",
    "hourglass-cog": "Smilšu pulkstenis ar zobratu, laika atskaite, noildze, darbība turpinās",
    "list-clock": "Saraksts ar pulksteni, vēsture, žurnāls, pēdējās darbības, grafiks",
    metronome: "Metronoms, mūzika, temps, ritms, takts, vingrināšanās",
    "rotate-ccw-clock":
      "Pulkstenis ar atpakaļejošu bultiņu, vēsture, versiju vēsture, atgriezties, pēdējās darbības",
    "rotate-cw-clock": "Pulkstenis ar apļveida bultiņu, atjaunināt, atsvaidzināt, laiks, versija",
    "rotate-cw-fading-clock": "Izgaistošs pulkstenis ar apļveida bultiņu, gaida, ielādē, pauze",
    timeline: "Laika skala, laika ass, vēsture, hronoloģija, posmi",
    timer: "Hronometrs, taimeris, laika atskaite, ilgums, sports",
    "timer-off": "Pārsvītrots hronometrs, taimeris izslēgts, bez laika ierobežojuma",
    "timer-reset": "Hronometrs ar atiestatīšanas bultiņu, atiestatīt taimeri, sākt no jauna",
    watch: "Rokas pulkstenis, viedpulkstenis, laiks, aksesuārs",
  },
};
