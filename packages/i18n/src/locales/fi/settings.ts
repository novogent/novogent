import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Asetukset",
  loadError:
    "Palvelimeen ei saada yhteyttä juuri nyt. Tarkista, että se on käynnissä, ja yritä uudelleen.",
  hermesOffline:
    "Hermekseen ei saada yhteyttä juuri nyt. Tarkista, että se on käynnissä, ja yritä uudelleen.",
  repair: {
    intro:
      "Korjaus etsii Hermeksen uudelleen, päivittää sen yhdyskäytäväpalvelun ja tarkistaa yhteyden. Työtilan tiedot säilyvät ennallaan.",
    start: "Korjaa yhteys",
    running: "Korjataan…",
    reason: "Hermeksen viesti",
    done: "Korjattu. Novogent saa taas yhteyden Hermekseen.",
    restarting: "Korjattu. Novogent käynnistyy uudelleen ja ottaa korjauksen käyttöön…",
    notDone: "Novogent ei vieläkään saa yhteyttä Hermekseen. Syy näkyy yllä viimeisissä vaiheissa.",
    failed: "Korjaus jäi kesken. Yritä uudelleen.",
    notInstalled: "Tätä palvelinta ei ole asennettu niin, että Novogent voisi korjata sen.",
  },
  readOnly: "Vain Novogentin asentaja voi muuttaa tätä.",
  mainBot: {
    fallback: "Pääbottisi",
  },
  sections: {
    label: "Asetusten osiot",
    setup: "Käyttöönotto",
    account: "Tili",
    company: "Työtila",
    models: "Mallit",
    notifications: "Ilmoitukset",
    security: "Tietoturva",
    remoteAccess: "Etäkäyttö",
    backups: "Varmuuskopiointi",
    memory: "Muisti",
    server: "Palvelin",
    about: "Tietoja",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Työtila ja Botit",
    access: "Pääsy ja tietoturva",
    services_one: "{{count}} palvelu",
    services_other: "{{count}} palvelua",
    quiet: "Hiljaista {{start}}–{{end}}",
    devices_one: "{{count}} laite",
    devices_other: "{{count}} laitetta",
    version: "Versio {{version}}",
    serverHealthy: "Toimii hyvin",
    serverDegraded: "Vaatii huomiota",
    serverUnreachable: "Ei yhteyttä Hermekseen",
  },
  account: {
    title: "Tili",
    intro: "Nimesi ja kuvasi näkyvät tämän työtilan ihmisille.",
  },
  company: {
    title: "Työtila",
    intro: "Nimi, väri ja logo näkyvät samanlaisina kaikille tässä työtilassa.",
    name: "Nimi",
    nameHint: "Näkyy työtilan kuvakkeen vieressä, valikoissa ja Työtila-sivulla.",
    nameFailed: "Nimi ei tallentunut. Yritä uudelleen.",
    saveName: "Tallenna nimi",
    timeZone: "Aikavyöhyke",
    timeZoneNote:
      "Uudet rutiinit ja viikkoraportit noudattavat tätä aikaa. Nykyiset rutiinit pysyvät omassa ajassaan.",
    timeZoneFailed: "Aikavyöhyke ei tallentunut. Yritä uudelleen.",
    contents: "Tässä työtilassa",
    teams: "Tiimit",
    budget: "Budjetti",
    monthlyLimit: "Kuukausiraja",
    noLimit: "Ei rajaa",
    spent: "Kulut tässä kuussa",
    spentShare: "{{spent}} · {{share}} %",
  },
  rows: {
    models: "Mallit",
    modelsNone: "Ei vielä malleja",
    bots: "Botit",
    people: "Ihmiset",
    transfer: "Siirto ja luovutus",
    server: "Palvelin",
    remoteAccess: "Etäkäyttö",
    backups: "Varmuuskopiointi",
    backupsOn: "Käytössä",
    backupsOff: "Pois käytöstä",
    security: "Kirjautuminen ja tietoturva",
    changes: "Muutoshistoria",
    about: "Tietoja",
  },
  chat: {
    title: "Keskustelu",
    steps: "Näytä vaiheet, kun Botti työskentelee",
    stepsNote:
      "Kun tämä on pois päältä, näkyvissä on vain viimeisin vaihe. Kaikki tulevat näkyviin napauttamalla.",
    lookout: "Näytä sivuhuomautuksia, kun Botti työskentelee",
    lookoutNote:
      "Kun Botti on tehnyt sinulle pidemmän työn, se vilkaisee keskustelun läpi ja voi nostaa esiin yhden asian, jonka ohittaminen harmittaisi. Tähän käytetään Botin omaa mallia.",
  },
  appearance: {
    title: "Ulkoasu",
    theme: "Teema",
    system: "Järjestelmä",
    light: "Vaalea",
    dark: "Tumma",
    sample: "A",
    textSize: "Tekstin koko",
    small: "Pieni teksti",
    default: "Tekstin oletuskoko",
    large: "Suuri teksti",
    larger: "Suurempi teksti",
    largest: "Suurin teksti",
    note: "Tallentuu tilillesi, joten ulkoasu on sama kaikilla laitteilla, joilla kirjaudut sisään.",
    companyColour: "Työtilan väri",
    companyColourNote:
      "Valikon yläreunan kuvake näkyy kaikille tässä värissä. Valitse väri, josta erotat työtilasi toisistaan.",
    companyColourFailed: "Väri ei vaihtunut. Yritä uudelleen.",
    companyLogo: "Työtilan logo",
    companyLogoNote:
      "Logo näkyy kaikille leveän näytön vasemmassa reunassa, selaimen välilehdessä ja työpöytäsovelluksen työtilaluettelossa.",
    companyLogoFailed: "Logo ei vaihtunut. Yritä uudelleen.",
  },
  picture: {
    choose: "Valitse kuva",
    change: "Vaihda",
    remove: "Poista",
    unreadable: "Novogent ei pysty avaamaan tiedostoa kuvana. Valitse PNG, JPEG, WebP tai SVG.",
  },
  profile: {
    title: "Profiili",
    picture: "Kuvasi",
    pictureNote: "Näkyy nimesi vieressä kaikille tässä työtilassa.",
    pictureFailed: "Kuva ei vaihtunut. Yritä uudelleen.",
    name: "Nimi",
    nameHint: "Nimi, jolla näyt muille tässä työtilassa.",
    nameEmpty: "Kirjoita nimi.",
    nameFailed: "Nimi ei vaihtunut. Yritä uudelleen.",
    save: "Tallenna",
    email: "Sähköpostiosoite",
  },
  language: {
    title: "Kieli",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Aikavyöhyke",
    note: "Ajat näytetään ja asetetaan tämän aikavyöhykkeen mukaan.",
    device: "Automaattinen ({{zone}})",
    server: "Palvelimen aika",
    company: "Työtilan aika",
  },
  signOut: "Kirjaudu ulos",
  signingOut: "Kirjaudutaan ulos…",
  signOutFailed: "Uloskirjautuminen ei onnistunut. Tarkista yhteys ja yritä uudelleen.",
  backups: {
    title: "Varmuuskopiointi",
    intro:
      "Novogent varmuuskopioi aikataulusi mukaan työtilan tiedot, tilit, työkansion ja muistin. Mukaan tulevat myös jokaisen yhdistetyn tietokoneen Botit, keskustelut ja rutiinit.",
    unavailable:
      "Tämä palvelin toimii ilman asennuskansiota, joten se ei tee varmuuskopioita. Varmuuskopioi datakansio siellä, missä palvelin toimii.",
    unavailableRestore:
      "Jos haluat palata aiempaan tilaan, pysäytä kontti, palauta sen datataltio kontin alustan (Docker, Coolify) varmuuskopiosta ja käynnistä kontti uudelleen.",
    off: {
      title: "Varmuuskopioi työtila säännöllisesti",
      body: "Jokainen varmuuskopio salataan palautusavaimella, joka on vain sinulla. Ilman avainta varmuuskopiota ei avaa kukaan, ei edes Novogent.",
      start: "Ota varmuuskopiointi käyttöön",
    },
    key: {
      title: "Palautusavaimesi",
      body: "Säilytä avain salasananhallinnassa tai tulosta se ja pane varmaan talteen. Se avaa kaikki tästä eteenpäin tehdyt varmuuskopiot. Novogent ei säilytä avainta eikä voi näyttää sitä uudelleen.",
      replacing:
        "Aiemmat varmuuskopiot avautuvat edelleen vain vanhalla avaimella. Säilytä se, kunnes ne on poistettu.",
      copy: "Kopioi",
      copied: "Kopioitu",
      save: "Tallenna tiedostona",
      fileName: "novogent-palautusavain.txt",
      fileText:
        "# Novogentin palautusavain\n# Avaa tällä avaimella tehdyt varmuuskopiot: novogent restore --key-file <tämä tiedosto> tai age -d -i <tämä tiedosto>.\n{{key}}\n",
      saved: "Tallensin palautusavaimen",
      turnOn: "Ota varmuuskopiointi käyttöön",
      useNew: "Käytä uutta avainta",
      failed: "Avainta ei voitu luoda. Yritä uudelleen.",
    },
    status: {
      title: "Tila",
      last: "Viimeisin varmuuskopio",
      never: "Ei vielä",
      next: "Seuraava varmuuskopio",
      soon: "Muutaman minuutin päästä",
      running: "Varmuuskopioidaan",
      now: "Varmuuskopioi nyt",
      failed: "Viimeisin varmuuskopiointi epäonnistui",
    },
    steps: {
      hermes: "Varmuuskopioidaan Botteja",
      database: "Varmuuskopioidaan Novogentin tietoja",
      memory: "Varmuuskopioidaan muistia",
      archive: "Salataan varmuuskopiota",
      folder: "Kopioidaan kansioon",
      s3: "Lähetetään tallennustilaan",
    },
    problems: {
      off: "Varmuuskopioilla ei ole vielä palautusavainta.",
      notInstalled: "Tämä palvelin ei tee varmuuskopioita.",
      busy: "Toinen varmuuskopiointi tai palautus on käynnissä. Yritä uudelleen, kun se on valmis.",
      hermes:
        "Hermes ei pystynyt varmuuskopioimaan tietojaan. Tarkista, että se on käynnissä, ja yritä uudelleen.",
      database: "Novogentin tietoja ei voitu lukea.",
      archive: "Varmuuskopiota ei voitu kirjoittaa. Tarkista palvelimen vapaa levytila.",
    },
    missingMachines:
      "Viimeisimmästä varmuuskopiosta puuttuu vähintään yhden pariliitetyn tietokoneen tietoja. Yhdistä tietokoneet uudelleen ja tee uusi varmuuskopio, ennen kuin palautat työtilan.",
    missingMemory:
      "Muistin tietokanta puuttuu viimeisimmästä varmuuskopiosta, koska muistin palvelu ei ollut käynnissä. Sen tila näkyy kohdassa Asetukset > Muisti.",
    missingHermesFiles:
      "Hermes jätti viimeisimmästä varmuuskopiosta pois muutaman tiedoston. Kaikki muu on mukana.",
    folderFailed: "Viimeisintä varmuuskopiota ei voitu kopioida kansioon.",
    s3Failed: "Viimeisintä varmuuskopiota ei voitu lähettää tallennustilaan.",
    kept: {
      title: "Palvelimella",
      footer_one: "Palvelimen kansiossa {{location}}. Kussakin paikassa säilyy vain uusin.",
      footer_other:
        "Palvelimen kansiossa {{location}}. Kussakin paikassa säilyy {{count}} uusinta.",
      incomplete: "Vajaa varmuuskopio",
      memory: "muisti mukana",
      beforeRestore: "tehty ennen palautusta",
      download: "Lataa varmuuskopio: {{date}}",
      none: "Ensimmäinen varmuuskopio ilmestyy tähän, kun se on valmis.",
    },
    schedule: {
      title: "Aikataulu",
      shortcuts: "Pikavalinnat",
      nightly: "Joka yö klo 4.00",
      sixHours: "6 tunnin välein",
      hourly: "Joka tunti",
      weekly: "Sunnuntaisin klo 4.00",
      label: "Cron-lauseke",
      hint: "Minuutti, tunti, kuukauden päivä, kuukausi ja viikonpäivä palvelimen ajassa ({{zone}}).",
      next: "Seuraavaksi: {{runs}}.",
      invalid:
        "Tämä aikataulu ei toimi. Kirjoita viisi kenttää, esimerkiksi 0 4 * * *, joka tarkoittaa joka yö klo 4.00.",
      save: "Tallenna",
      footer:
        "Jos varmuuskopio jää väliin palvelimen ollessa sammuksissa, se tehdään heti, kun palvelin on taas päällä. Painikkeella ”Varmuuskopioi nyt” teet varmuuskopion milloin vain.",
    },
    keep: {
      title: "Säilytys",
      label: "Varmuuskopioita kussakin paikassa",
      roomLabel: "Enimmäistila kussakin paikassa (Gt)",
      roomHint:
        "Jätä tyhjäksi, jos et halua rajaa. Vanhimmat poistetaan ensin, ja uusin säilyy, vaikka se olisi rajaa suurempi.",
      roomInvalid: "Kirjoita gigatavut kokonaislukuna tai jätä tyhjäksi.",
      hint: "Vanhin poistetaan, kun uusi tehdään.",
      invalid: "Kirjoita kokonaisluku väliltä 1–{{max}}.",
      save: "Tallenna",
    },
    folder: {
      title: "Kopioi kansioon",
      footer:
        "Kansio palvelimen tietokoneella, esimerkiksi toisella levyllä tai synkronointisovelluksen kansiossa. Jokainen varmuuskopio kopioidaan myös sinne.",
      label: "Kansio",
      hint: "Olemassa olevan kansion koko polku, esimerkiksi /mnt/backup/novogent",
      none: "Ei kansiota",
      save: "Tallenna",
      remove: "Lopeta kopiointi",
      unwritable:
        "Novogent ei voi kirjoittaa tähän kansioon. Tarkista, että kansio on olemassa ja että palvelimella on siihen kirjoitusoikeus.",
    },
    s3: {
      title: "Kopioi S3-tallennustilaan",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 tai mikä tahansa tallennustila, jossa on S3-rajapinta. Jokainen varmuuskopio lähetetään myös sinne salattuna.",
      endpoint: "Päätepiste",
      endpointHint:
        "Esimerkiksi https://<account>.r2.cloudflarestorage.com tai https://s3.eu-central-1.amazonaws.com",
      region: "Alue",
      regionHint: "Cloudflare R2: auto",
      bucket: "Säilö",
      prefix: "Kansio säilössä",
      prefixHint: "Valinnainen, loppuun /, esimerkiksi novogent/",
      accessKeyId: "Käyttöavaimen tunnus",
      secretAccessKey: "Salainen käyttöavain",
      secretKept: "Jätä tyhjäksi, jos haluat säilyttää tallennetun avaimen",
      save: "Tarkista ja tallenna",
      remove: "Lopeta lähetys",
      refused:
        "Tallennustila ei hyväksynyt avaimia ({{code}}). Tarkista säilö ja avaimen oikeudet.",
      unreachable: "Tallennustilaan ei saatu yhteyttä. Tarkista päätepiste.",
      needsSecret: "Kirjoita salainen käyttöavain.",
    },
    recovery: {
      title: "Palautusavain",
      newKey: "Luo uusi palautusavain",
      newKeyHint: "Jos joku muu on voinut nähdä nykyisen avaimen",
    },
    turnOff: "Poista varmuuskopiointi käytöstä",
    restore: {
      title: "Palautus",
      footer:
        "Novogent varmuuskopioi ensin tämän palvelimen, jotta voit kumota palautuksen. Palautus korvaa työtilan tiedot ja kirjaa kaikki ulos. Jos joltakulta on otettu Botti pois varmuuskopion jälkeen, hän ei saa sitä takaisin. Uudella tietokoneella vain omistajat pitävät aluksi Bottinsa. Kun painat ”Kumoa” tiimikaavion kohdassa ”Kaavion viimeisimmät muutokset”, kaikki saavat omansa takaisin kerralla.",
      pairing:
        "Avaa Novogentin työpöytäsovellus jokaisella pariliitetyllä tietokoneella. Käytä palautetusta varmuuskopiosta sen tietokoneen omaa arkistoa ja työtilasta saatavaa uutta pariliitoskoodia.",
      start: "Palauta varmuuskopio",
      startHint:
        "Palvelimelta, kansiosta, tallennustilasta tai tällä laitteella olevasta tiedostosta",
      noService: {
        title: "Tämä palvelin ei voi käynnistää itseään uudelleen",
        body: "Novogent pysähtyy palautuksen ajaksi, eikä täällä ole palvelua, joka käynnistäisi sen uudelleen. Suorita palvelimen tietokoneella komento novogent restore ja anna sille varmuuskopion tiedosto.",
      },
      last: "Viimeisin palautus",
      stages: {
        fetching: "Ladataan varmuuskopiota tallennustilasta",
        opening: "Avataan varmuuskopiota",
        undoPoint: "Varmuuskopioidaan nykyinen tilanne, jotta palautuksen voi kumota",
        stopping: "Pysäytetään Novogent ja sen Botit",
        hermes: "Palautetaan Botteja",
        database: "Palautetaan Novogentin tietoja",
        workspace: "Palautetaan työkansiota",
        memory: "Palautetaan muistia",
        starting: "Käynnistetään Novogent uudelleen",
      },
      restarting:
        "Novogent on pysäytetty palautuksen ajaksi. Tämä sivu jatkaa itsestään, kun se on taas käynnissä.",
      done: "Palvelin palautettiin varmuuskopiosta: {{date}}.",
      undo: "Jos haluat kumota palautuksen, palauta sitä ennen tehty varmuuskopio ({{backup}}) samalla palautusavaimella.",
      changedUndo:
        "Osa varmuuskopiosta on jo palautettu. Jos haluat palata aiempaan, palauta ennen palautusta tehty varmuuskopio ({{backup}}) samalla palautusavaimella.",
      hermesNote: "Hermes jätti joitakin tiedostoja pois.",
      hermesSays: "Hermeksen viesti",
      workspaceAside: "Aiempi työkansio on nyt palvelimella nimellä {{folder}}.",
      memoryFailed:
        "Muistia ei voitu palauttaa. Kohdassa Asetukset > Muisti näkyy, mitä se tarvitsee.",
      signIn:
        "Novogent on taas käynnissä, ja siinä ovat varmuuskopion tilit. Kirjaudu jollakin niistä varmuuskopion aikaisilla kirjautumistiedoilla, niin näet, miten palautus päättyi.",
      signInAction: "Kirjaudu sisään",
      notBack:
        "Novogent ei ole vielä käynnissä. Lataa tämä sivu uudelleen muutaman minuutin päästä. Jos mitään ei tapahdu, käynnistä Novogent palvelimen tietokoneella.",
      problems: {
        notInstalled: "Tällä palvelimella ei ole asennusta, jonka voisi palauttaa.",
        noService:
          "Mikään palvelu ei käynnistä tätä palvelinta uudelleen palautuksen jälkeen. Suorita palvelimen tietokoneella komento novogent restore.",
        busy: "Varmuuskopiointi tai toinen palautus on käynnissä. Yritä uudelleen, kun se on valmis.",
        updating: "Hermestä päivitetään. Palauta varmuuskopio, kun päivitys on valmis.",
        noFile: "Varmuuskopio ei ole enää paikallaan. Valitse se uudelleen.",
        fetch:
          "Varmuuskopiota ei voitu ladata tallennustilasta. Tarkista kohta ”Kopioi S3-tallennustilaan” ja yritä uudelleen.",
        wrongKey: "Tämä palautusavain ei avaa varmuuskopiota.",
        notABackup:
          "Novogent ei pystynyt vahvistamaan tätä varmuuskopiota. Valitse toinen, täydellinen varmuuskopio.",
        undoPoint:
          "Nykyistä tilannetta ei voitu varmuuskopioida ensin, joten mitään ei palautettu.",
        hermesRefused:
          "Hermes ei hyväksynyt varmuuskopiota eikä palauttanut mitään. Tämä Novogent on ennallaan.",
        failed: "Palautus jäi kesken.",
        lost: "Palautus päättyi, mutta lopputuloksesta ei ole tietoa.",
      },
      sheet: {
        title: "Palauta varmuuskopio",
        description: "Valitsemasi varmuuskopio korvaa tämän palvelimen työtilan tiedot.",
        backup: "Varmuuskopio",
        choose: "Valitse varmuuskopio",
        loadFailed: "Varmuuskopioita ei voi näyttää juuri nyt.",
        none: "Täällä ei ole vielä varmuuskopioita. Lähetä sellainen tältä laitteelta.",
        incomplete:
          "Työtilan palautukseen tarvitaan täydellinen varmuuskopio. Valitse toinen varmuuskopio tai lähetä tiedosto.",
        unverified: "Vahvistamaton",
        checkOnOpen:
          "Tätä tiedostoa ei ole vahvistettu. Novogent tarkistaa sen palautusavaimellasi, ennen kuin mitään korvataan.",
        places: {
          here: "Palvelimella",
          folder: "Kansiossa",
          s3: "Tallennustilassa",
        },
        unread: {
          folder:
            "Kansiota, johon varmuuskopiot kopioidaan, ei voitu lukea, joten sen varmuuskopiot eivät näy tässä.",
          s3: "Tallennustilaan ei saatu yhteyttä, joten sen varmuuskopiot eivät näy tässä.",
        },
        upload: "Lähetä varmuuskopiotiedosto",
        uploading: "Lähetetään {{name}}: {{percent}}",
        uploaded: "Tältä laitteelta: {{name}}",
        uploadFailed: "Lähetys keskeytyi. Yritä uudelleen.",
        uploadNoRoom: "Varmuuskopio ei mahdu palvelimen levylle. Vapauta tilaa ja yritä uudelleen.",
        cancelUpload: "Peruuta lähetys",
        key: "Palautusavain",
        keyHint:
          "Avain, jonka tallensit, kun varmuuskopiointi otettiin käyttöön. Sen alussa on AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent varmuuskopioi nykyiset tiedot, korvaa ne ja kirjaa kaikki ulos. Kirjaudu uudelleenkäynnistyksen jälkeen jollakin varmuuskopion tileistä.",
        run: "Palauta",
      },
    },
    moving: {
      title: "Siirtyminen toiselle tietokoneelle",
      steps:
        "Tee täydellinen varmuuskopio ja sammuta vanha palvelin, jotta Botit toimivat vain yhdessä paikassa. Asenna Novogent uudelle tietokoneelle. Avaa siellä Asetukset > Varmuuskopiointi ja lähetä tiedosto tai valitse sen kansio tai tallennustila. Palauta varmuuskopio palautusavaimellasi.",
    },
  },
  remoteAccess: {
    title: "Etäkäyttö",
    intro:
      "Miten puhelimet ja muut tietokoneet saavat yhteyden tähän Novogentiin kotona, toimistolla ja missä vain.",
    now: "Nyt",
    alsoAt: "Toimii myös näissä osoitteissa: {{addresses}}.",
    choose: "Vaihda tapaa",
    kinds: {
      local: "Vain tämä tietokone",
      lan: "Lähiverkko",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel ja token",
      tailscale: "Tailscale",
      proxy: "Oma verkkotunnus ja välityspalvelin",
    },
    hints: {
      local: "Avautuu vain tällä tietokoneella osoitteessa {{address}}.",
      lan: "Saman verkon laitteet avaavat osoitteen {{address}}. Pääsyavaimet ja ilmoitukset vaativat HTTPS-yhteyden, joten kirjaudu siellä salasanalla.",
      lanNone: "Tällä tietokoneella ei ole osoitetta lähiverkossa.",
      cloudflare:
        "Suosittelemme, jos haluat yhteyden mistä vain: pysyvä https-osoite omassa verkkotunnuksessasi ilman avoimia portteja. Tarvitset Cloudflare-tilin, jolla verkkotunnus on.",
      cloudflareToken:
        "Tunnelille, jonka luot itse Cloudflaren hallintapaneelissa. Liitä sen token tähän.",
      tailscaleReady:
        "Tailnet-verkkosi laitteet avaavat osoitteen https://{{name}}, kun Tailscale on päällä.",
      tailscaleStopped: "Tailscale on asennettu tälle tietokoneelle, mutta sitä ei ole yhdistetty.",
      tailscaleMissing: "Tailscalea ei ole asennettu tälle tietokoneelle.",
      proxy: "Caddy, nginx tai muu käänteinen välityspalvelin, joka on tämän tietokoneen edessä.",
    },
    hostname: "Osoite verkkotunnuksessasi",
    hostnameHint:
      "Esimerkiksi novogent.example.com, ilman alkua https://. Verkkotunnuksen täytyy olla Cloudflare-tililläsi.",
    signedIn: "Tämä tietokone on kirjautunut Cloudflareen.",
    signInFirst:
      "Cloudflare pyytää ensin kirjautumaan: tähän ilmestyy linkki, josta valitset verkkotunnuksen ja hyväksyt yhteyden.",
    tokenSteps:
      "Avaa Cloudflaren hallintapaneelissa Zero Trust > Networks > Tunnels ja luo tunneli (Cloudflared). Lisää public hostname, jonka palvelu on http://127.0.0.1:{{port}}. Kopioi sitten token siellä näkyvästä asennuskomennosta: se on pitkä teksti kohdan --token jälkeen.",
    tokenStepsSocket:
      "Avaa Cloudflaren hallintapaneelissa Zero Trust > Networks > Tunnels ja luo tunneli (Cloudflared). Lisää public hostname, jonka palvelu on unix:{{socket}}. Kopioi sitten token siellä näkyvästä asennuskomennosta: se on pitkä teksti kohdan --token jälkeen.",
    token: "Tunnelin token",
    tokenHint: "Pysyy tällä tietokoneella, ja vain Novogent voi lukea sen.",
    proxyUrl: "Osoite, jonka ihmiset avaavat",
    proxyUrlHint: "Esimerkiksi https://novogent.example.com.",
    remoteProxy: "Välityspalvelin on toisella tietokoneella",
    remoteProxyHint: "Silloin Novogent kuuntelee koko verkkoa eikä vain tätä tietokonetta.",
    proxyAddress: "Välityspalvelimen IP-osoite",
    proxyAddressHint:
      "Esimerkiksi 192.168.1.10. Novogent rajoittaa kirjautumisyrityksiä kävijää kohti ja hyväksyy tiedon kävijästä vain tästä osoitteesta.",
    leaving:
      "Tämän sivun osoite {{address}} lakkaa toimimasta muutoksen jälkeen. Avaa sen jälkeen {{next}}. Tällä tietokoneella toimii aina http://localhost:{{port}}.",
    passkeys:
      "Pääsyavain toimii vain osoitteessa, jossa se on luotu. Kirjaudu uudessa osoitteessa kerran salasanalla ja lisää sinne uusi pääsyavain.",
    apply: "Ota käyttöön",
    applying: "Otetaan käyttöön…",
    stop: "Pysäytä",
    stopped: "Pysäytetty. Mikään ei muuttunut.",
    steps: {
      download: "Ladataan cloudflared-ohjelmaa",
      signIn: "Odotetaan kirjautumista Cloudflareen",
      tunnel: "Luodaan tunnelia",
      route: "Ohjataan osoite tunneliin",
      serve: "Otetaan tailnet-osoite käyttöön",
    },
    starting: "Aloitetaan",
    signInTitle: "Kirjaudu Cloudflareen",
    signInBody:
      "Avaa kirjautuminen, valitse verkkotunnus ja hyväksy. Tämä sivu jatkaa itsestään, kun olet hyväksynyt. Linkki toimii millä tahansa laitteella.",
    signInOpen: "Avaa Cloudflaren kirjautuminen",
    restarting: "Tallennettu. Novogent käynnistyy uudelleen uudessa osoitteessa…",
    back: "Etäkäyttö on muutettu. Novogent on nyt osoitteessa {{address}}.",
    elsewhere:
      "Tallennettu. Tämä osoite lakkaa nyt toimimasta. Avaa Novogent sen uudessa osoitteessa.",
    openNew: "Avaa {{address}}",
    later: "Tallennettu. Tulee voimaan, kun Novogent käynnistyy seuraavan kerran.",
    timeout: "Novogent ei ole vielä käynnissä. Odota hetki ja lataa sivu uudelleen.",
    proxySettings:
      "Lisää nämä asetukset välityspalvelimeesi. Ne on tallennettu myös kansioon {{folder}}.",
    done: "Valmis",
    tryAgain: "Yritä uudelleen",
    replaceRecord: "Ohjaa tänne",
    notInstalled:
      "Tätä Novogentia ei ole asennettu asennusohjelmalla, vaan se toimii esimerkiksi kontissa. Sen osoite asetetaan siellä, missä se toimii.",
    answersAt: "Osoitteet: {{addresses}}.",
    problems: {
      busy: "Toinen muutos on kesken. Yritä uudelleen, kun se on valmis.",
      notInstalled:
        "Tätä Novogentia ei ole asennettu asennusohjelmalla, joten sen osoite asetetaan siellä, missä se toimii.",
      hostname: "Anna osoite, esimerkiksi novogent.example.com, ilman alkua https://.",
      token: "Tämä ei näytä tunnelin tokenilta.",
      proxyUrl: "Anna koko osoite, esimerkiksi https://novogent.example.com.",
      proxyAddress: "Anna IP-osoite, esimerkiksi 192.168.1.10.",
      noLanAddress: "Tällä tietokoneella ei ole osoitetta lähiverkossa.",
      download:
        "Ohjelmaa cloudflared ei voitu ladata. Tarkista tämän tietokoneen internetyhteys ja yritä uudelleen.",
      signIn:
        "Kirjautuminen Cloudflareen jäi kesken. Yritä uudelleen ja hyväksy avautuvalla sivulla.",
      tunnel: "Cloudflare ei saanut tunnelia luotua. Yritä hetken päästä uudelleen.",
      recordExists: "{{host}} ohjaa jo muualle. Ohjataanko se tähän tunneliin?",
      route:
        "Cloudflare ei luonut osoitetta. Tarkista, että verkkotunnus on sillä Cloudflare-tilillä, jolla kirjauduit.",
      tailscaleMissing:
        "Tailscalea ei ole asennettu tälle tietokoneelle. Asenna se osoitteesta tailscale.com, yhdistä se ja yritä uudelleen.",
      tailscaleStopped:
        "Tailscale on asennettu, mutta sitä ei ole yhdistetty. Yhdistä se ja yritä uudelleen.",
      addressUsed: "Osoite on jo toisen työtilan käytössä. Valitse toinen osoite.",
      tailscaleServe:
        "Tailscale ei avannut osoitetta. HTTPS on ehkä otettava käyttöön tailnet-verkolle Tailscalen hallintakonsolissa.",
      failed: "Etäkäyttöä ei voitu muuttaa. Yritä uudelleen.",
    },
  },
  keepAwake: {
    title: "Pidä tietokone hereillä",
    off: "Ei koskaan",
    offHint:
      "Tietokone siirtyy lepotilaan omien asetustensa mukaan, vaikka Botit työskentelisivät.",
    working: "Kun Botit työskentelevät",
    workingHint: "Tietokone pysyy hereillä niin kauan kuin yksikin sen Boteista työskentelee.",
    always: "Aina",
    alwaysHint: "Tietokone pysyy hereillä niin kauan kuin Novogent on käynnissä.",
    holding: "Pidetään nyt hereillä.",
    resting: "Ei pidetä nyt hereillä.",
    lid: "Kannettava siirtyy silti lepotilaan, kun sen kansi suljetaan.",
    notHere:
      "Novogent toimii täällä kontissa, joten se ei voi pitää tietokonetta hereillä. Muuta lepotilan asetuksia tietokoneella, jolla kontti toimii.",
    failed: "Asetusta ei voitu muuttaa. Yritä uudelleen.",
  },
  health: {
    title: "Järjestelmän tila",
    logs: "Lokit",
    logsLine: "Mitä Hermes ja tämä palvelin ovat kirjanneet toiminnastaan",
    hermesLogs: "Mitä Hermes on kirjannut tällä tietokoneella",
    issues: "Ongelmat asetuksissa",
    issuesNone: "Hermes ei löydä tällä tietokoneella ongelmia minkään Botin asetuksista.",
    issuesCount_one: "{{count}} ongelma",
    issuesCount_other: "{{count}} ongelmaa",
    issuesFailed: "Asetusten ongelmia ei voitu lukea.",
    codex:
      "OpenAI:n malleilla tämän Botin vastaukset tekee Codex eikä Hermes. Novogent ei tue tätä: Botti ei voi silloin käyttää muistiaan eikä Novogentin työkaluja.",
    codexLeave: "Käytä Hermestä",
    codexLeaveFor: "{{name}}: käytä Hermestä",
    codexLeft: "{{name}} vastaa seuraavasta viestistä alkaen Hermeksen kautta",
    codexFailed: "Asetusta ei voitu muuttaa. Yritä uudelleen.",
    error: "Virhe",
    warning: "Varoitus",
    audit: "Tietoturvatarkistus",
    auditRun: "Tarkista nyt",
    auditRunning: "Tarkistetaan Hermeksen käyttämiä paketteja…",
    auditNever: "Ei vielä tarkistettu",
    auditClean_one: "Ei tunnettuja haavoittuvuuksia, {{count}} paketti tarkistettu",
    auditClean_other: "Ei tunnettuja haavoittuvuuksia, {{count}} pakettia tarkistettu",
    auditFound_one: "{{count}} tunnettu haavoittuvuus, tarkistettuja paketteja {{components}}",
    auditFound_other: "{{count}} tunnettua haavoittuvuutta, tarkistettuja paketteja {{components}}",
    auditAt: "Tarkistettu: {{day}} klo {{time}}",
    auditFailed: "Tarkistus jäi kesken. Hermeksen viesti:",
    auditStartFailed: "Tarkistusta ei voitu aloittaa. Yritä uudelleen.",
    auditPrivacy:
      "Hermes tarkistaa paketit, joita Hermes, sen lisäosat ja oletusbotin yhteydet käyttävät tällä tietokoneella. Se lähettää vain pakettien nimet ja versiot julkiseen haavoittuvuustietokantaan OSV.dev.",
    fixedIn: "Korjattu versiossa {{versions}}",
    noFix: "Ei vielä korjattua versiota",
    severity: {
      critical: "Kriittinen",
      high: "Korkea",
      moderate: "Kohtalainen",
      low: "Matala",
      unknown: "Ei luokiteltu",
    },
  },
  logs: {
    title: "Lokit",
    intro:
      "Uusimmat rivit, viimeisin lopussa. Riveillä voi olla Botin lukemaa tai kirjoittamaa tekstiä, joten ne näkyvät vain sinulle.",
    source: "Loki",
    bot: "Botti",
    level: "Taso",
    search: "Hae",
    searchHint: "Näyttää vain rivit, joilla on nämä sanat.",
    refresh: "Lataa uudelleen",
    sources: {
      errors: "Virheet",
      agent: "Bottien työ",
      gateway: "Yhdyskäytävä",
      mcp: "Yhteydet",
      update: "Hermeksen päivitykset",
      server: "Novogent-palvelin",
    },
    levels: {
      all: "Kaikki",
      info: "Tiedot",
      warning: "Varoitukset",
      error: "Virheet",
    },
    lines: "Lokirivit",
    empty: "Ei osuvia rivejä.",
    noServerLog:
      "Tätä palvelinta ei ole asennettu palveluksi, joten sen loki on siellä, missä Novogent käynnistettiin.",
    failed: "Lokia ei voitu lukea.",
  },
  server: {
    title: "Palvelin",
    intro: "Miten Hermes toimii tällä tietokoneella.",
    status: "Tila",
    healthy: "Toimii hyvin",
    degraded: "Vaatii huomiota",
    hermes: "Hermes",
    plugin: "Novogent-lisäosa",
    pluginOff: "Pois käytöstä",
    pluginStopped:
      "Työtilan toiminnot pysyvät piilossa, kunnes lisäosa on käytössä. Pyydä keskustelussa, että {{name}} ottaa novogent-lisäosan käyttöön Hermeksessä.",
    background: "Viestisovellukset ja rutiinit",
    running: "Käynnissä",
    stopped: "Pysäytetty",
    backgroundStopped:
      "Rutiinit ja viestisovellukset odottavat, kunnes tämä on taas käynnissä. Pyydä keskustelussa, että {{name}} käynnistää sen.",
    storage: "Tallennustila",
    storageOk: "Kunnossa",
    storageDegraded: "Vaatii huomiota",
    unknown: "Ei tiedossa",
    apps: "Viestisovellukset",
    appsCount: "{{connected}} / {{configured}} yhdistetty",
    memory: "Muisti",
    disk: "Levy",
    free: "{{free}} / {{total}} vapaana",
    memoryElevated: "Muisti on käymässä vähiin. Botit voivat hidastua.",
    memoryCritical: "Muisti on melkein täynnä. Hermes voi pysähtyä, kunnes muistia vapautuu.",
    diskElevated: "Levytila on käymässä vähiin.",
    diskCritical: "Levy on melkein täynnä. Uusi työ ei ehkä tallennu, ennen kuin tilaa vapautuu.",
    data: "Missä Hermes säilyttää tietoja",
    dataLine:
      "Hermes säilyttää täällä tämän tietokoneen keskustelut, muistin, rutiinit ja tehtävätaulun.",
    update: "Hermeksen päivitykset",
    checking: "Tarkistetaan…",
    upToDate: "Ajan tasalla",
    updateAvailable: "Hermeksestä on uudempi versio",
    behind_one: "{{count}} muutos jäljessä",
    behind_other: "{{count}} muutosta jäljessä",
    updateUnknown: "Päivityksiä ei voi tarkistaa juuri nyt.",
  },
  workspaces: {
    title: "Muut työtilat tällä palvelimella",
    refresh: "Lataa työtilat uudelleen",
    loadFailed: "Työtiloja ei voitu ladata. Lataa luettelo uudelleen.",
    empty: "Tämä on palvelimen ainoa työtila.",
    name: "Uuden työtilan nimi",
    hint: "Jokaisella työtilalla on omat tilit, Botit ja tiedostot.",
    invalid: "Kirjoita nimi, jossa on 1–80 merkkiä.",
    create: "Luo työtila",
    making:
      "Tämä voi kestää noin minuutin, minkä jälkeen työtila avautuu itsestään. Jos poistut sivulta, valmistelu jatkuu ja voit avata työtilan Asetuksista.",
    steps: {
      hermes: "Oma paikka Hermeksessä",
      plugin: "Hermeksen ja Novogentin välinen yhteys",
      start: "Tietokanta ja ensimmäinen käynnistys",
    },
    createFailed:
      "Ei ole varmaa, luotiinko työtila. Tarkista luettelo, ennen kuin yrität uudelleen.",
    open: "Avaa",
    openNamed: "Avaa {{name}}",
    openFailed: "Työtilaa ei voitu avata. Yritä uudelleen.",
    unavailable: "Ei käytettävissä. Tarkista tilanne lataamalla luettelo uudelleen.",
  },
  machines: {
    title: "Hermes-tietokoneet",
    primary: "Tämä palvelin",
    unnamed: "Tietokone {{id}}",
    add: "Muodosta pariliitos toiseen tietokoneeseen",
    empty: "Ei vielä pariliitettyjä tietokoneita.",
    refresh: "Lataa tietokoneet uudelleen",
    loadFailed: "Tähän työtilaan liitettyjä tietokoneita ei voitu ladata.",
    state: {
      online: "Online-tilassa",
      pending: "Odottaa tarkistusta",
      offline: "Offline-tilassa",
      paused: "Keskeytetty",
      unpaired: "Vaatii pariliitoksen",
    },
    pending:
      "Työt odottavat, kunnes Novogent on tarkistanut työtilan säännöt, budjetit, lisäosat ja tiedostojen käyttöoikeudet.",
    paused: "Yhdistä uudelleen, niin tietokone pääsee taas työtilaan.",
    unpaired: "Yhdistä tämä tietokone uudelleen luomalla uusi pariliitoskoodi.",
    address: "Tietokoneen osoite",
    version: "Hermeksen versio",
    identity: "Hermes-asennuksen tunnus",
    seen: "Viimeksi yhdistetty",
    never: "Ei koskaan",
    capabilities: "Ilmoitetut ominaisuudet",
    pluginFailed: "Novogent-lisäosaa ei voitu tarkistaa.",
    noModules: "Ei moduuleja",
    roster: "Bottiluettelo",
    busyInput: "Viestit, kun Botti työskentelee",
    none: "Ei ilmoitettuja",
    name: "Tietokoneen nimi",
    invalid:
      "Käytä 1–64 merkkiä. Kirjaimet, numerot, välilyönnit, pisteet, alaviivat, yhdysviivat ja sulkeet kelpaavat.",
    create: "Hanki pariliitoskoodi",
    pairHelp:
      "Avaa kumppanisovelluksen asennus toisella tietokoneella. Anna siellä työtilasi HTTPS-osoite ja tämä kertakäyttöinen koodi.",
    expires: "Koodi on voimassa klo {{time}} asti ja katoaa, kun suljet tämän ikkunan.",
    expired: "Koodi on vanhentunut. Sulje ikkuna ja hanki uusi koodi.",
    pairFailed: "Koodia ei saatu. Tarkista tietokoneluettelo, ennen kuin yrität uudelleen.",
    rename: "Nimeä uudelleen",
    save: "Tallenna nimi",
    test: "Testaa yhteys",
    testing: "Testataan yhteyttä…",
    testOk: "Tietokone vastasi.",
    testFailed: "Ei vastausta. Tarkista, että kumppanisovellus on käynnissä, ja yritä uudelleen.",
    disconnect: "Keskeytä yhteys",
    reconnect: "Yhdistä uudelleen",
    rotate: "Vaihda pariliitosavain",
    recoveryId: "Tietokoneen tunnus varmuuskopion palautusta varten",
    rotateWarning:
      "Kun luot koodin, nykyinen avain lakkaa heti toimimasta. Tietokoneen täytyy muodostaa pariliitos uudelleen, ennen kuin se saa taas yhteyden.",
    revoke: "Poista käyttöoikeus",
    revokeWarning:
      "Tietokone menettää pääsyn tähän työtilaan pysyvästi. Tätä ei voi kumota. Toisen tietokoneen tiedot säilyvät siellä.",
    saving: "Tallennetaan muutoksia…",
    failed:
      "Ei ole varmaa, tallentuiko muutos. Lataa tietokoneluettelo uudelleen, ennen kuin yrität uudelleen.",
  },
  maintenanceRisk:
    "Huolto voi keskeyttää työt myös näillä koneilla: {{names}}. Yhdistä offline-tilassa olevat koneet uudelleen ja tee päivitys tai korjaus samalla kertaa kaikilla koneilla, jotka käyttävät samaa Hermestä.",
  unknownMachine: "tunnistamaton kone",
  updates: {
    title: "Novogentin päivitykset",
    notSetUp:
      "Tässä versiossa ei ole automaattisia päivityksiä. Se ei etsi uusia versioita itsestään.",
    neverChecked: "Ei vielä tarkistettu",
    checked: "Ajan tasalla. Tarkistettu viimeksi: {{time}}.",
    checkedWaiting: "Tarkistettu viimeksi: {{time}}",
    check: "Tarkista nyt",
    checking: "Tarkistetaan…",
    checkFailed: "Päivityksiä ei voitu tarkistaa. Yritä uudelleen.",
    loadFailed: "Novogentin päivitystietoja ei voitu ladata.",
    problem: {
      unreachable:
        "Viime tarkistuksessa ei saatu vastausta. Novogent yrittää uudelleen noin tunnin sisällä.",
      refused:
        "Viime tarkistuksessa löytyi jotain, mitä Novogentin tekijät eivät ole allekirjoittaneet. Sitä ei käytetty, ja tämä versio on yhä käytössä.",
      tooNew:
        "Saatavilla on uusi versio, jota tämä versio ei osaa lukea. Suorita palvelimella komento novogent update tai asenna uusin työpöytäsovellus.",
      older:
        "Viime tarkistuksessa löytyi versio, joka on vanhempi kuin jo aiemmin löytynyt. Sitä ei käytetty.",
    },
    quiet: {
      unreached:
        "Novogent ei ole saanut kahteen viikkoon yhteyttä päivitysosoitteeseensa, joten siltä saattaa puuttua tietoturvapäivityksiä. Tarkista palvelimen internetyhteys.",
      old: "Novogent ei ole löytänyt kuukausiin mitään uutta. Jos tiedät, että uudempi versio on olemassa, tämä palvelin ei ehkä saa siihen yhteyttä.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Kiireellinen tietoturvapäivitys",
      security: "Tietoturvapäivitys",
      ordinary: "Uusi versio",
    },
    when: "Asentuu itsestään, kun Bottisi ovat saaneet työnsä valmiiksi. Aikaisintaan: {{from}}. Viimeistään: {{latest}}.",
    postponed:
      "Lykätty. Asentuu myöhemmin itsestään. Aikaisintaan: {{from}}. Viimeistään: {{latest}}.",
    hold: {
      ordinary: "Voit asentaa sen, kun sinulle sopii.",
      hermes:
        "Tarvitaan Hermeksen versio {{hermes}} tai uudempi. Päivitä ensin Hermes alempana. Hermeksen päivitystä ei voi kumota, joten Novogent ei tee sitä itsestään.",
      shared:
        "Toinen Novogent tällä tietokoneella käyttää samaa Hermestä, joten päivitys ei asennu itsestään. Valitse sopiva hetki ja asenna se tästä.",
      off: "Automaattinen asennus on pois käytöstä, joten päivitys odottaa sinua.",
      takenBack: "Joku palasi tätä edeltävään versioon, joten päivitys ei asennu itsestään.",
      failed:
        "Asennus on epäonnistunut useita kertoja, joten Novogent ei yritä sitä enää itsestään.",
    },
    way: {
      container:
        "Tämä Novogent on käynnistetty Docker-levykuvasta. Saat uudet versiot päivittämällä levykuvan siellä, missä ylläpidät sitä.",
      noService:
        "Tällä palvelimella ei ole taustapalvelua, joten se ei voi käynnistää itseään uudelleen. Saat uudet versiot suorittamalla palvelimella komennon novogent update.",
      development: "Tämä on kehitysversio. Se saa uudet versiot koodinsa mukana.",
      workspace:
        "Tämän palvelimen ensimmäinen työtila huolehtii kaikkien työtilojen päivityksistä. Näet ne sen asetuksissa.",
    },
    notes: "Mikä muuttuu",
    install: "Asenna nyt",
    postpone: "Lykkää päivällä",
    installHint:
      "Novogent on asennuksen ajan poissa käytöstä minuutin tai pari. Bottisi jatkavat töitään.",
    failedAction: "Toiminto ei onnistunut. Sivu näyttää nyt ajantasaisen tilanteen.",
    running: {
      starting: "Asennetaan Novogent {{version}}. Valmistellaan…",
      downloading: "Asennetaan Novogent {{version}}. Ladataan…",
      checking: "Asennetaan Novogent {{version}}. Tarkistetaan ladattua tiedostoa…",
      installing: "Asennetaan Novogent {{version}}. Novogent on poissa käytöstä minuutin tai pari…",
    },
    lastDone: "Novogent {{version}} asennettiin {{time}}.",
    lastFailed: "Novogentin version {{version}} asennus epäonnistui {{time}}. {{why}}",
    why: {
      busy: "Varmuuskopiointi tai jokin muu muutos oli kesken. Novogent yrittää uudelleen.",
      download: "Lataus jäi kesken.",
      refused: "Ladattu tiedosto ei ollut allekirjoitettu versio, joten sitä ei käytetty.",
      hermes: "Hermes on liian vanha tälle versiolle.",
      update: "Aiempi versio on yhä käytössä.",
      interrupted: "Asennus keskeytyi, ja aiempi versio on yhä käytössä.",
    },
    automatic: "Asenna tietoturvapäivitykset automaattisesti",
    automaticHint:
      "Saat viestin ennen jokaista asennusta ja sen jälkeen. Muut päivitykset odottavat, kunnes asennat ne.",
    automaticFailed: "Muutos ei tallentunut. Yritä uudelleen.",
    tell: {
      willTitle: "Novogent {{version}} korjaa tietoturvaongelman",
      willBody:
        "Se asentuu itsestään, kun Bottisi ovat saaneet työnsä valmiiksi. Aikaisintaan: {{from}}. Viimeistään: {{latest}}. Voit lykätä asennusta kohdassa Asetukset > Palvelin.\n\n{{notes}}",
      newTitle: "Novogent {{version}} on julkaistu",
      newBody: "Asenna se kohdassa Asetukset > Palvelin, kun sinulle sopii.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} korjaa tietoturvaongelman ja tarvitsee sinua",
      needs: {
        hermes:
          "Tarvitaan Hermeksen versio {{hermes}} tai uudempi. Hermeksen päivitystä ei voi kumota. Avaa Asetukset > Palvelin, päivitä ensin Hermes ja asenna sitten Novogent.",
        shared:
          "Toinen Novogent tällä tietokoneella käyttää samaa Hermestä, joten päivitys ei asennu itsestään. Valitse sopiva hetki ja asenna se kohdassa Asetukset > Palvelin.",
        off: "Automaattinen asennus on pois käytöstä. Asenna päivitys kohdassa Asetukset > Palvelin.",
        container:
          "Tämä Novogent on käynnistetty Docker-levykuvasta. Päivitä levykuva siellä, missä ylläpidät sitä.",
        noService: "Asenna päivitys suorittamalla palvelimella komento novogent update.",
      },
      doneTitle: "Novogent {{version}} on asennettu",
      doneBody: "Se korvasi version {{from}}. Kaikki toimii taas.",
      failedTitle: "Novogentin versiota {{version}} ei voitu asentaa",
      failedBody:
        "Versio {{from}} on yhä käytössä, eikä Novogent yritä asennusta enää itsestään. Kohdassa Asetukset > Palvelin näkyy, mitä tapahtui.",
      failedAgain:
        "Versio {{from}} on yhä käytössä. Novogent yrittää asennusta uudelleen itsestään. Kohdassa Asetukset > Palvelin näkyy, mitä tapahtui.",
      quietTitle: "Novogentilta saattaa puuttua päivityksiä",
      quietBody:
        "Tämä palvelin ei ole saanut pitkään aikaan uutta tietoa päivityksistä. Syy näkyy kohdassa Asetukset > Palvelin.",
    },
  },
  hermesUpdate: {
    start: "Päivitä",
    startUntested: "Päivitä silti",
    untested:
      "Hermes {{version}} on julkaistu, mutta sitä ei ole vielä testattu tämän Novogentin kanssa",
    untestedAny:
      "Uudempi Hermes on julkaistu, mutta sitä ei ole vielä testattu tämän Novogentin kanssa",
    untestedHint:
      "Testattu versio tulee Novogentin päivityksen mukana. Jos päivität Hermeksen nyt, osa Novogentista voi lakata toimimasta, eikä Novogent voi palauttaa vanhaa Hermestä.",
    ahead: "Hermes {{version}} on uudempi kuin versio, jonka kanssa tämä Novogent on testattu",
    aheadFine:
      "Kaikki Novogentin käyttämät toiminnot ovat edelleen tallella. Jos Hermeksen toimintatapa on muuttunut, se ei näy tässä.",
    aheadUnknown:
      "Novogent ei voinut tarkistaa, ovatko kaikki sen käyttämät toiminnot edelleen tallella.",
    aheadAffected:
      "Nämä eivät ehkä toimi, ennen kuin Novogent päivitetään: {{parts}}. Hermes ei enää tarjoa jotakin, mitä ne tarvitsevat.",
    part: {
      connection: "yhteys Hermekseen",
      plugin: "Novogentin lisäosa Hermeksessä",
      chat: "keskustelu",
      bots: "Botit",
      groups: "ryhmät",
      models: "mallit ja tilit",
      connections: "yhteydet",
      passwords: "salasanat ja avaimet",
      abilities: "osaaminen",
      tasks: "tehtävät",
      routines: "rutiinit",
      memory: "muisti",
      files: "tiedostot",
      messaging: "viestisovellukset",
      computer: "Bottien tietokone",
      voice: "ääni",
      apps: "sovellukset",
      settings: "palvelimen asetukset",
    },
    starting: "Aloitetaan päivitystä…",
    waiting: "Odotetaan, että työ valmistuu: {{names}}. Hermes ei muuta mitään sitä ennen.",
    waitingAnyone:
      "Odotetaan, että käynnissä oleva työ valmistuu. Hermes ei muuta mitään sitä ennen.",
    waitLeft_one: "Jos työ kestää yli {{count}} minuutin, päivitys keskeytyy eikä mikään muutu.",
    waitLeft_other: "Jos työ kestää yli {{count}} minuuttia, päivitys keskeytyy eikä mikään muutu.",
    stopWork: "Pysäytä työt ja päivitä nyt",
    cancel: "Peruuta päivitys",
    cancelling: "Peruutetaan päivitystä…",
    updating: "Päivitetään Hermestä…",
    fitting: "Hermes on päivitetty. Novogent valmistautuu käyttämään sitä…",
    steps: "Hermeksen vaiheet",
    passed: "Tämä vaihtoehto ei ole enää käytettävissä.",
    restarting: "Uusi Hermes on asennettu. Novogent käynnistyy uudelleen ja ottaa sen käyttöön…",
    restartingVersion:
      "Hermes {{version}} on asennettu. Novogent käynnistyy uudelleen ja ottaa sen käyttöön…",
    done: "Uusi Hermes on valmis, ja Bottisi ovat taas tavoitettavissa.",
    doneVersion: "Hermes {{version}} on valmis, ja Bottisi ovat taas tavoitettavissa.",
    note: "Hermes jätti sinulle yhden asian tehtäväksi:",
    notReached:
      "Hermes päivitettiin, mutta Novogent ei saa siihen vielä yhteyttä. Yhteyden korjaaminen auttaa.",
    failed: "Päivitys jäi kesken. Jos jokin Botti ei vastaa, korjaa yhteys.",
    refused: "Hermes ei aloittanut päivitystä.",
    lost: "Novogent ei enää tiedä, missä vaiheessa päivitys on. Tarkista hetken päästä uudelleen, ja jos jokin Botti ei vastaa, korjaa yhteys.",
    cancelled: "Päivitys peruutettiin. Mikään ei muuttunut.",
    notInstalled:
      "Tätä palvelinta ei ole asennettu niin, että Novogent voisi päivittää sen, joten Hermes päivitetään siellä, minne se on asennettu.",
    elsewhere:
      "Tämä Hermes päivittyy ympäristönsä mukana, esimerkiksi kontin levykuvan päivityksessä, ei täältä.",
    hermesSays: "Hermeksen viesti",
  },
  whatsNew: {
    title: "Mitä uutta",
    heading: "Uutta: Novogent {{version}}",
    intro: "Novogent on päivitetty. Tässä uudistukset.",
    row: "Mitä uutta",
    rowHint: "Mitä tämä Novogentin versio toi tullessaan",
    done: "Selvä",
    open: "Avaa",
    notes: {
      makingBot: {
        title: "Seuraa, kun uusi Botti valmistuu",
        body: "Kun Hermes ottaa uutta Bottia käyttöön, sen sivulla näkyy jokainen vaihe sitä mukaa kuin se valmistuu. Voit poistua sivulta, Botti valmistuu silti.",
      },
      languageLook: {
        title: "Oma kieli ja ulkoasu alusta asti",
        body: "Uusi henkilö valitsee ensimmäiseksi laitteensa kielen ja ulkoasun. Oletuksena on laitteen oma kieli tai sen puuttuessa englanti.",
      },
      securityUpdates: {
        title: "Tietoturvapäivitykset asentuvat itsestään",
        body: "Novogent asentaa nyt tietoturvapäivityksensä itse ja kertoo niistä omistajalle. Jos se ei onnistu, esimerkiksi Dockerissa, omistaja saa ilmoituksen, jossa on ohjeet. Omistaja voi poistaa toiminnon käytöstä kohdassa Asetukset > Palvelin.",
      },
      botsCall: {
        title: "Botit voivat soittaa sinulle",
        body: "Botti voi soittaa sinulle Novogentissa, kun olet pyytänyt sitä tai kun asia on tärkeä. Sinä valitset, mitkä Botit saavat soittaa ja milloin.",
      },
      setupInChat: {
        title: "Käyttöönotto Botin kanssa keskustellen",
        body: "Pääbotti opastaa omistajan käyttöönoton läpi keskustelussa ja hoitaa luvan saatuaan suurimman osan itse.",
      },
      designedCards: {
        title: "Boteilta entistä kauniimpia kortteja",
        body: "Botin vastaukseensa piirtämä sisältö on nyt kortilla, jossa on tilaa reunoilla sekä omat fontit ja kuvakkeet. Botit lähtevät liikkeelle viidestätoista valmiista mallipohjasta ja saavat tiedon, jos teksti oli vaikealukuista tai ei mahtunut kortille.",
      },
      cardsEverywhere: {
        title: "Piirretyt kortit näkyvät heti",
        body: "Botin piirtämä kortti ei enää odota fontteja tai tyylejä muilta sivustoilta, ja se näkyy myös, kun avaat Novogentin osoitteessa ilman https-yhteyttä.",
      },
      repliesStay: {
        title: "Vastaukset pysyvät paikoillaan",
        body: "Vastaus tai siitä koko näytölle avaamasi sivu ei enää sulkeudu tai katoa hetkeksi, kun Botin seuraava vastaus alkaa heti sen perään.",
      },
      onAMac: {
        title: "Testattu Macilla",
        body: "Novogentia on nyt käytetty Macilla, jossa on Applen siru: työpöytäsovellusta, taustalla toimivaa palvelinta, sen päivityksiä ja Cloudflare Tunnelia.",
      },
      pullToRefresh: {
        title: "Lataa sivu uudelleen vetämällä",
        body: "Kun sovellus on lisätty puhelimen aloitusnäyttöön, vedä sivua ylhäältä alas, niin siitä latautuu uusin versio.",
      },
      pagesAfterUpdate: {
        title: "Sivut avautuvat päivityksen jälkeen",
        body: "Ennen päivitystä auki jäänyt sivu lataa uuden version itsestään eikä enää pysähdy virheeseen.",
      },
      memoryCap: {
        title: "Muisti toimii useammilla malleilla",
        body: "Muisti pyytää nyt jokaiselta mallilta vastauksen sen omalla tavalla, joten esimerkiksi DeepSeek osaa poimia, mitä keskusteluista voi oppia.",
      },
      notePlaces: {
        title: "Ilmoitukset vievät oikeaan paikkaan",
        body: "Ilmoitus Botin vastauksesta avaa keskustelun juuri sen vastauksen kohdalta, myös puhelimen aloitusnäyttöön lisätyssä sovelluksessa. Pyyntö ottaa tietokoneen ohjaus avautuu suoraan pyyntöön.",
      },
      memoryFormat: {
        title: "Muisti oppii useammilla malleilla",
        body: "Jos muistin malli ei hyväksy pyydettyä vastausmuotoa, se vastaa nyt ilman sitä. Näin keskusteluista opitut asiat jäävät muistiin.",
      },
      liveChat: {
        title: "Vastauksia voi seurata",
        body: "Vastaus näkyy sitä mukaa kuin Botti kirjoittaa sitä, myös puhelimessa. Muokattu viesti näkyy heti, ja Botin vaiheiden tekstit voi kopioida.",
      },
      pauseAll: {
        title: "Keskeytä kaikki",
        body: "Yksi kytkin pysäyttää kaikki Botit: rutiinit ja uudet työt odottavat, kunnes joku jatkaa, ja jo käynnissä oleva työ tehdään loppuun.",
      },
      forYou: {
        title: "Sinulle-sivu on nyt luettelo",
        body: "Sinua odottavat asiat ovat yhdessä luettelossa, uusin ensin. Jokainen avautuu luettelon viereen, ja siinä voit vastata ja kumota vastauksesi.",
      },
      views: {
        title: "Näkymät Botin tiedoille",
        body: "Botit voivat näyttää tuloksia vastauksissaan tallennetun näkymän avulla. Avaa Näkymät, kun haluat katsella tai poistaa työtilasi näkymiä.",
      },
      calls: {
        title: "Puhelussa Botti kuulee sinut heti",
        body: "Botti kuulee puhelussa sanasi sitä mukaa kuin puhut, vastaa kielelläsi ja alkaa puhua jo ennen kuin koko ääni on valmis.",
      },
      planBudget: {
        title: "Mitä tilauksesta on jäljellä",
        body: "Jos Botin käyttö veloitetaan tilauksesta, Budjetti-sivulla näkyy, paljonko tilauksesta on jäljellä.",
      },
      restoreBackup: {
        title: "Palauta varmuuskopio sovelluksessa",
        body: "Sinä tai Botti voitte palauttaa työtilan varmuuskopiosta Varmuuskopiointi-sivulla.",
      },
      usageHistory: {
        title: "Käyttöhistoria",
        body: "Bottien kulut ja käytetyt tokenit palvelun, mallin ja Botin mukaan 7, 30 tai 90 päivältä.",
      },
      pageLinks: {
        title: "Linkit oikealle sivulle",
        body: "Kun Botti ohjaa sinut johonkin asetukseen, linkki avaa oikean sivun sovelluksessa. Yksinään seisova linkki näkyy korttina.",
      },
      reviews: {
        title: "Käy Botin vaihtoehdot läpi yksitellen",
        body: "Hyväksy, muuta kommentilla tai ohita jokainen vaihtoehto, jonka Botti pyytää sinua tarkistamaan, ja lähetä kaikki kerralla.",
      },
      tasksLine: {
        title: "Botin avoimet tehtävät keskustelun yhteydessä",
        body: "Viestikentän yläpuolisella rivillä näkyy, mitä Botilla on vielä tekemättä. Jokainen tehtävä avautuu siitä.",
      },
      learning: {
        title: "Valitse, miten Botti oppii",
        body: "Botin muistisivulla voit ottaa oma-aloitteisen oppimisen käyttöön tai pois käytöstä tai pyytää Bottia kysymään, ennen kuin se painaa jotain mieleen.",
      },
      filePanel: {
        title: "Tiedostot avautuvat keskustelun viereen",
        body: "Botin luovuttama tiedosto avautuu sivupaneeliin, joten voit lukea sen poistumatta keskustelusta.",
      },
    },
  },
  about: {
    title: "Tietoja",
    versionRow: "Versio",
    hermes: "Hermes",
    connection: "Yhteys",
    connected: "Yhdistetty",
    notConnected: "Ei yhteyttä",
    chats: "Missä keskustelusi ovat",
    chatsLine: "Hermeksessä tällä palvelimella.",
    license: "Lisenssi",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Kaupalliseen käyttöön tarvitaan Novogentin kaupallinen lisenssi.",
    diagnostics: "Lataa diagnostiikkatiedosto",
    diagnosticsPreparing: "Valmistellaan…",
    diagnosticsFooter:
      "Versiot ja asetukset tukea varten. Avaimista näkyy vain, onko ne asetettu, eikä mukana ole viestejä, muistia tai tiedostoja. Mitään ei lähetetä minnekään.",
    diagnosticsFailed: "Diagnostiikkatiedostoa ei voitu luoda. Yritä uudelleen.",
  },
};
