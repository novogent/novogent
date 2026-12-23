import type { Translated } from "../../translation";

export const time: Translated = {
  name: "Laikas ir kalendorius",
  icons: {
    calendar: "Kalendorius, data, diena, mėnuo, įvykis, gimtadienis, susitikimas",
    "calendar-1":
      "Kalendorius su vienetu, pirma mėnesio diena, mėnesio pradžia, šiandien, vieną kartą",
    "calendar-arrow-down": "Kalendorius su rodykle žemyn, atsisiųsti kalendorių, rūšiuoti, data",
    "calendar-arrow-left":
      "Kalendorius su rodykle kairėn, ankstesnė data, paankstinti, praeitis, perkelti",
    "calendar-arrow-right": "Kalendorius su rodykle dešinėn, atidėti, kita data, ateitis, nukelti",
    "calendar-arrow-up": "Kalendorius su rodykle aukštyn, įkelti kalendorių, rūšiuoti, data",
    "calendar-check":
      "Kalendorius su varnele, suplanuota, vizitas patvirtintas, data patvirtinta, šiandien",
    "calendar-check-2":
      "Kalendorius su varnele kampe, suplanuota, vizitas patvirtintas, data patvirtinta",
    "calendar-chevrons-left":
      "Kalendorius su dviguba kampine rodykle kairėn, ankstesnis mėnuo, atgal, praeitis",
    "calendar-chevrons-right":
      "Kalendorius su dviguba kampine rodykle dešinėn, kitas mėnuo, pirmyn, ateitis",
    "calendar-clock":
      "Kalendorius su laikrodžiu, tvarkaraštis, terminas, vizitas, suplanuotas laikas",
    "calendar-cog":
      "Kalendorius su krumpliaračiu, kalendoriaus nustatymai, įvykio nustatymai, planavimas",
    "calendar-days": "Kalendorius su dienomis, savaitė, savaitės planas, darbotvarkė, dienos",
    "calendar-fold": "Kalendorius užlenktu kampu, data, darbotvarkė, lapelis",
    "calendar-heart": "Kalendorius su širdele, metinės, Valentino diena, vestuvės, ypatinga diena",
    "calendar-minus": "Kalendorius su minusu kampe, pašalinti įvykį, atšaukti vizitą, data",
    "calendar-minus-2": "Kalendorius su minusu, pašalinti įvykį, pašalinti datą, vizitas",
    "calendar-off": "Perbrauktas kalendorius, atostogos, laisva diena, nėra įvykių, neprieinama",
    "calendar-plus":
      "Kalendorius su pliusu kampe, naujas įvykis, registruotis vizitui, pridėti datą",
    "calendar-plus-2": "Kalendorius su pliusu, naujas įvykis, registruotis vizitui, pridėti datą",
    "calendar-range": "Datų intervalas, laikotarpis, savaitė, atostogos, nuo iki, trukmė",
    "calendar-rss": "Kalendoriaus kanalas, prenumeruoti, įvykių srautas, sekti, naujienos",
    "calendar-search": "Kalendorius su lupa, ieškoti įvykio, rasti datą, laisva diena",
    "calendar-sync":
      "Kalendoriaus sinchronizavimas, pasikartojantis, atnaujinti, priminimas, kopija",
    "calendar-x": "Kalendorius su kryžiuku, atšaukta, užimta diena, atšauktas įvykis",
    "calendar-x-2": "Kalendorius su kryžiuku kampe, atšaukta, atšauktas vizitas, ištrinti įvykį",
    calendars: "Kalendoriai, datos, įvykiai, mėnesiai, darbotvarkės",
    "clipboard-clock": "Iškarpinė su laikrodžiu, darbo laiko apskaita, tabelis, žurnalas, vizitas",
    clock: "Laikrodis, laikas, valanda, trukmė, darbo laikas",
    "clock-1": "Pirma valanda, laikrodis, laikas, 01:00, 13:00",
    "clock-10": "Dešimta valanda, laikrodis, laikas, 10:00, 22:00",
    "clock-11": "Vienuolikta valanda, laikrodis, laikas, 11:00, 23:00",
    "clock-12": "Dvylikta valanda, laikrodis, vidurdienis, vidurnaktis, 12:00, 00:00",
    "clock-2": "Antra valanda, laikrodis, laikas, 02:00, 14:00",
    "clock-3": "Trečia valanda, laikrodis, laikas, 03:00, 15:00",
    "clock-4": "Ketvirta valanda, laikrodis, laikas, 04:00, 16:00",
    "clock-5": "Penkta valanda, laikrodis, laikas, 05:00, 17:00",
    "clock-6": "Šešta valanda, laikrodis, laikas, 06:00, 18:00",
    "clock-7": "Septinta valanda, laikrodis, laikas, 07:00, 19:00",
    "clock-8": "Aštunta valanda, laikrodis, laikas, 08:00, 20:00",
    "clock-9": "Devinta valanda, laikrodis, laikas, 09:00, 21:00",
    "clock-arrow-down": "Laikrodis su rodykle žemyn, laikas, sutrumpinti laiką, rūšiuoti",
    "clock-arrow-left":
      "Laikrodis su rodykle kairėn, ankstesnis laikas, paankstinti, priskirti laiką",
    "clock-arrow-right": "Laikrodis su rodykle dešinėn, vėlesnis laikas, atidėti, nukelti",
    "clock-arrow-up": "Laikrodis su rodykle aukštyn, laikas, pailginti laiką, rūšiuoti",
    "clock-check": "Laikrodis su varnele, laiku, spėta laiku, laikas atėjo, laikytasi termino",
    "clock-exclamation-point":
      "Laikrodis su šauktuku, vėluojama, skubu, paskutinė minutė, terminas",
    "clock-fading": "Blunkantis laikrodis, laukimas, laikas bėga, praėjęs laikas",
    "clock-plus": "Laikrodis su pliusu, pridėti laiko, viršvalandžiai, pratęsti",
    "clock-x": "Laikrodis su kryžiuku, laikas baigėsi, nebegalioja, pavėluota, skirtasis laikas",
    "file-clock": "Failas su laikrodžiu, istorija, laukiantis dokumentas, žurnalas, terminas",
    "folder-clock": "Aplankas su laikrodžiu, istorija, naujausi dokumentai, laukiantys",
    hourglass: "Smėlio laikrodis, laukti, laikas, įkeliama, trukmė",
    "hourglass-cog":
      "Smėlio laikrodis su krumpliaračiu, atgalinė atskaita, apdorojama, skirtasis laikas",
    "list-clock": "Sąrašas su laikrodžiu, istorija, naujausi veiksmai, žurnalas, tvarkaraštis",
    metronome: "Metronomas, muzika, tempas, ritmas, taktas, repeticija",
    "rotate-ccw-clock":
      "Istorija, versijų istorija, ankstesni veiksmai, grįžti laiku atgal, pakeitimai",
    "rotate-cw-clock": "Besisukantis laikrodis, atnaujinti, sinchronizuoti, versija, ciklas",
    "rotate-cw-fading-clock": "Besisukantis blunkantis laikrodis, laukiama, įkeliama, pauzė",
    timeline: "Laiko juosta, chronologija, istorija, etapai, įvykių seka",
    timer: "Laikmatis, chronometras, sekundometras, trukmė, atgalinė atskaita, sportas",
    "timer-off": "Perbrauktas laikmatis, laikmatis išjungtas, be laiko ribos, neribotas laikas",
    "timer-reset": "Laikmačio nunulinimas, nunulinti, pradėti iš naujo, chronometras",
    watch: "Rankinis laikrodis, išmanusis laikrodis, laikas, aksesuaras",
  },
};
