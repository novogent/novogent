import type { Translated } from "../../translation";

export const time: Translated = {
  name: "Aika ja kalenteri",
  icons: {
    calendar: "Kalenteri, päivämäärä, päivä, kuukausi, tapahtuma, ajanvaraus",
    "calendar-1": "Kalenteri ja numero yksi, ensimmäinen päivä, tänään, kerran, yksi päivä",
    "calendar-arrow-down":
      "Kalenteri ja alas osoittava nuoli, lataa kalenteri, lajittele, päivämäärä",
    "calendar-arrow-left":
      "Kalenteri ja vasemmalle osoittava nuoli, aikaista, edellinen, mennyt, siirrä",
    "calendar-arrow-right":
      "Kalenteri ja oikealle osoittava nuoli, lykkää, seuraava, tuleva, siirrä",
    "calendar-arrow-up":
      "Kalenteri ja ylös osoittava nuoli, lähetä kalenteri, lajittele, päivämäärä",
    "calendar-check": "Kalenteri ja valintamerkki, aika varattu, sovittu, aikataulutettu, tänään",
    "calendar-check-2":
      "Kalenteri ja valintamerkki kulmassa, aika varattu, sovittu, aikataulutettu",
    "calendar-chevrons-left":
      "Kalenteri ja nuolenkärjet vasemmalle, nuoli, taaksepäin, edellinen kuukausi, mennyt",
    "calendar-chevrons-right":
      "Kalenteri ja nuolenkärjet oikealle, nuoli, eteenpäin, seuraava kuukausi, tuleva",
    "calendar-clock": "Kalenteri ja kello, tapaaminen, ajastus, määräaika, aikataulu",
    "calendar-cog":
      "Kalenteri ja hammasratas, kalenterin asetukset, muokkaa tapahtumaa, suunnittelu",
    "calendar-days": "Kalenteri ja päivät, viikko, viikkosuunnitelma, päivyri, kuukausi",
    "calendar-fold": "Kalenteri ja taitettu kulma, päivämäärä, seinäkalenteri, päivyri",
    "calendar-heart": "Kalenteri ja sydän, vuosipäivä, ystävänpäivä, häät, merkkipäivä",
    "calendar-minus": "Kalenteri ja miinusmerkki, poista kalenterista, poista tapahtuma, peru aika",
    "calendar-minus-2":
      "Kalenteri ja miinusmerkki keskellä, poista tapahtuma, poista päivä, varaus",
    "calendar-off": "Yliviivattu kalenteri, loma, vapaa, ei tapahtumia, ei saatavilla",
    "calendar-plus": "Kalenteri ja plusmerkki, lisää kalenteriin, uusi tapahtuma, varaa aika",
    "calendar-plus-2": "Kalenteri ja plusmerkki keskellä, uusi tapahtuma, varaa aika, lisää päivä",
    "calendar-range": "Kalenteri ja ajanjakso, aikaväli, jakso, viikko, loma, kesto",
    "calendar-rss": "Kalenterisyöte, tilaa kalenteri, tapahtumavirta, RSS, seuraa",
    "calendar-search": "Kalenteri ja suurennuslasi, etsi tapahtuma, hae päivää, vapaa aika",
    "calendar-sync": "Kalenterin synkronointi, synkronoi, toistuva, päivitä, varmuuskopio",
    "calendar-x": "Kalenteri ja rasti, peruttu, varattu päivä, tapahtuman peruutus",
    "calendar-x-2": "Kalenteri ja rasti kulmassa, peruttu, tapahtuman peruutus, varaus poistettu",
    calendars: "Kalenterit, päivämäärät, tapahtumat, kuukaudet, vuodet",
    "clipboard-clock": "Leikepöytä ja kello, tuntikirjaus, työaika, tuntilista, loki, ajanvaraus",
    clock: "Kello, aika, kellonaika, tunti, kesto, seinäkello",
    "clock-1": "Kello yksi, aika, kellonaika, 1.00, 13.00",
    "clock-10": "Kello kymmenen, aika, kellonaika, 10.00, 22.00",
    "clock-11": "Kello yksitoista, aika, kellonaika, 11.00, 23.00",
    "clock-12": "Kello kaksitoista, keskipäivä, keskiyö, 12.00, kellonaika",
    "clock-2": "Kello kaksi, aika, kellonaika, 2.00, 14.00",
    "clock-3": "Kello kolme, aika, kellonaika, 3.00, 15.00",
    "clock-4": "Kello neljä, aika, kellonaika, 4.00, 16.00",
    "clock-5": "Kello viisi, aika, kellonaika, 5.00, 17.00",
    "clock-6": "Kello kuusi, aika, kellonaika, 6.00, 18.00",
    "clock-7": "Kello seitsemän, aika, kellonaika, 7.00, 19.00",
    "clock-8": "Kello kahdeksan, aika, kellonaika, 8.00, 20.00",
    "clock-9": "Kello yhdeksän, aika, kellonaika, 9.00, 21.00",
    "clock-arrow-down": "Kello ja alas osoittava nuoli, aika, lyhennä aikaa, lajittele",
    "clock-arrow-left": "Kello ja vasemmalle osoittava nuoli, aikaista, edellinen aika, taaksepäin",
    "clock-arrow-right": "Kello ja oikealle osoittava nuoli, lykkää, seuraava aika, eteenpäin",
    "clock-arrow-up": "Kello ja ylös osoittava nuoli, aika, pidennä aikaa, lajittele",
    "clock-check": "Kello ja valintamerkki, ajoissa, aika täynnä, valmis",
    "clock-exclamation-point": "Kello ja huutomerkki, myöhässä, kiire, aikavaroitus, viime hetki",
    "clock-fading": "Häipyvä kello, odotus, aika kuluu, kulunut aika",
    "clock-plus": "Kello ja plusmerkki, lisäaika, lisää aikaa, ylityö",
    "clock-x": "Kello ja rasti, vanhentunut, aikakatkaisu, aika loppui, myöhästynyt",
    "file-clock": "Tiedosto ja kello, historia, odottava asiakirja, loki, määräaikainen",
    "folder-clock": "Kansio ja kello, historia, odottava, viimeisimmät tiedostot",
    hourglass: "Tiimalasi, odota, aika, kesto, ladataan",
    "hourglass-cog": "Tiimalasi ja hammasratas, lähtölaskenta, aika-asetus, käsitellään",
    "list-clock": "Lista ja kello, luettelo, historia, loki, viimeisimmät tapahtumat, ohjelma",
    metronome: "Metronomi, tempo, rytmi, tahti, musiikki, harjoittelu",
    "rotate-ccw-clock":
      "Kello ja nuoli vastapäivään, historia, versiohistoria, palauta, edellinen, viimeisimmät",
    "rotate-cw-clock": "Kello ja nuoli myötäpäivään, päivitä, uusi, synkronoi, versio, aika",
    "rotate-cw-fading-clock":
      "Kello ja häipyvä nuoli myötäpäivään, odottaa, ladataan, kesto, tauko",
    timeline: "Aikajana, historia, vaiheet, tapahtumat, kehitys",
    timer: "Ajastin, sekuntikello, ajanotto, lähtölaskenta, kesto",
    "timer-off": "Yliviivattu ajastin, ajastin pois, ei aikarajaa, sekuntikello",
    "timer-reset": "Ajastimen nollaus, nollaa, aloita alusta, sekuntikello, uusi aika",
    watch: "Rannekello, kello, älykello, aika, asuste",
  },
};
