import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Miten {{name}} toimii",
  rowNote: "Rajat, nopeus ja muuta",
  title: "Miten {{name}} toimii",
  intro:
    "Hermes valitsee jokaiselle asetukselle hyvän arvon. Muuta asetusta vain, jos jotain tuntuu puuttuvan. Muutos tulee voimaan seuraavassa uudessa keskustelussa tai kun Hermes avaa tämän keskustelun uudelleen.",
  loadError: "Asetuksia ei voitu lukea. Tarkista, että Hermes on käynnissä, ja yritä uudelleen.",
  groups: {
    work: "Kuinka pitkään se työskentelee",
    summary: "Pitkien keskustelujen tiivistäminen",
    helpers: "Apurit",
    time: "Aikarajat",
    speed: "Nopeus",
    channels: "Viestisovelluksissa",
  },
  summaryNote: "Näiden muutokset tulevat voimaan seuraavasta viestistä alkaen.",
  helpersNote: "Apurit ovat Botin kopioita, jotka tekevät ison tehtävän osia samaan aikaan.",
  known: {
    maxTurns: "Vaiheita viestiä kohti",
    maxTurnsNote: "Jokainen työkalun käyttö on yksi vaihe. Botti pysähtyy, kun raja tulee vastaan.",
    runBudget: "Aikaa viestiä kohti",
    runBudgetNote: "Kun aika alkaa loppua, Bottia pyydetään viimeistelemään työnsä.",
    summarize: "Tiivistä pitkät keskustelut",
    summarizeNote:
      "Vanhemmat viestit tiivistetään, joten keskustelu ei koskaan kasva mallille liian pitkäksi.",
    summarizeAt: "Tiivistä, kun mallin muisti on",
    summarizeAtNote:
      "Jos mallin muisti on pieni, tiivistys alkaa vasta, kun muisti on vähintään 75 % täynnä.",
    helpersAtOnce: "Apureita samaan aikaan",
    helpersAtOnceNote: "Useampi apuri saa työn valmiiksi nopeammin mutta maksaa enemmän.",
    helperSteps: "Vaiheita apuria kohti",
    helperStepsNote: "Apuri pysähtyy, kun raja tulee vastaan.",
    questionWait: "Vastauksesi odottaminen",
    questionWaitNote:
      "Kun Botti kysyy sinulta jotain, se jatkaa tämän ajan kuluttua ilman vastaustasi.",
    helperIdle: "Jumiin jääneen apurin odottaminen",
    helperIdleNote: "Apuri pysäytetään, jos se ei edisty tässä ajassa.",
    fast: "Nopeat vastaukset",
    fastNote: "Vain osa malleista osaa vastata nopeammin, ja se maksaa yleensä enemmän.",
    streaming: "Näytä vastaus jo kirjoitettaessa",
    streamingNote:
      "Tulee voimaan, kun viestisovellusten yhteys käynnistyy uudelleen. Vain osa sovelluksista osaa näyttää tämän.",
    interim: "Kerro, mitä Botti tekee",
    interimNote:
      "Lyhyitä viestejä Botin työskennellessä, ennen lopullista vastausta. Koskee myös Novogentia.",
    footer: "Näytä lisätiedot vastausten alla",
    footerNote: "Rivi, josta näkee mallin ja sen, kuinka täynnä mallin muisti on.",
  },
  fast: {
    off: "Pois",
    fast: "Aina",
    auto: "Jokaisen vastauksen alku",
    cold: "Keskustelun ensimmäinen vastaus",
  },
  noLimit: "Ei rajaa",
  steps_one: "{{count}} vaihe",
  steps_other: "{{count}} vaihetta",
  helpers_one: "{{count}} apuri",
  helpers_other: "{{count}} apuria",
  full: "{{percent}} täynnä",
  standard: "Hermeksen oletus: {{value}}",
  reset: "Palauta oletus",
  resetNamed: "Palauta asetuksen ”{{setting}}” oletus",
  saved: "”{{setting}}” tallennettu.",
  applies: {
    now: "Muutos tulee voimaan seuraavasta viestistä alkaen.",
    nextSession:
      "Muutos tulee voimaan seuraavassa uudessa keskustelussa tai kun Hermes avaa tämän keskustelun uudelleen.",
    messagingRestart: "Muutos tulee voimaan, kun viestisovellusten yhteys käynnistyy uudelleen.",
  },
  undo: "Kumoa",
  undone: "Kumottu. Asetus on taas ennallaan.",
  failed: "Asetusta ei voitu tallentaa. Yritä uudelleen.",
  refused: "Hermes ei hyväksynyt tätä arvoa.",
  changes: "Muutoshistoria",
  advanced: {
    title: "Lisäasetukset",
    note: "Kaikki muut Hermeksen asetukset Hermeksen omin sanoin. Väärä arvo voi estää Bottia toimimasta.",
    search: "Hae kaikista asetuksista",
    none: "Mikään asetus ei vastaa hakua.",
    more_one: "Löytyi {{count}} tulos. Rajaa hakua lisäämällä sana.",
    more_other: "Löytyi {{count}} tulosta. Rajaa hakua lisäämällä sana.",
    failed: "Asetuksista ei voitu hakea. Yritä uudelleen.",
    elsewhere: "Toisella sivulla",
    locked: "Lukittu",
    secret: "Salainen",
    parts: "Useita arvoja",
    on: "Päällä",
    off: "Pois",
    empty: "Tyhjä",
    value: "Arvo",
    listHint: "Yksi kullekin riville.",
    anyHint: "Teksti, luku, true tai false. Jos et halua arvoa, jätä tyhjäksi.",
    notNumber: "Kirjoita luku.",
    save: "Tallenna",
    openPage: "Siirry sille sivulle",
    held: {
      action: "Tällä asetuksella on oma paikkansa Novogentissa, ja sitä muutetaan siellä.",
      secret:
        "Tässä on salasana tai avain, joten sitä ei koskaan näytetä. Salasanat lisätään Botin Salasanat-sivulla.",
      shape: "Asetus koostuu useasta arvosta, joten sitä ei voi muuttaa täällä.",
      bot: "Botti ei voi muuttaa tätä.",
    },
    guard: {
      approvals:
        "Tämä ratkaisee, mitä Botti suorittaa kysymättä. Siitä päätetään työtilan toimintaperiaatteissa.",
      allowedCommands:
        "Tässä luetellut komennot suoritetaan kysymättä. Voit lisätä komennon, kun vastaat Botin pyyntöön.",
      container:
        "Tämä päästäisi Botin komennot ulos suljetusta ympäristöstä, jossa ne suoritetaan.",
      suggestions: "Novogent ei näytä viestiehdotuksia, joten ne vain maksaisivat turhaan.",
      apiHost: "Novogent käyttää tätä Hermeksen osaa itse.",
      remoteAccess:
        "Tämä avaisi tietokoneelle toisen reitin. Asetusten kohdassa ”Etäkäyttö” päätetään, kuka pääsee sisään.",
      skillWords:
        "Novogent pitää tämän niin väljänä, että Botti tietää, milloin mitäkin taitoa käytetään.",
    },
  },
};
