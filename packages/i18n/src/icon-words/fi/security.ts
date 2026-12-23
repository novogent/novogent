import type { Translated } from "../../translation";

export const security: Translated = {
  name: "Turvallisuus",
  icons: {
    "book-key": "Kirja ja avain, salainen, käyttöoikeus, salasana, yksityinen",
    "book-lock": "Kirja ja lukko, salainen, yksityinen, päiväkirja, suojattu",
    "brick-wall-fire": "Tiilimuuri ja liekki, palomuuri, tietoturva, suojaus, takka",
    "brick-wall-shield": "Tiilimuuri ja kilpi, palomuuri, virustorjunta, tietoturva, suojaus",
    cctv: "Valvontakamera, turvakamera, kameravalvonta, tallennus, hälytin",
    "cctv-off": "Yliviivattu valvontakamera, ei tallennusta, valvonta pois, kameravalvonta",
    certificate: "Todistus, diplomi, sertifikaatti, palkinto, saavutus, valmistuminen",
    "door-closed": "Suljettu ovi, sisäänkäynti, uloskäynti, huone, koti",
    "door-closed-cog": "Ovi ja hammasratas, kulunvalvonta, älykoti, huone, automaatio",
    "door-closed-locked": "Lukittu ovi, turvallisuus, pääsy kielletty, avain, huone",
    "door-open": "Avoin ovi, sisäänkäynti, uloskäynti, poistu, tervetuloa",
    "earth-lock": "Maapallo ja lukko, vpn, turvallinen verkko, salattu yhteys, yksityisyys",
    "file-key": "Tiedosto ja avain, salattu, käyttöoikeus, tietoturva, salainen asiakirja",
    "file-lock": "Tiedosto ja lukko, salainen asiakirja, suojattu, salattu, yksityinen",
    "fingerprint-pattern":
      "Sormenjälki, henkilöllisyys, tunnistautuminen, kirjautuminen, biometrinen",
    "folder-key": "Kansio ja avain, käyttöoikeus, salasana, tietoturva, salainen",
    "folder-lock": "Kansio ja lukko, salainen, yksityinen, suojattu, salattu",
    "globe-ban": "Karttapallo ja kieltomerkki, sivuston esto, estetty, suodatin, ei internetiä",
    "globe-lock": "Karttapallo ja lukko, vpn, turvallinen verkko, yksityisyys, salaus",
    "hat-glasses":
      "Hattu ja silmälasit, incognito, anonyymi, salapoliisi, yksityinen selaus, valepuku",
    "id-card": "Henkilökortti, ajokortti, kulkukortti, jäsenkortti, henkilöllisyys",
    "id-card-lanyard": "Henkilökortti kaulanauhassa, kulkulupa, nimikyltti, työntekijä, tapahtuma",
    key: "Avain, salasana, lukko, kirjautuminen, pääsy, kotiavain",
    "key-round": "Pyöreä avain, salasana, tunnussana, lukko, pääsy",
    "key-square": "Kulmikas avain, auton avain, lukko, pääsy, vuokraus",
    lock: "Lukko, turvallisuus, salainen, yksityinen, salasana, riippulukko",
    "lock-keyhole": "Lukko ja avaimenreikä, turvallisuus, salainen, yksityinen, salasana",
    "lock-keyhole-open": "Avoin lukko ja avaimenreikä, avaa lukitus, pääsy, vapaa",
    "lock-open": "Avoin lukko, avaa lukitus, pääsy, julkinen",
    "message-square-lock":
      "Kulmikas puhekupla ja lukko, yksityinen keskustelu, salainen viesti, salattu",
    radar: "Tutka, skannaus, havaitseminen, seuranta, sijainti",
    "rotate-ccw-key":
      "Avain ja nuoli vastapäivään, vaihda salasana, palauta salasana, uusi avain, tietoturva",
    "scan-eye":
      "Silmä skannauskehyksessä, iiristunnistus, verkkokalvo, tunnistautuminen, esikatselu",
    "scan-face":
      "Kasvot skannauskehyksessä, kasvojentunnistus, tunnistautuminen, kirjautuminen, biometrinen",
    shield: "Kilpi, turvallisuus, vakuutus, suojaus, virustorjunta",
    "shield-arrow-right-enter":
      "Kilpi ja sisään osoittava nuoli, suojattu kirjautuminen, suojattu pääsy, palomuuri",
    "shield-ban": "Kilpi ja kieltomerkki, estetty, ei suojausta, tietoturva",
    "shield-check": "Kilpi ja valintamerkki, turvallinen, suojattu, vakuutettu, takuu",
    "shield-cog": "Kilpi ja hammasratas, suojausasetukset, tietoturva, hallinta",
    "shield-cog-corner": "Kilpi ja hammasratas kulmassa, suojausasetukset, tietoturva, hallinta",
    "shield-ellipsis": "Kilpi ja kolme pistettä, tietoturvatarkistus, suojaus käynnissä, odottaa",
    "shield-half": "Puolikas kilpi, vaakuna, tunnus, joukkue, seura, koulu",
    "shield-house": "Kilpi ja talo, kotivakuutus, kodin turvallisuus, hälytin, kiinteistö",
    "shield-keyhole": "Kilpi ja avaimenreikä, tietoturva, salasana, pääsy, yksityisyys",
    "shield-lock": "Kilpi ja lukko, tietosuoja, salaus, turvallinen kirjautuminen, yksityisyys",
    "shield-minus": "Kilpi ja miinusmerkki, poista suojaus, vähennä suojausta, peru vakuutus",
    "shield-off": "Yliviivattu kilpi, suojaamaton, ei suojausta, vakuuttamaton",
    "shield-question-mark": "Kilpi ja kysymysmerkki, turvakysymys, tuntematon riski, epäilyttävä",
    "shield-user": "Kilpi ja käyttäjä, ylläpitäjä, tilin suojaus, vartija",
    "shield-x": "Kilpi ja rasti, turvaton, uhka, suojaus epäonnistui",
    shredder: "Paperisilppuri, silppuri, tietosuojajäte, salainen asiakirja, toimisto, tuhoa",
    "square-asterisk": "Asteriski neliössä, tähtimerkki, salasana, pakollinen kenttä, salainen",
    "user-key": "Käyttäjä ja avain, käyttöoikeus, rooli, kirjautuminen, pääsy",
    "user-lock": "Käyttäjä ja lukko, lukittu tili, yksityinen profiili, estetty tili",
    "user-round-key":
      "Pyöreä käyttäjäkuva ja avain, käyttäjä, käyttöoikeus, rooli, kirjautuminen, pääsy",
    "user-round-shield":
      "Pyöreä käyttäjäkuva ja kilpi, käyttäjä, ylläpitäjä, vartija, tilin suojaus",
    waypoints: "Reittipisteet, reitti, pysäkki, yhteys, vpn, välityspalvelin",
    "wifi-lock": "Wifi ja lukko, suojattu verkko, wifi-salasana, vierasverkko",
  },
};
