import type { Translated } from "../../translation";

export const layout: Translated = {
  name: "Raspored na stranici",
  icons: {
    "align-center-horizontal":
      "Centriranje na vodoravnoj osi, centriraj, poravnanje, sredina, raspored",
    "align-center-vertical":
      "Centriranje na uspravnoj osi, centriraj, poravnanje, sredina, raspored",
    "align-end-horizontal": "Poravnanje po donjem rubu, poravnaj, dolje, raspored",
    "align-end-vertical": "Poravnanje po desnom rubu, poravnaj, desno, raspored",
    "align-horizontal-distribute-center":
      "Vodoravno raspoređivanje po sredini, rasporedi, poravnanje, jednak razmak",
    "align-horizontal-distribute-end":
      "Vodoravno raspoređivanje po desnom rubu, rasporedi, poravnanje, jednak razmak",
    "align-horizontal-distribute-start":
      "Vodoravno raspoređivanje po lijevom rubu, rasporedi, poravnanje, jednak razmak",
    "align-horizontal-justify-center":
      "Vodoravno zbijeno u sredini, okupi, poravnanje, centriranje, raspored",
    "align-horizontal-justify-end":
      "Vodoravno zbijeno desno, okupi, poravnanje, uz desni rub, raspored",
    "align-horizontal-justify-start":
      "Vodoravno zbijeno lijevo, okupi, poravnanje, uz lijevi rub, raspored",
    "align-horizontal-space-around": "Vodoravno s razmakom sa strana, poravnanje, raspored",
    "align-horizontal-space-between": "Vodoravno s razmakom u sredini, poravnanje, raspored",
    "align-start-horizontal": "Poravnanje po gornjem rubu, poravnaj, gore, raspored",
    "align-start-vertical": "Poravnanje po lijevom rubu, poravnaj, lijevo, raspored",
    "align-vertical-distribute-center":
      "Uspravno raspoređivanje po sredini, rasporedi, poravnanje, jednak razmak",
    "align-vertical-distribute-end":
      "Uspravno raspoređivanje po donjem rubu, rasporedi, poravnanje, jednak razmak",
    "align-vertical-distribute-start":
      "Uspravno raspoređivanje po gornjem rubu, rasporedi, poravnanje, jednak razmak",
    "align-vertical-justify-center":
      "Uspravno zbijeno u sredini, okupi, poravnanje, centriranje, raspored",
    "align-vertical-justify-end":
      "Uspravno zbijeno dolje, okupi, poravnanje, uz donji rub, raspored",
    "align-vertical-justify-start":
      "Uspravno zbijeno gore, okupi, poravnanje, uz gornji rub, raspored",
    "align-vertical-space-around": "Uspravno s razmakom iznad i ispod, poravnanje, raspored",
    "align-vertical-space-between": "Uspravno s razmakom u sredini, poravnanje, raspored",
    "app-window": "Prozor aplikacije, program, softver, ekran, interfejs",
    "app-window-mac": "Prozor aplikacije na Macu, program, radna površina, macOS, ekran",
    "app-window-mac-minus": "Prozor na Macu s minusom, zatvori, ukloni program, smanji",
    "app-window-mac-plus":
      "Prozor na Macu s plusom, novi prozor, otvori program, instaliraj, kartica",
    "app-window-mac-x": "Prozor na Macu s križićem, zatvori, izbriši program, pad programa, izlaz",
    blocks: "Blokovi, dodatak, integracija, igračke, djeca, kockice, modul",
    "circle-ellipsis": "Tri tačke u krugu, više, meni, opcije, čeka",
    "circle-list": "Lista u krugu, meni, stavke, prikaz",
    dock: "Traka s aplikacijama, dock, radna površina, prečice, Mac",
    ellipsis: "Tri tačke, više, meni, ostalo, opcije",
    "ellipsis-vertical": "Tri uspravne tačke, više, meni, opcije",
    expand: "Četiri strelice prema van, raširi, uvećaj, cijeli ekran, proširi",
    funnel: "Lijevak, filter, filtriraj, prodajni lijevak, izdvoji",
    "funnel-plus": "Lijevak s plusom, dodaj filter, filtriraj, novi filter",
    "funnel-x": "Lijevak s križićem, očisti filter, ukloni filter, otkaži",
    "grid-2x2-check": "Mreža 2x2 s kvačicom, tabela, podaci, u redu",
    "grid-2x2-plus": "Mreža 2x2 s plusom, tabela, nova ćelija, podaci",
    "grid-2x2-x": "Mreža 2x2 s križićem, tabela, izbriši, podaci",
    grip: "Ručica za prevlačenje, prevuci, pomjeri, tačkice",
    "grip-horizontal": "Vodoravna ručica, prevuci, pomjeri, tačkice",
    "grip-vertical": "Uspravna ručica, prevuci, pomjeri, tačkice",
    "layout-panel-top": "Raspored s panelom gore, izgled stranice, odjeljak, web stranica",
    "layout-template": "Predložak stranice, raspored, web stranica, odjeljak",
    "list-filter": "Filter liste, filtriraj, poredaj, izdvoji",
    "list-filter-plus": "Filter liste s plusom, filtriraj, novi filter, izdvoji",
    "list-sort-ascending":
      "Lista rastućim redoslijedom, poredaj, od najmanjeg do najvećeg, sortiranje",
    "list-sort-descending":
      "Lista opadajućim redoslijedom, poredaj, od najvećeg do najmanjeg, sortiranje",
    menu: "Meni, izbornik, opcije, tri crte, navigacija",
    "panel-bottom": "Donji panel, ladica, raspored, prozor",
    "panel-bottom-close": "Zatvaranje donjeg panela, zatvori, sakrij, raspored, ladica",
    "panel-bottom-dashed": "Isprekidan donji panel, raspored, vodilica, margina",
    "panel-bottom-open": "Otvaranje donjeg panela, otvori, prikaži, raspored, ladica",
    "panel-left": "Lijevi panel, bočna traka, raspored, meni",
    "panel-left-close": "Zatvaranje lijevog panela, zatvori, sakrij bočnu traku, raspored, meni",
    "panel-left-dashed": "Isprekidan lijevi panel, bočna traka, raspored, vodilica",
    "panel-left-open": "Otvaranje lijevog panela, otvori, prikaži bočnu traku, raspored, meni",
    "panel-left-right-dashed":
      "Isprekidani bočni paneli, bočna traka, raspored, vodilica, lijevo i desno",
    "panel-right": "Desni panel, bočna traka, raspored, detalji",
    "panel-right-close": "Zatvaranje desnog panela, zatvori, sakrij bočnu traku, raspored",
    "panel-right-dashed": "Isprekidan desni panel, bočna traka, raspored, vodilica",
    "panel-right-open": "Otvaranje desnog panela, otvori, prikaži bočnu traku, raspored",
    "panel-top": "Gornji panel, traka s menijem, raspored, preglednik",
    "panel-top-bottom-dashed": "Isprekidani gornji i donji panel, raspored, vodilica, margina",
    "panel-top-close": "Zatvaranje gornjeg panela, zatvori, sakrij traku s menijem, raspored",
    "panel-top-dashed": "Isprekidan gornji panel, traka s menijem, raspored, vodilica",
    "panel-top-open": "Otvaranje gornjeg panela, otvori, prikaži traku s menijem, raspored",
    "panels-left-bottom": "Lijevi i donji panel, raspored, bočna traka, prozor",
    "panels-right-bottom": "Desni i donji panel, raspored, bočna traka, prozor",
    "separator-horizontal": "Vodoravni razdjelnik, podjela, linija, razdvoji",
    "separator-vertical": "Uspravni razdjelnik, podjela, linija, razdvoji",
    shrink: "Četiri strelice prema unutra, skupi, umanji, prema sredini, izađi iz cijelog ekrana",
    "square-list": "Lista u kvadratu, meni, stavke, prikaz",
    "square-menu": "Meni u kvadratu, opcije, tri crte, navigacija",
    "square-square": "Kvadrat u kvadratu, jedno u drugom, plutajući prozor, oblik",
    "square-text": "Tekst u kvadratu, bilješka, pisanje, članak, sadržaj",
    "square-text-align-bottom-center": "Tekst dolje u sredini, poravnanje, okvir za tekst, ćelija",
    "square-text-align-bottom-left": "Tekst dolje lijevo, poravnanje, okvir za tekst, ćelija",
    "square-text-align-bottom-right": "Tekst dolje desno, poravnanje, okvir za tekst, ćelija",
    "square-text-align-middle-center": "Tekst tačno u sredini, poravnanje, okvir za tekst, ćelija",
    "square-text-align-middle-left": "Tekst lijevo u sredini, poravnanje, okvir za tekst, ćelija",
    "square-text-align-middle-right": "Tekst desno u sredini, poravnanje, okvir za tekst, ćelija",
    "square-text-align-top-center": "Tekst gore u sredini, poravnanje, okvir za tekst, ćelija",
    "square-text-align-top-left": "Tekst gore lijevo, poravnanje, okvir za tekst, ćelija",
    "square-text-align-top-right": "Tekst gore desno, poravnanje, okvir za tekst, ćelija",
    "stretch-horizontal": "Vodoravno razvlačenje, razvuci, proširi, popuni, raspored",
    "stretch-vertical": "Uspravno razvlačenje, razvuci, produži, popuni, raspored",
    "text-cursor-input": "Polje za unos teksta, okvir za tekst, obrazac, preimenuj",
    "toggle-left": "Isključen prekidač, isključi, onemogućeno, postavka",
    "toggle-right": "Uključen prekidač, uključi, omogućeno, postavka",
  },
};
