import type { Translated } from "../../translation";

export const security: Translated = {
  name: "Biztonság",
  icons: {
    "book-key": "Könyv kulccsal, titkos, hozzáférés, jelszó, privát",
    "book-lock": "Könyv lakattal, titkos napló, privát, védett, zárolt",
    "brick-wall-fire": "Téglafal lánggal, tűzfal, firewall, védelem, kandalló",
    "brick-wall-shield": "Téglafal pajzzsal, tűzfal, vírusirtó, védelem, hálózatbiztonság",
    cctv: "Biztonsági kamera, térfigyelő kamera, megfigyelés, felvétel, riasztó",
    "cctv-off": "Áthúzott biztonsági kamera, nincs felvétel, megfigyelés kikapcsolva, kamera ki",
    certificate: "Tanúsítvány, oklevél, bizonyítvány, diploma, elismerés, hitelesítés, SSL",
    "door-closed": "Csukott ajtó, zárt ajtó, bejárat, kijárat, szoba, otthon",
    "door-closed-cog": "Csukott ajtó fogaskerékkel, okosotthon, beléptetés, szoba, automatizálás",
    "door-closed-locked": "Bezárt ajtó, kulcsra zárva, tilos belépni, biztonság, szoba",
    "door-open": "Nyitott ajtó, bejárat, kijárat, kilépés, távozás, vendégvárás",
    "earth-lock": "Föld lakattal, VPN, biztonságos internet, titkosított kapcsolat, adatvédelem",
    "file-key": "Fájl kulccsal, titkosított, hozzáférés, biztonság, bizalmas dokumentum",
    "file-lock": "Fájl lakattal, bizalmas dokumentum, védett, titkosított, privát",
    "fingerprint-pattern": "Ujjlenyomat, azonosítás, biometrikus, bejelentkezés, hitelesítés",
    "folder-key": "Mappa kulccsal, hozzáférés, jelszó, biztonság, titkos",
    "folder-lock": "Mappa lakattal, titkos, privát, védett, titkosított",
    "globe-ban":
      "Földgömb tiltójellel, letiltott webhely, területi korlátozás, tartalomszűrés, nincs internet",
    "globe-lock": "Földgömb lakattal, VPN, biztonságos internet, adatvédelem, titkosítás",
    "hat-glasses": "Kalap és szemüveg, inkognitó, névtelen, nyomozó, kém, privát böngészés, álca",
    "id-card":
      "Személyi igazolvány, igazolvány, jogosítvány, belépőkártya, tagsági kártya, azonosítás",
    "id-card-lanyard":
      "Nyakba akasztós kártya, kitűző, dolgozó, belépőkártya, rendezvény, névkártya",
    key: "Kulcs, jelszó, zár, bejelentkezés, hozzáférés, lakáskulcs",
    "key-round": "Kerek fejű kulcs, jelszó, zár, hozzáférés, API-kulcs",
    "key-square": "Szögletes fejű kulcs, autókulcs, slusszkulcs, zár, bérlés",
    lock: "Lakat, zár, biztonság, titkos, privát, zárolt",
    "lock-keyhole": "Lakat kulcslyukkal, zár, biztonság, titkos, jelszó",
    "lock-keyhole-open": "Nyitott lakat kulcslyukkal, feloldás, hozzáférés, kinyitás",
    "lock-open": "Nyitott lakat, feloldás, hozzáférés, nyilvános, kinyitás",
    "message-square-lock":
      "Szögletes üzenetbuborék lakattal, titkos csevegés, privát üzenet, titkosított",
    radar: "Radar, letapogatás, észlelés, követés, helymeghatározás, szonár",
    "rotate-ccw-key": "Kulcs körbeforduló nyíllal, jelszó visszaállítása, jelszócsere, új kulcs",
    "scan-eye": "Szem beolvasása, retina, azonosítás, íriszszkenner, előnézet",
    "scan-face": "Arcfelismerés, Face ID, azonosítás, bejelentkezés, biometrikus, arc beolvasása",
    shield: "Pajzs, biztonság, védelem, biztosítás, vírusirtó, címer",
    "shield-arrow-right-enter":
      "Pajzs befelé mutató nyíllal, biztonságos bejelentkezés, védett hozzáférés, tűzfal",
    "shield-ban": "Pajzs tiltójellel, letiltva, védelem nélkül, biztonság",
    "shield-check": "Pajzs pipával, biztonságos, védett, ellenőrzött, garancia, biztosított",
    "shield-cog": "Pajzs fogaskerékkel, biztonsági beállítások, védelem, felügyelet",
    "shield-cog-corner": "Pajzs fogaskerékkel a sarkában, biztonsági beállítások, védelem, kezelés",
    "shield-ellipsis": "Pajzs három ponttal, biztonsági ellenőrzés, védelem folyamatban, várakozás",
    "shield-half": "Félig színezett pajzs, címer, csapat, klub, iskola, jelvény",
    "shield-house": "Pajzs házzal, lakásbiztosítás, otthonvédelem, riasztó, ingatlan",
    "shield-keyhole": "Pajzs kulcslyukkal, biztonság, jelszó, hozzáférés, adatvédelem",
    "shield-lock":
      "Pajzs lakattal, adatvédelem, titkosítás, biztonságos bejelentkezés, kétlépcsős azonosítás",
    "shield-minus":
      "Pajzs mínuszjellel, védelem kikapcsolása, gyengébb védelem, biztosítás felmondása",
    "shield-off": "Áthúzott pajzs, védtelen, nem biztonságos, sebezhető, biztosítás nélkül",
    "shield-question-mark": "Pajzs kérdőjellel, biztonsági kérdés, ismeretlen kockázat, gyanús",
    "shield-user": "Pajzs emberrel, rendszergazda, fiókbiztonság, biztonsági őr, admin",
    "shield-x": "Pajzs X-szel, nem biztonságos, fenyegetés, feltört, hiba",
    shredder: "Iratmegsemmisítő, bizalmas irat, iroda, papír, megsemmisítés",
    "square-asterisk":
      "Csillagjel négyzetben, jelszó, kötelező mező, titkos, helyettesítő karakter",
    "user-key": "Ember kulccsal, jogosultság, szerepkör, bejelentkezés, hozzáférés",
    "user-lock": "Ember lakattal, zárolt fiók, privát profil, letiltott fiók",
    "user-round-key": "Sziluett kulccsal, jogosultság, szerepkör, bejelentkezés, hozzáférés",
    "user-round-shield":
      "Sziluett pajzzsal, rendszergazda, biztonsági őr, fiókbiztonság, adatvédelem",
    waypoints: "Útpontok, útvonal, megálló, kapcsolat, VPN, állomás",
    "wifi-lock": "Wifi lakattal, jelszavas hálózat, wifijelszó, vendéghálózat",
  },
};
