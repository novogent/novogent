import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "kyllä",
    no: "ei",
    cancelled:
      "Keskeytetty. Jo valmiit vaiheet jäävät voimaan. Jatka suorittamalla komento uudelleen.",
    needsAnswer:
      "Kysymykseen ”{{question}}” ei ole vastausta. Suorita komento päätteessä tai anna vastaus valitsimena (novogent help).",
  },
  companion: {
    title: "Yhdistä Hermes olemassa olevaan työtilaan",
    origin:
      "Anna työtilan HTTPS-osoite. Itse palvelimella voit käyttää osoitetta http://127.0.0.1 ja palvelimen porttia.",
    name: "Anna tämän tietokoneen Hermes-asennukselle nimi. Samalla nimellä voit yhdistää sen uudelleen.",
    invalidName:
      "Käytä 1–32 merkkiä: pieniä kirjaimia a–z, numeroita tai yhdysmerkkejä. Aloita kirjaimella tai numerolla.",
    invalidOrigin: "Anna pelkkä työtilan osoite. Etäyhteys vaatii HTTPS:n.",
    secret:
      "Anna kertakäyttöinen pariliitoskoodi, jonka löydät työtilastasi kohdasta Asetukset > Palvelin.",
    code: "Anna pariliitoskoodi kokonaan.",
    restore: "Palautetaanko kadonnut Hermes-asennus työtilan varmuuskopiosta tälle tietokoneelle?",
    renewCode:
      "Hanki kadonneelle asennukselle uusi koodi kohdassa Asetukset > Palvelin ja anna se tähän. Koodi kertoo, mistä työtilasta on kyse.",
    backupFile: "Anna koko polku omistajan .age-varmuuskopioon tällä tietokoneella.",
    invalidFile: "Anna koko polku olemassa olevaan .age-tiedostoon.",
    installation:
      "Kopioi kadonneen asennuksen tunnus kohdasta Asetukset > Palvelin ja anna se tähän.",
    invalidInstallation: "Anna asennuksen tunnus kokonaan, yhdysmerkit mukaan lukien.",
    restoring: "Palautetaan valittua Hermes-asennusta",
    restoreFailed:
      "Asennusta ei voitu palauttaa. Tarkista varmuuskopio, työtila ja asennuksen tunnus. Jos haluat palauttaa muualle, käytä uutta nimeä.",
    incomplete:
      "Kansiossa on jo tietoja. Palauta varmuuskopio aloittamalla alusta nimellä, joka ei ole käytössä.",
    retry:
      "Tämä asennus odottaa pariliitosta. Avaa asennusohjelma, käytä samaa nimeä ja työtilan osoitetta ja hanki asennukselle uusi koodi kohdassa Asetukset > Palvelin.",
    foreign: "Nimi kuuluu toiselle työtilalle. Valitse uusi nimi.",
    busy: "Hermes-asennuksen pariliitos tai huolto on jo käynnissä. Odota, että se valmistuu.",
    protected: "Kansiossa on erillisiä Hermes-asennuksia. Poista Novogent poistamatta sen tietoja.",
    options:
      "Tätä yhteyttä voi huoltaa päivittämättä Hermestä ja poistamatta sen tietoja. Jätä pois valitsimet --hermes ja --purge.",
    missing:
      "Tällä nimellä ei löytynyt asennusta, jolla on pariliitos. Tarkista nimi tai muodosta Hermeksen pariliitos uudelleen.",
    incompatible:
      "Tämä asennus tarvitsee Hermeksen version {{min}} tai uudemman ja sen yhdyskäytäväasiakkaan. Tarkista tälle tietokoneelle asennettu versio.",
    working:
      "Ei voitu varmistaa, että Botit ovat vapaana. Tarkista Hermes ja odota, että käynnissä olevat työt valmistuvat.",
    older:
      "Paketti on vanhempi kuin asennettu versio. Käytä komentoa rollback samalla asennuksen nimellä.",
    affected: "Muutos vaikuttaa näihin Botteihin asennuksessa {{name}}: {{bots}}.",
    maintained: "{{name}} on taas yhteydessä työtilaan. Käytössä on Novogent {{version}}.",
    removed:
      "Yhteyspalvelu ja asennetut versiot poistettu. Hermeksen kotikansio, pariliitos ja työtila ovat tallella.",
    maintenanceFailed:
      "Huolto ei onnistunut. Tarkista asennuksen tiedostot ja yhteys työtilaan, ennen kuin yrität uudelleen.",
    recovered:
      "Edellinen versio palautettiin. Yritä muutosta uudelleen suorittamalla komento vielä kerran.",
    recoveryFailed:
      "Palautus jäi kesken. Tarkista Hermes ja yhteys työtilaan ja suorita sitten komento repair samalla nimellä.",
    unavailable: "Tällä tietokoneella ei voi käyttää taustapalveluja.",
    pairing: "Tarkistetaan työtilaa ja Hermes-asennusta",
    failed:
      "Yhteyttä ei voitu vahvistaa. Tarkista osoite ja pyydä työtilan omistajalta uusi koodi.",
    done: "Hermeksen pariliitos on muodostettu. Näet yhteyden tarkistusten tilan kohdassa Asetukset > Palvelin.",
  },
  help: {
    companion: "Yhdistä erillinen Hermes-asennus olemassa olevaan työtilaan",
    usage: "Käyttö: novogent <command> [valitsimet]",
    onboard: "Asenna Novogent tälle koneelle tai suorita asennus uudelleen",
    doctor: "Tarkista kone, sen Hermes ja asennus muuttamatta mitään",
    repair: "Etsi Hermes uudelleen ja korjaa se, mikä estää Novogentia saamasta siihen yhteyttä",
    status: "Näytä asennus ja tarkista, vastaako se",
    control: "Käynnistä palvelin (ja sen tunneli), pysäytä se tai käynnistä se uudelleen",
    logs: "Näytä palvelimen tuloste; -f seuraa sitä jatkuvasti, --tunnel näyttää tunnelin tulosteen",
    update:
      "Asenna tämä versio ja käynnistä uudelleen; päivittää ensin Hermeksen, jos versio vaatii sitä tai käytät valitsinta --hermes",
    updateCheck:
      "Kokeile päivitystä tietojen kopiolla ja kerro, mitä se tekisi; käynnissä oleva versio pysyy ennallaan",
    rollback: "Palaa versioon, joka oli asennettuna ennen tätä",
    connect: "Muuta sitä, miten Novogentiin saa yhteyden",
    quick: "Avaa väliaikainen julkinen osoite ilman Cloudflare-tiliä, kunnes painat Ctrl+C",
    serve: "Aja palvelinta tässä päätteessä (taustapalvelu käyttää tätä)",
    uninstall: "Poista taustapalvelut ja asennetut versiot; --purge poistaa myös tiedot",
    backup: "Varmuuskopioi koko asennus heti, samalla tavalla kuin ajastettu varmuuskopiointi",
    restore: "Korvaa tämän asennuksen tiedot varmuuskopiolla; kysyy sen palautusavaimen",
    options: "Valitsimet:",
    home: "Asennuksen kansio (oletus ~/.novogent)",
    lang: "Näiden viestien kieli",
    yes: "Älä kysy mitään, käytä joka kysymykseen oletusta",
    access: "Miten Novogentiin saa yhteyden, ilman kysymystä",
    memory: "Valmistele muistin Honcho Dockerissa tai jätä valmistelematta, ilman kysymystä",
  },
  system: {
    title: "Tämä kone",
    checking: "Tarkistetaan konetta",
    checked: "Kone tarkistettu",
    lowMemory: "Koneessa on alle 2 Gt muistia. Botit voivat toimia hitaasti tai pysähtyä.",
    lowDisk: "Levyllä on vapaata alle 5 Gt.",
    inContainer:
      "Tämä näyttää kontilta. Kontissa helpompi tapa on Novogentin levykuva (deploy/docker).",
  },
  node: {
    looking: "Etsitään Nodea, jolla Novogentin palvelin toimii",
    hermes: "Hermeksen Node {{version}}",
    system: "Tämän tietokoneen Node {{version}} ({{path}})",
    installing: "Pyydetään Hermestä asentamaan oma Nodensa",
    installFailed: "Hermes ei voinut asentaa Nodeaan (paluukoodi {{code}}).",
    missing:
      "Hermeksessä tai tällä tietokoneella ei ole Nodea {{min}} tai uudempaa, eikä Hermes voinut asentaa sitä.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Muisti: vapaana {{free}} Gt / {{total}} Gt",
    disk: "Levy: vapaana {{free}} Gt",
    service: "Taustapalvelut: {{manager}}",
    serviceNone:
      "Ei taustapalvelujen hallintaa; Novogent toimii vain niin kauan kuin pääte on auki",
    linger:
      "Käyttäjän {{user}} palvelut pysähtyvät, kun käyttäjä kirjautuu ulos. Pidä Novogent käynnissä suorittamalla kerran: sudo loginctl enable-linger {{user}}",
    container: "Käynnissä kontissa",
    root: "Käynnissä root-käyttäjänä. Tavallinen käyttäjätili on Boteille turvallisempi.",
    tools: "Löytyi: {{tools}}",
    hermesNone: "Koneella ei ole Hermestä",
    hermesBroken: "ei toimi: {{error}}",
    hermesMethod: "asennustapa {{method}}, kansio {{dir}}",
    hermesOld: "vanhempi kuin {{min}}, joka on vanhin Novogentin kanssa toimiva Hermes",
    hermesNoClient: "tässä Hermeksessä ei ole yhdyskäytäväasiakasta Nodelle; päivitä se",
    hermesDesktop: "Hermeksen työpöytäsovellus on asennettu: {{path}}",
    hermesContainer: "Hermes-kontti on käynnissä: {{name}}",
    homeMissing: "Kansiota {{path}} ei vielä ole",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agentti: {{names}}",
    homeProfiles_other: "{{count}} agenttia: {{names}}",
    homeModel: "Malli: {{model}} ({{provider}})",
    homeNoModel: "Mallia ei ole vielä valittu",
    homeGatewayUp: "Yhdyskäytävä käynnissä (v{{version}})",
    homeGatewayDown: "Yhdyskäytävä ei ole käynnissä",
    homePluginOn: "Novogentin lisäosa on käytössä ({{target}})",
    homePluginOff: "Novogentin lisäosa on linkitetty mutta pois käytöstä ({{target}})",
    homeBotMode: "Novogentin Botit ovat jo täällä",
  },
  hermes: {
    title: "Hermes",
    looking: "Etsitään Hermestä",
    shared:
      "Pysäytetty, koska Hermeksen muuttaminen voi keskeyttää töitä näissä asennuksissa: {{names}}. Tarkista ennen päivitystä tai korjausta, mitkä asennukset käyttävät samaa Hermestä.",
    unknown: "tunnistamaton paikallinen asennus",
    found_one: "Löytyi yksi Hermes",
    found_other: "Löytyi {{count}} Hermes-asennusta",
    oldQuestion: "Hermes {{version}} on vanhempi kuin {{min}}. Mitä tehdään?",
    update: "Päivitä tämä Hermes",
    install: "Asenna uusi Hermes sen virallisella asennusohjelmalla",
    stop: "Lopeta tähän",
    stopHint: "Asenna Hermes itse ja suorita tämä sitten uudelleen",
    missingQuestion: "Koneella ei ole Hermestä, jota Novogent voi käyttää. Asennetaanko se nyt?",
    namedBroken:
      "Novogentille valittu Hermes ei toimi ({{bin}}: {{problem}}). Mitään ei muutettu. Korjaa se tai valitse toinen Hermes ja suorita tämä sitten uudelleen.",
    namedNoClient:
      "Novogentille valitussa Hermeksessä ({{bin}}) ei ole yhdyskäytäväasiakasta Novogentille. Mitään ei muutettu. Päivitä se tai valitse toinen Hermes ja suorita tämä sitten uudelleen.",
    stopped: "Pysäytetty. Asenna Hermes ({{url}}) ja suorita sitten novogent onboard uudelleen.",
    stopped_app:
      "Pysäytetty. Asenna Hermes ({{url}}) ja sitten Novogent uudelleen tälle tietokoneelle.",
    updating: "Päivitetään Hermestä sen omalla päivitysohjelmalla",
    updateFailed: "Hermeksen päivitys päättyi koodiin {{code}}.",
    installing: "Suoritetaan Hermeksen asennusohjelmaa ({{url}})",
    installFailed: "Hermeksen asennusohjelma päättyi koodiin {{code}}.",
    installed: "Hermes asennettu",
    notSettled:
      "Asennuksen ja päivityksen jälkeenkään koneella ei ole Hermestä, jota Novogent voi käyttää. Lisätietoja: novogent doctor.",
    notSettled_app:
      "Asennuksen ja päivityksen jälkeenkään koneella ei ole Hermestä, jota Novogent voi käyttää. Katso valikosta Tämän tietokoneen Novogent > Tarkista tietokone.",
    preparing: "Valmistellaan työtilan Hermestä",
    prepared: "Hermes on valmis",
  },
  home: {
    title: "Hermeksen kotikansiot",
    question: "Missä työtilan Botit asuvat?",
    separate: "Omassa Hermes-kotikansiossaan (suositus)",
    separateHint: "{{path}}; oma Hermeksesi pysyy ennallaan",
    existing: "Sinun Hermeksessäsi",
    existingHint_one: "{{path}}; sen agentista tulee Botti",
    existingHint_other: "{{path}}; sen {{count}} agentista tulee Botteja",
    existingNew: "{{path}}, luodaan nyt",
    sharedGateway: "Hermeksesi yhdyskäytävä on käynnissä, ja myös Novogent käyttää sitä.",
  },
  workspace: {
    question: "Kansio Bottien tiedostoille ja projekteille",
    absolute: "Anna koko polku: alussa / tai Windowsissa aseman kirjain.",
    inRepository:
      "{{repository}} on git-repositorio. Siinä työskentelevät Botit pitäisivät sitä omana projektinaan.",
  },
  port: {
    invalid: "{{port}} ei ole portin numero (1–65535).",
    moved: "Portti {{from}} on varattu, joten Novogent käyttää porttia {{to}}.",
    busy: "Toinen ohjelma käyttää porttia {{port}}.",
  },
  access: {
    question: "Miten Novogentiin saa yhteyden?",
    addressUsed: "Toinen työtila käyttää tätä osoitetta. Valitse toinen isäntänimi.",
    invalidHostname: "Anna isäntänimi, esimerkiksi novogent.example.com, ilman alkua https://.",
    local: {
      label: "Vain tältä tietokoneelta",
      hint: "http://localhost; yhteyden muualta voi lisätä milloin tahansa kohdassa Asetukset > Etäkäyttö tai komennolla novogent connect",
      hint_app:
        "http://localhost; yhteyden muualta voi lisätä milloin tahansa valikosta Tämän tietokoneen Novogent",
    },
    lan: {
      label: "Lähiverkko",
      hint: "Saman verkon puhelimilla osoite on {{address}}",
      none: "Koneella ei ole lähiverkon osoitetta.",
      passkeys:
        "Selaimet sallivat pääsyavaimet ja ilmoitukset vain HTTPS-yhteydellä tai localhostissa. Lähiverkon osoitteessa kirjaudutaan salasanalla.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (suositus, kun yhteys otetaan muualta)",
      hint: "Kiinteä https-osoite omassa verkkotunnuksessasi ilman avointa porttia; vaatii Cloudflare-tilin, johon verkkotunnus on liitetty",
      hostname: "Osoite verkkotunnuksessasi",
      downloading: "Ladataan cloudflaredia",
      downloaded: "cloudflared ladattu",
      needsLogin:
        "Cloudflareen kirjautuminen vaatii selaimen. Suorita novogent connect päätteessä tai valitse tapa, joka käyttää tokenia (cloudflare-token).",
      loginNote:
        "Selaimeen avautuu Cloudflaren sivu: kirjaudu sisään, valitse verkkotunnus ja hyväksy. Jos selain ei avaudu, avaa linkki, jonka cloudflared tulostaa.",
      loginFailed: "Cloudflareen kirjautuminen jäi kesken.",
      downloadFailed: "cloudflaredia ei voitu ladata.",
      creating: "Otetaan tunnelia käyttöön",
      tunnelFailed: "Tunnelia ei voitu ottaa käyttöön.",
      routing: "Ohjataan osoitetta tunneliin",
      recordExists: "{{host}} osoittaa jo muualle. Ohjataanko se sen sijaan tähän tunneliin?",
      routeFailed: "DNS-tietuetta ei voitu luoda.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel tokenilla",
      hint: "Luo tunneli Cloudflaren hallintapaneelissa ja liitä sen token; selainta ei tarvita täällä",
      steps:
        "1. Avaa Cloudflaren hallintapaneelissa Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Lisää kohtaan Public hostname osoite ja aseta sen palveluksi {{service}}\n3. Kopioi token sivulla näkyvästä asennuskomennosta (pitkä teksti kohdan --token jälkeen).",
      token: "Tunnelin token",
      invalid: "Tämä ei näytä tunnelin tokenilta.",
    },
    tailscale: {
      label: "Tailscale (yksityinen verkko)",
      ready: "Tailnet-verkkosi laitteilla osoite on https://{{name}}",
      stopped: "Tailscale on asennettu, mutta yhteys puuttuu. Suorita ensin tailscale up.",
      missing: "Tailscalea ei ole asennettu (tailscale.com/download).",
      serving: "Otetaan tailnet-osoitetta käyttöön",
      serveFailed:
        "tailscale serve epäonnistui. HTTPS on ehkä otettava käyttöön tailnet-verkolle Tailscalen hallintapaneelissa, ja ilman sudoa Tailscale tarvitsee kerran komennon: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address: "Välityspalvelimen IP-osoite (Novogent luottaa kävijän tiedoissa vain siihen)",
      invalidAddress: "Anna IP-osoite, esimerkiksi 192.168.1.10.",
      label: "Oma verkkotunnus ja käänteinen välityspalvelin",
      hint: "Caddy, nginx, Traefik tai muu välityspalvelin tämän koneen edessä",
      url: "Osoite, josta Novogent avataan",
      invalid: "Anna koko osoite, esimerkiksi https://novogent.example.com.",
      remote:
        "Onko välityspalvelin toisella koneella? Silloin Novogent kuuntelee verkkoa eikä vain tätä konetta.",
      snippet: "Välityspalvelimen asetukset (tallennettu myös kansioon {{folder}})",
    },
  },
  app: {
    installing: "Asennetaan Novogentia",
    installed: "Novogent {{folder}} asennettu",
  },
  plugin: {
    enabling: "Otetaan Novogentin Hermes-lisäosaa käyttöön",
    enabled: "Lisäosa käytössä",
    keptFolder: "Lisäosan kansio jätettiin ennalleen",
    keptFolderNote:
      "Hermeksellä on jo oma plugins/novogent-kansio, joten se jätettiin ennalleen. Jos haluat käyttää tämän version lisäosaa, poista kansio ja suorita tämä uudelleen.",
    reloading: "Ladataan uutta lisäosaa Hermekseen",
    reloaded_one: "Uusi lisäosa on Hermeksessä käytössä yhdellä Botilla",
    reloaded_other: "Uusi lisäosa on Hermeksessä käytössä {{count}} Botilla",
    noGateway: "Hermeksen yhdyskäytävä ei ole käynnissä; se lataa uuden lisäosan käynnistyessään",
    notReloaded: "Hermekseen jäi edellinen lisäosa",
    reloadFailed:
      "Hermes käyttää edellistä lisäosaa, kunnes sen yhdyskäytävä käynnistyy uudelleen (hermes gateway restart). Botit, joita tämä koskee: {{bots}}.",
    reloadFailed_app:
      "Hermes käyttää edellistä lisäosaa, kunnes sen yhdyskäytävä käynnistyy uudelleen, esimerkiksi tietokoneen uudelleenkäynnistyksessä. Botit, joita tämä koskee: {{bots}}.",
  },
  gateway: {
    installing: "Otetaan Hermeksen yhdyskäytävää käyttöön taustapalveluna",
    installed: "Hermeksen yhdyskäytäväpalvelu on valmis",
    failed:
      "Hermeksen yhdyskäytäväpalvelua ei voitu ottaa käyttöön; Novogentin palvelin käynnistää yhdyskäytävän tarvittaessa",
    stopping: "Pysäytetään Novogentin Bottien Hermes-yhdyskäytävää",
    stopped: "Hermeksen yhdyskäytävä pysäytetty",
    notStopped:
      "Hermeksen yhdyskäytävä ei pysähtynyt; sen Botit jatkavat töitä, kunnes se sulkeutuu",
    checking: "Tarkistetaan, saako Novogent yhteyden Hermekseen",
    reachable: "Novogentilla on yhteys Hermekseen",
    unreachable: "Novogent ei saa yhteyttä Hermekseen",
    reasonTitle: "Hermeksen viesti",
    repairLater:
      "Botit eivät voi vastata, ennen kuin Novogent saa yhteyden Hermekseen. Kun yllä oleva syy on selvitetty, novogent repair tarkistaa ja korjaa yhteyden.",
    repairLater_app:
      "Botit eivät voi vastata, ennen kuin Novogent saa yhteyden Hermekseen. Kun yllä oleva syy on selvitetty, tarkista ja korjaa yhteys valikosta Tämän tietokoneen Novogent > Korjaa yhteys Hermekseen.",
  },
  service: {
    installing: "Otetaan taustapalvelua käyttöön",
    installed: "Taustapalvelu valmis ({{manager}})",
    starting: "Käynnistetään Novogentia",
    started: "Novogent käynnistetty",
    unavailable: "Koneella ei ole taustapalvelujen hallintaa. Käynnistä Novogent itse.",
    linger:
      "Käyttäjän {{user}} palvelut pysähtyvät, kun käyttäjä kirjautuu ulos. Pidä Novogent käynnissä suorittamalla kerran: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent pysyy käynnissä, vaikka kirjaudut ulos",
    runYourself: "Käynnistä Novogent komennolla",
  },
  health: {
    waiting: "Odotetaan palvelimen vastausta",
    up: "Palvelin vastaa (v{{version}})",
    timeout: "Palvelin ei vastannut 90 sekunnissa",
    failed: "Novogent ei käynnistynyt.",
    logsTitle: "Selvitä syy komennolla",
  },
  done: {
    title: "Novogent on valmis",
    open: "Avaa {{url}}",
    addresses: "Novogent vastaa myös näissä osoitteissa:",
    ownerLink: "Luo työtilan omistajan tili tästä linkistä, jossa käyttöönottokoodi on valmiina:",
    ownerCode: "Käyttöönottokoodi, jos kirjoitat osoitteen itse: {{code}}",
    model:
      "Sitten sovellus pyytää yhdistämään mallipalvelun tilin, ja ensimmäinen Botti odottaa keskustelussaan.",
    connectLater: "Yhteys puhelimesta tai muualta: novogent connect",
    outro: "Valmis.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} on jo asennettu kansioon {{home}}. Työtilan tiedot säilyvät, ja vain se muuttuu, minkä valitset.",
    applying: "Asennetaan",
    stopped: "Asennus keskeytetty.",
  },
  doctor: {
    title: "Novogentin tarkistus",
    noInstall: "Novogentia ei ole vielä asennettu kansioon {{home}} (novogent onboard).",
    noInstall_app: "Novogentia ei ole vielä asennettu kansioon {{home}}.",
    done: "Tarkistus valmis, mitään ei muutettu.",
  },
  status: {
    title: "Asennus",
    version: "Versio {{version}} ({{root}})",
    address: "Osoite: {{url}}",
    access: "Yhteystapa: {{kind}}",
    workspace: "Työkansio: {{path}}",
    hermes: "Hermes: {{bin}}, kotikansio {{home}}",
    server: "Palvelimen taustapalvelu: {{state}}",
    tunnel: "Tunnelin taustapalvelu: {{state}}",
    noService: "Ei taustapalvelua, käynnistetään käsin",
    up: "Vastaa (v{{version}})",
    down: "Ei vastaa",
    ownerLink: "Omistajan tilin luonti (ensimmäiseen tiliin asti): {{link}}",
    memory: "Muisti (Honcho): {{url}}, {{state}}",
    memoryUp: "käynnissä",
    memoryDown: "pysäytetty",
    memoryUnknown: "Docker ei vastaa",
    kinds: {
      local: "vain tältä tietokoneelta",
      lan: "lähiverkko",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel tokenilla",
      tailscale: "Tailscale",
      proxy: "oma verkkotunnus ja käänteinen välityspalvelin",
    },
  },
  manage: {
    notInstalled: "Novogentia ei ole asennettu kansioon {{home}} (novogent onboard).",
    notInstalled_app: "Novogentia ei ole asennettu kansioon {{home}}.",
    noService: "Asennuksella ei ole taustapalvelua. Käynnistä se komennolla novogent serve.",
    noService_app:
      "Asennus toimii ilman taustapalvelua, joten sovellus ei voi käynnistää tai pysäyttää sitä.",
    started: "Käynnistetty",
    stopped: "Pysäytetty",
    restarted: "Käynnistetty uudelleen",
    restartYourself:
      "Ota uusi versio käyttöön käynnistämällä käynnissä oleva novogent serve uudelleen.",
    restartYourself_app:
      "Ota uusi versio käyttöön käynnistämällä Novogent uudelleen siellä, missä se on käynnissä.",
  },
  memory: {
    ask: "Otetaanko muisti käyttöön tällä tietokoneella? Novogent lataa nyt muistipalvelu Honchon Dockeriin ja käynnistää sen, kun olet valinnut muistin mallit sovelluksessa.",
    preparing: "Ladataan muistin Honchoa (ensimmäisellä kerralla muutama minuutti)",
    prepared: "Muistin Honcho ladattu",
    turnOn:
      "Ota muisti käyttöön sovelluksessa: valitse muistin mallit kohdassa Asetukset > Muisti ja sitten ”Ota muisti käyttöön”.",
    elsewhere:
      "Muisti toimii Honcholla. Linuxissa ja macOS:ssä Novogent ottaa sen käyttöön itse; täällä voit yhdistää oman Honchosi sovelluksessa kohdassa Asetukset > Muisti.",
    docker: {
      missing:
        "Muisti toimii Dockerissa ajettavalla Honcholla, eikä tällä tietokoneella ole Dockeria. Asenna Docker ja Compose ja ota muisti sitten käyttöön sovelluksessa kohdassa Asetukset > Muisti.",
      stopped:
        "Muisti toimii Dockerissa ajettavalla Honcholla, eikä Docker ole käynnissä. Käynnistä Docker ja ota muisti sitten käyttöön sovelluksessa kohdassa Asetukset > Muisti.",
      denied:
        "Muisti toimii Dockerissa ajettavalla Honcholla, eikä Docker päästä tätä käyttäjää sisään. Lisää käyttäjä docker-ryhmään ja ota muisti sitten käyttöön sovelluksessa kohdassa Asetukset > Muisti.",
    },
    problems: {
      unsupported: "Novogent ottaa muistin Honchon käyttöön itse vain Linuxissa ja macOS:ssä.",
      noDocker: "Docker ja Compose puuttuvat.",
      dockerStopped: "Docker ei ole käynnissä.",
      dockerDenied: "Docker ei päästä tätä käyttäjää sisään.",
      portsBusy: "Toinen ohjelma käyttää portteja, jotka muistin Honcho tarvitsee.",
      download:
        "Muistin Honchoa ei voitu ladata. Yritä uudelleen sovelluksessa: Asetukset > Muisti.",
      start: "Muistin Honcho ei käynnistynyt.",
      timeout: "Muistin Honcho ei vastannut ajoissa.",
      database: "Muistin tietokantaa ei voitu lukea tai kirjoittaa.",
    },
    failed:
      "Muistin Honchoa ei voitu valmistella. Yritä uudelleen sovelluksessa: Asetukset > Muisti.",
    updating: "Päivitetään muistin Honchoa",
    updated: "Muistin Honcho on ajan tasalla",
    updateFailed: "Muistin Honcho jäi päivittämättä",
    updateFailedNote:
      "Muistin Honcho toimii edelleen aiemmalla versiollaan. Tarkista, että Docker on käynnissä, ja päivitä uudelleen.",
  },
  update: {
    title: "Päivitetään Novogentia",
    done: "Päivitetty.",
    same: "Novogent {{version}} käyttää jo tätä koontiversiota.",
    older:
      "Paketissa on {{version}}, joka on vanhempi kuin asennettu {{installed}}. Aiempaan versioon pääset komennolla novogent rollback.",
    older_app:
      "Sovelluksessa on {{version}}, joka on vanhempi kuin asennettu {{installed}}. Aiempaan versioon pääset valikosta Tämän tietokoneen Novogent > Palaa edelliseen versioon.",
    busy: "Varmuuskopiointi tai palautus on käynnissä. Päivitä, kun se on valmis.",
    checkTitle: "Tarkistetaan päivitystä versioon Novogent {{version}}",
    checkInstalled: "Uuden version paketit asentuvat",
    checkBefore: "Ennen päivitystä",
    checkOneWay:
      "Päivitys antaa Boteille uudet tunnisteet, eikä novogent rollback voi kumota sitä, kun se on onnistunut. Kopioi ensin tämän tietokoneen levy.",
    checkHermes: "Päivitys tuo myös Hermeksen uusimman version, eikä sitä voi perua.",
    checkUntried:
      "Tarkistus ei voi kokeilla uuden version käynnistymistä. Jos se ei käynnisty, päivitys palauttaa tämän version.",
    checkDone:
      "Päivitys onnistuu tietojesi kopiolla. Mikään ei muuttunut: Novogent {{version}} pysyi käynnissä. Asenna päivitys komennolla novogent update.",
    checkFailed:
      "Päivitys pysähtyisi tähän. Mikään ei muuttunut: Novogent {{version}} pysyi käynnissä.",
    diskFilled:
      "Levy täyttyi, kun muistin tietokantaa tallennettiin. Vapauta tilaa ja päivitä uudelleen.",
    noRoom: "Päivitys tarvitsee tälle levylle vapaata tilaa {{needed}}, ja sitä on {{free}}.",
    hermesNeeded:
      "Tämä versio tarvitsee Hermeksen {{min}} tai uudemman, ja asennettuna on {{version}}. Hermes päivitetään, kun uutta versiota on kokeiltu tietojesi kopiolla.",
    hermesOld:
      "Hermes on edelleen versiossa {{version}}, ja tämä Novogentin versio tarvitsee version {{min}} tai uudemman. Novogentia ei muutettu. Päivitä Hermes ja sitten Novogent uudelleen.",
    hermesUntested:
      "Tätä Novogentin versiota ei ole vielä testattu Hermeksen version {{version}} kanssa; uusin testattu on {{tested}}. Kohdasta Asetukset > Palvelin näet, vaikuttaako se johonkin Novogentin osaan.",
    stopping: "Pysäytetään palvelinta",
    stopped: "Palvelin pysäytetty",
    saving: "Tallennetaan tietokantaa nykyisellään",
    saved: "Tietokanta tallennettu tiedostoon {{file}}",
    savingMemory: "Tallennetaan muistin tietokantaa",
    memorySaved: "Muistin tietokanta tallennettu tiedostoon {{file}}",
    memoryNotSaved:
      "Muistin tietokantaa ei voitu tallentaa, joten muisti pysyy tällä kertaa nykyisessä versiossaan.",
    memoryKept:
      "Muisti pysyy nykyisessä versiossaan, koska sen tietokantaa ei voitu ensin tallentaa.",
    trying: "Kokeillaan uuden version tietokantamuutoksia kopiolla",
    tried_one: "Yksi tietokantamuutos onnistuu ongelmitta",
    tried_other: "{{count}} tietokantamuutosta onnistuu ongelmitta",
    noChanges: "Tämä versio ei muuta tietokantaa",
    transferring: "Tarkistetaan Bottien tunnisteita ja työtilan tietoja",
    transferred: "Työtilan tiedot ja Bottien kytkennät tarkistettu",
    incompatible:
      "Tämä koontiversio ei voi avata kaikkia työtiloja. Valitse sellainen, joka tukee niitä.",
    protected: "Asennuksessa on muitakin työtiloja. Poista asennus poistamatta niiden tietoja.",
    savedTransfer:
      "Tälle koontiversiolle on jo aiempi tietokanta. Sen palautustiedostot säilytettiin.",
    uncertain:
      "Kaikkia tietoja ei voitu vahvistaa. Käytä alkuperäistä Hermes-asennusta, Bottien historiaa ja työkansiota.",
    unverified: {
      home: "{{subject}} ei ole sama, jolla asennus otettiin käyttöön. Palauta alkuperäinen Hermes-kotikansio, lisäosan linkki ja työkansio ja päivitä uudelleen.",
      renamed:
        "{{subject}}-botilla oli aiemmin toinen nimi, joten sen vanhoja tietoja ei voi erottaa toisen Botin tiedoista.",
      older:
        "{{subject}} on vanhempi kuin samanniminen Botti, joten se voi kuulua aiemmalle Botille. Myös kopioitu tai palautettu Hermes-kotikansio näyttää tietojaan uudemmalta.",
      history:
        "{{subject}}-botille kirjatut toiminnot ovat toisen Botin historiassa, joten ne voivat kuulua sille.",
      folder: "{{subject}} on linkki. Laita sen tilalle itse kansio ja päivitä uudelleen.",
      database: "Tietokanta ei ole julkaistun version kirjoittama ({{subject}}).",
      record: "Tätä tietoa ei voitu lukea: {{subject}}.",
      changed: "{{subject}} muuttui päivityksen aikana. Päivitä uudelleen.",
    },
    deletedBots:
      "Poistettujen Bottien tiedot ja tiedostot säilytettiin niiden omilla tunnisteilla: {{names}}.",
    severalPeople:
      "Jokaisella on nyt omat keskustelunsa. Tähänastiset keskustelut jäävät ensimmäiselle omistajalle, ja kaikki muut tilit voivat keskustella jokaisen Botin kanssa ja antaa sille töitä. Voit muuttaa tätä kohdassa Asetukset > Ihmiset.",
    unclaimed_one:
      "Yhden rutiinin tai kortin tekijä ei ole tiedossa, joten se saa toistaiseksi vain lukea. Avaa ja tallenna se, niin se toimii puolestasi.",
    unclaimed_other:
      "{{count}} rutiinin ja kortin tekijä ei ole tiedossa, joten ne saavat toistaiseksi vain lukea. Avaa ja tallenna jokainen, niin ne toimivat puolestasi.",
    trialFailed: "Uuden version tietokantamuutokset epäonnistuivat kopiolla",
    stoppedBy: "Miksi päivitys pysähtyi",
    unchanged:
      "Mikään ei muuttunut: Novogent {{version}} on taas käynnissä, ja sen tiedot ovat ennallaan.",
    stillDown:
      "Mikään ei muuttunut, mutta Novogent {{version}} ei vastannut, kun se käynnistettiin uudelleen. Selvitä syy komennolla novogent logs.",
    stillDown_app:
      "Mikään ei muuttunut, mutta Novogent {{version}} ei vastannut, kun se käynnistettiin uudelleen. Selvitä syy valikosta Tämän tietokoneen Novogent > Palvelimen tuloste.",
    waiting: "Odotetaan, että Novogent {{version}} vastaa",
    noAnswer: "Novogent {{version}} ei vastannut",
    didNotStart: "Novogent {{version}} ei käynnistynyt.",
    serverOutput: "Palvelimen viimeisin tuloste:",
    reverting: "Palataan versioon {{version}} ja päivitystä edeltäneeseen tietokantaan",
    reverted:
      "Novogent {{version}} on taas käynnissä, ja sen tiedot ovat kuten ennen päivitystä. Päivitystä ei otettu käyttöön.",
    revertFailed:
      "Myöskään Novogent {{version}} ei käynnistynyt. Päivitystä edeltänyt tietokanta on tiedostossa {{file}}. Selvitä syy komennolla novogent logs.",
    revertFailed_app:
      "Myöskään Novogent {{version}} ei käynnistynyt. Päivitystä edeltänyt tietokanta on tiedostossa {{file}}. Selvitä syy valikosta Tämän tietokoneen Novogent > Palvelimen tuloste.",
    cannotRevert: "Aiempaa versiota, johon palata, ei ole. Selvitä syy komennolla novogent logs.",
    cannotRevert_app:
      "Aiempaa versiota, johon palata, ei ole. Selvitä syy valikosta Tämän tietokoneen Novogent > Palvelimen tuloste.",
  },
  connect: {
    title: "Miten Novogentiin saa yhteyden",
    address: "Uusi osoite",
    done: "Novogentin osoite on nyt {{url}}.",
  },
  quick: {
    starting: "Avataan väliaikaista osoitetta",
    ready: "Väliaikainen osoite (kunnes painat Ctrl+C)",
    temporary:
      "Kuka tahansa, joka tietää osoitteen, pääsee kirjautumissivulle. Osoite vaihtuu joka kerralla; kiinteän saat komennolla novogent connect.",
    closed: "Väliaikainen osoite on suljettu.",
  },
  backup: {
    title: "Varmuuskopioidaan Novogentia",
    off: "Varmuuskopioilla ei ole vielä palautusavainta. Ota ne käyttöön sovelluksessa kohdassa Asetukset > Varmuuskopiointi. Avain näytetään vain kerran.",
    steps: {
      hermes:
        "Varmuuskopioidaan Hermestä: jokainen Botti, sen keskustelut, muisti, taidot, rutiinit ja kirjautumiset",
      database: "Varmuuskopioidaan Novogentin tietokantaa ja salaisia avaimia",
      memory: "Varmuuskopioidaan muistin tietokantaa",
      archive: "Salataan varmuuskopiota palautusavaimella, työkansio mukaan lukien",
      folder: "Kopioidaan varmuuskopiokansioon",
      s3: "Lähetetään tallennustilaan",
    },
    problems: {
      off: "Varmuuskopioilla ei ole vielä palautusavainta.",
      notInstalled: "Novogentia ei ole asennettu tänne.",
      busy: "Toinen varmuuskopiointi tai palautus on käynnissä.",
      hermes: "Hermes ei voinut varmuuskopioida itseään.",
      database: "Novogentin tietokantaa ei voitu lukea.",
      archive: "Varmuuskopiotiedostoa ei voitu kirjoittaa. Tarkista levyn vapaa tila.",
    },
    done: "Varmuuskopioitu: {{file}} ({{size}})",
    missingMachines:
      "Varmuuskopiosta puuttuu ainakin yhden Hermes-asennuksen tiedot. Tarkista yhteydet kohdassa Asetukset > Palvelin ja varmuuskopioi uudelleen.",
    missingMemory:
      "Muistin tietokanta ei ole tässä varmuuskopiossa, koska sen Honcho ei ollut käynnissä.",
    missingHermesFiles: "Hermes jätti osan tiedostoistaan pois; muut ovat varmuuskopiossa.",
    folderFailed: "Kopiointi varmuuskopiokansioon epäonnistui.",
    s3Failed: "Lähetys tallennustilaan epäonnistui.",
  },
  restore: {
    title: "Palautetaan varmuuskopiota",
    noFile: "Tiedostoa {{file}} ei ole.",
    askKey: "Varmuuskopion palautusavain",
    notAKey: "Palautusavaimen alussa on AGE-SECRET-KEY-PQ-1.",
    fetching: "Ladataan varmuuskopiota tallennustilasta",
    opening: "Avataan varmuuskopiota",
    opened: "Varmuuskopio avattu, luotu: {{date}}",
    wrongKey: "Tämä palautusavain ei avaa varmuuskopiota.",
    notABackup: "Tiedosto ei ole Novogentin varmuuskopio, tai se on vioittunut.",
    summaryTitle: "Varmuuskopion sisältö",
    summary: "Luotu: {{date}}. Novogent {{novogent}}, Hermes {{hermes}}.",
    summaryMemory: "Muistin tietokanta on mukana.",
    summaryNoMemory: "Muistin tietokanta ei ole mukana.",
    undoPoint: "Varmuuskopioidaan ensin tämä asennus, jotta palautuksen voi kumota",
    undoPointMade: "Tämän asennuksen varmuuskopio: {{file}}",
    stopping: "Pysäytetään Novogentia ja sen Botteja",
    steps: {
      hermes: "Palautetaan Hermestä: jokainen Botti, sen keskustelut, muisti ja kirjautumiset",
      database: "Palautetaan Novogentin tietokantaa ja salaista avainta",
      workspace: "Palautetaan työkansiota",
      memory: "Palautetaan muistin tietokantaa ja käynnistetään sen Honcho",
    },
    hermesNote: "Hermes jätti pois joitakin tiedostoja:",
    hermesRefused: "Hermes hylkäsi varmuuskopion eikä palauttanut mitään. Asennus on ennallaan.",
    unchanged: "Novogent on taas käynnissä entisellään.",
    startYourself:
      "Käynnistä Novogent uudelleen: asennuksella ei ole taustapalvelua, joka tekisi sen.",
    workspaceAside: "Täällä ollut työkansio on nyt {{folder}}.",
    memoryFailed:
      "Muistin Honchoa ei voitu palauttaa: {{problem}} Botit eivät pääse muistiin, ennen kuin Honcho on taas käynnissä.",
    done: "Palautettu. Jos haluat kumota palautuksen, palauta {{file}} samalla palautusavaimella.",
    failed: "Palautus jäi kesken.",
    undo: "Osa varmuuskopiosta on palautettu. Pääset takaisin entiseen palauttamalla {{file}} samalla palautusavaimella.",
  },
  rollback: {
    incompatible:
      "Tämä versio ei osaa lukea työtilan Bottien tunnisteita. Palauta aiempi versio yhdessä sen oman tietokannan ja työkansioiden kanssa.",
    none: "Aiempaa versiota, johon palata, ei ole.",
    done: "Käytössä on taas {{folder}}.",
  },
  repair: {
    title: "Korjataan Novogentin yhteyttä Hermekseen",
    noVersion:
      "Asennuksessa ei ole versiota, jota korjata. Asenna se uudelleen komennolla novogent onboard.",
    noVersion_app:
      "Asennuksessa ei ole versiota, jota korjata. Asenna se uudelleen valikosta Tämän tietokoneen Novogent > Suorita asennus uudelleen.",
    moved: "Novogent käyttää nyt Hermestä sijainnista {{to}} (aiemmin {{from}})",
    gateway: "Päivitetään Hermeksen yhdyskäytäväpalvelua",
    gatewayStarted: "Hermeksen yhdyskäytäväpalvelu on ajan tasalla ja käynnissä",
    gatewayFailed: "Hermeksen yhdyskäytäväpalvelu ei käynnistynyt",
    noGatewayService:
      "Tässä Hermes-kotikansiossa ei ole yhdyskäytäväpalvelua; Novogentin palvelin käynnistää yhdyskäytävän",
    done: "Korjattu: Novogentilla on yhteys Hermekseen.",
    notDone: "Novogent ei vieläkään saa yhteyttä Hermekseen. Syy on yllä Hermeksen viestissä.",
    stopped: "Korjaus pysähtyi.",
  },
  uninstall: {
    purgeQuestion:
      "Poistetaanko {{home}} ja sen mukana työtilan tietokanta, salainen avain ja Novogentin Hermes-kotikansio? Tätä ei voi kumota.",
    keptData:
      "Poistettu. Työtilan tiedot jäävät kansioon {{home}}, josta novogent onboard löytää ne uudelleen.",
    keptData_app:
      "Poistettu. Työtilan tiedot jäävät kansioon {{home}}, ja ne löytyvät, kun asennat Novogentin uudelleen tälle tietokoneelle.",
    purged: "Poistettu kaikkine tietoineen.",
  },
};
