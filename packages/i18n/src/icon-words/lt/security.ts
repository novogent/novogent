import type { Translated } from "../../translation";

export const security: Translated = {
  name: "Saugumas",
  icons: {
    "book-key": "Knyga su raktu, slapta, prieiga, slaptažodis, privatu",
    "book-lock": "Knyga su spyna, slapta, privatu, dienoraštis, apsaugota",
    "brick-wall-fire": "Plytų siena su liepsna, ugniasienė, užkarda, firewall, apsauga, židinys",
    "brick-wall-shield":
      "Plytų siena su skydu, ugniasienė, užkarda, firewall, antivirusinė, apsauga",
    cctv: "Stebėjimo kamera, apsaugos kamera, vaizdo stebėjimas, įrašymas, signalizacija",
    "cctv-off": "Perbraukta stebėjimo kamera, neįrašoma, stebėjimas išjungtas, apsauga",
    certificate: "Sertifikatas, diplomas, pažymėjimas, apdovanojimas, pasiekimas, baigimas",
    "door-closed": "Uždarytos durys, įėjimas, išėjimas, kambarys, namai",
    "door-closed-cog":
      "Durys su krumpliaračiu, išmanieji namai, prieiga, kambarys, automatizavimas",
    "door-closed-locked": "Užrakintos durys, saugumas, įeiti negalima, raktas, kambarys",
    "door-open": "Atidarytos durys, įėjimas, išėjimas, išeiti, sveiki atvykę",
    "earth-lock": "Žemės rutulys su spyna, VPN, saugus internetas, šifruotas ryšys, privatumas",
    "file-key": "Failas su raktu, šifruota, prieiga, saugumas, slaptas dokumentas",
    "file-lock": "Failas su spyna, slaptas dokumentas, apsaugota, šifruota, privatu",
    "fingerprint-pattern": "Piršto atspaudas, tapatybė, saugumas, prisijungimas, biometrija",
    "folder-key": "Aplankas su raktu, prieiga, slaptažodis, saugumas, slapta",
    "folder-lock": "Aplankas su spyna, slapta, privatu, apsaugota, šifruota",
    "globe-ban":
      "Gaublys su draudimo ženklu, užblokuota svetainė, prieiga uždrausta, filtras, nėra interneto",
    "globe-lock": "Gaublys su spyna, VPN, saugus internetas, privatumas, šifravimas",
    "hat-glasses": "Skrybėlė ir akiniai, inkognito, anonimas, seklys, šnipas, privatus naršymas",
    "id-card":
      "Asmens tapatybės kortelė, dokumentas, vairuotojo pažymėjimas, darbuotojo kortelė, narystė",
    "id-card-lanyard":
      "Kortelė ant kaklajuostės, darbuotojo pažymėjimas, vardo kortelė, leidimas, renginys",
    key: "Raktas, slaptažodis, spyna, prisijungimas, prieiga, namų raktas",
    "key-round": "Raktas apvalia galvute, slaptažodis, spyna, prieiga",
    "key-square": "Raktas kvadratine galvute, automobilio raktas, spyna, prieiga, nuoma",
    lock: "Spyna, saugumas, slapta, privatu, slaptažodis, užrakinta",
    "lock-keyhole": "Spyna su rakto skylute, saugumas, slapta, privatu, slaptažodis",
    "lock-keyhole-open": "Atrakinta spyna su rakto skylute, atrakinti, prieiga, laisva",
    "lock-open": "Atrakinta spyna, atrakinti, prieiga, vieša",
    "message-square-lock":
      "Kvadratinė žinutė su spyna, privatus pokalbis, asmeninė žinutė, šifruota",
    radar: "Radaras, skenavimas, aptikimas, sekimas, vieta",
    "rotate-ccw-key":
      "Raktas su rodykle ratu, pakeisti slaptažodį, atkurti prieigą, naujas raktas, saugumas",
    "scan-eye": "Akies nuskaitymas, tinklainė, tapatybės patikra, peržiūra",
    "scan-face": "Veido atpažinimas, tapatybės patikra, prisijungimas, biometrija, saugumas",
    shield: "Skydas, saugumas, draudimas, apsauga, antivirusinė",
    "shield-arrow-right-enter":
      "Skydas su įeinančia rodykle, saugus prisijungimas, apsaugota prieiga, užkarda",
    "shield-ban": "Skydas su draudimo ženklu, užblokuota, nėra apsaugos, saugumas",
    "shield-check": "Skydas su varnele, saugu, apsaugota, apdrausta, garantija",
    "shield-cog": "Skydas su krumpliaračiu, saugumo nustatymai, apsauga, valdymas",
    "shield-cog-corner": "Skydas su krumpliaračiu kampe, saugumo nustatymai, apsauga, valdymas",
    "shield-ellipsis": "Skydas su daugtaškiu, saugumo patikra, tikrinama, laukiama",
    "shield-half": "Perpus padalytas skydas, herbas, komanda, klubas, mokyklos emblema",
    "shield-house": "Skydas su namu, būsto draudimas, namų apsauga, signalizacija",
    "shield-keyhole": "Skydas su rakto skylute, saugumas, slaptažodis, prieiga, privatumas",
    "shield-lock": "Skydas su spyna, duomenų apsauga, šifravimas, saugus prisijungimas, privatumas",
    "shield-minus": "Skydas su minusu, pašalinti apsaugą, mažiau saugumo, nutraukti draudimą",
    "shield-off": "Perbrauktas skydas, neapsaugota, nesaugu, neapdrausta",
    "shield-question-mark": "Skydas su klaustuku, saugos klausimas, nežinoma rizika, įtartina",
    "shield-user": "Skydas su žmogumi, administratorius, paskyros saugumas, apsaugos darbuotojas",
    "shield-x": "Skydas su kryžiuku, nesaugu, grėsmė, apsauga neveikia",
    shredder:
      "Dokumentų naikiklis, popieriaus smulkintuvas, slaptas dokumentas, biuras, sunaikinti",
    "square-asterisk": "Žvaigždutės ženklas kvadrate, slaptažodis, privalomas laukas, slapta",
    "user-key": "Žmogus su raktu, teisės, vaidmuo, prisijungimas, prieiga",
    "user-lock": "Žmogus su spyna, užrakinta paskyra, privatus profilis, užblokuota paskyra",
    "user-round-key": "Žmogaus siluetas su raktu, teisės, vaidmuo, prisijungimas, prieiga",
    "user-round-shield":
      "Žmogaus siluetas su skydu, administratorius, apsaugos darbuotojas, paskyros saugumas",
    waypoints: "Tarpiniai taškai, maršrutas, stotelės, ryšys, VPN, kelias",
    "wifi-lock": "Wi-Fi su spyna, apsaugotas tinklas, Wi-Fi slaptažodis, svečių tinklas",
  },
};
