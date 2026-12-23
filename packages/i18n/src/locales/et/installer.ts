import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "jah",
    no: "ei",
    cancelled: "Peatatud. Juba tehtud sammud jäävad kehtima. Jätkamiseks käivita käsk uuesti.",
    needsAnswer:
      "Küsimusele „{{question}}“ pole vastust. Käivita käsk terminalis või anna vastus valikuna (novogent help).",
  },
  companion: {
    title: "Hermese ühendamine olemasoleva tööruumiga",
    origin:
      "Sisesta tööruumi HTTPS-aadress. Serveris endas võid kasutada aadressi http://127.0.0.1 koos serveri pordiga.",
    name: "Anna selle arvuti Hermesele nimi. Uuesti ühendamiseks kasuta sama nime.",
    invalidName:
      "Kasuta 1–32 märki: väiketähti a–z, numbreid või sidekriipse. Alusta tähe või numbriga.",
    invalidOrigin: "Sisesta ainult tööruumi aadress. Kaugühendus vajab HTTPS-i.",
    secret: "Sisesta ühekordne sidumiskood. Selle leiad tööruumist: Seaded > Server.",
    code: "Sisesta kogu sidumiskood.",
    restore: "Kas taastada kaotsi läinud Hermes tööruumi varukoopiast sellesse arvutisse?",
    renewCode:
      "Uuenda kaotsi läinud paigalduse kood (Seaded > Server) ja sisesta see siia. Kood näitab, millise tööruumiga on tegu.",
    backupFile: "Sisesta selles arvutis oleva omaniku .age-varukoopia täielik tee.",
    invalidFile: "Sisesta olemasoleva .age-faili täielik tee.",
    installation: "Kopeeri kaotsi läinud paigalduse ID (Seaded > Server) ja sisesta see siia.",
    invalidInstallation: "Sisesta kogu paigalduse ID koos sidekriipsudega.",
    restoring: "Valitud Hermese taastamine",
    restoreFailed:
      "Seda paigaldust ei õnnestunud taastada. Kontrolli varukoopiat, tööruumi ja paigalduse ID-d. Teise paigalduse taastamiseks vali uus nimi.",
    incomplete:
      "Selles kaustas on juba andmeid. Varukoopia taastamiseks alusta uuesti nimega, mida pole veel kasutatud.",
    retry:
      "See paigaldus ootab sidumist. Ava installiprogramm, kasuta sama nime ja tööruumi aadressi ning uuenda selle paigalduse kood: Seaded > Server.",
    foreign: "See nimi kuulub teisele tööruumile. Vali uus nimi.",
    busy: "Seda Hermest juba seotakse või hooldatakse. Oota, kuni see lõpeb.",
    protected:
      "Selles kaustas on eraldi Hermese paigaldused. Eemalda Novogent ilma andmeid kustutamata.",
    options:
      "Seda ühendust saab hooldada ilma Hermest uuendamata ja andmeid kustutamata. Jäta --hermes ja --purge ära.",
    missing: "Selle nimega seotud paigaldust ei leitud. Kontrolli nime või seo Hermes uuesti.",
    incompatible:
      "See paigaldus vajab vähemalt Hermest {{min}} ja selle lüüsiklienti. Kontrolli, milline versioon on siia arvutisse installitud.",
    working:
      "Ei õnnestunud kontrollida, kas Botid on vabad. Vaata Hermes üle ja oota, kuni käimasolev töö lõpeb.",
    older:
      "See pakett on installitud versioonist vanem. Kasuta käsku rollback sama paigalduse nimega.",
    affected: "Muudatus puudutab paigalduse {{name}} Botte: {{bots}}.",
    maintained: "{{name}} on tööruumiga taas ühendatud, versioon Novogent {{version}}.",
    removed:
      "Ühendusteenus ja installitud versioonid on eemaldatud. Hermese kodukaust, sidumine ja tööruum jäid alles.",
    maintenanceFailed:
      "Hooldus ebaõnnestus. Enne uut katset kontrolli selle paigalduse faile ja ühendust tööruumiga.",
    recovered: "Eelmine versioon on taastatud. Muudatuse uuesti proovimiseks käivita käsk uuesti.",
    recoveryFailed:
      "Taastamine jäi pooleli. Kontrolli Hermest ja ühendust tööruumiga, seejärel käivita käsk repair sama nimega.",
    unavailable: "Selles arvutis ei saa taustateenust käitada.",
    pairing: "Tööruumi ja Hermese kontrollimine",
    failed:
      "Ühendust ei õnnestunud kontrollida. Vaata aadress üle ja küsi tööruumi omanikult uus kood.",
    done: "Hermes on seotud. Kuidas juurdepääsu kontroll edeneb, näed siit: Seaded > Server.",
  },
  help: {
    companion: "Ühendab eraldi Hermese olemasoleva tööruumiga",
    usage: "Kasutamine: novogent <command> [valikud]",
    onboard: "Installib Novogenti sellesse arvutisse või käivitab installimise uuesti",
    doctor: "Kontrollib arvutit, Hermest ja paigaldust, ilma et midagi muutuks",
    repair: "Otsib Hermese uuesti üles ja parandab selle, mis Novogenti ühendust takistab",
    status: "Näitab paigalduse andmeid ja seda, kas see vastab",
    control: "Käivitab, peatab või taaskäivitab serveri (ja selle tunneli)",
    logs: "Näitab serveri väljundit; -f jääb seda jälgima, --tunnel näitab tunneli oma",
    update:
      "Installib selle versiooni ja taaskäivitab serveri; valikuga --hermes või kui versioon seda vajab, uuendab enne Hermese",
    updateCheck:
      "Proovib uuendust andmete koopial ja ütleb, mida see teeks; töötav versioon jääb samaks",
    rollback: "Läheb tagasi eelmisele installitud versioonile",
    connect: "Muudab seda, kuidas Novogentile juurde pääseb",
    quick: "Avab ilma Cloudflare’i kontota ajutise avaliku aadressi, mis kehtib kuni Ctrl+C",
    serve: "Käitab serverit selles terminalis (teenus käivitab sama käsu)",
    uninstall: "Eemaldab teenused ja installitud versioonid; --purge kustutab ka andmed",
    backup: "Varundab kohe kogu paigalduse, nagu ajastatud varundus",
    restore: "Asendab paigalduse andmed varukoopiaga ja küsib selle taastevõtit",
    options: "Valikud:",
    home: "Paigalduse kaust (vaikimisi ~/.novogent)",
    lang: "Nende teadete keel",
    yes: "Ei küsi midagi, vaid kasutab iga küsimuse vaikevastust",
    access: "Määrab küsimata, kuidas Novogentile juurde pääseb",
    memory: "Määrab küsimata, kas mäluteenus Honcho Dockeris ette valmistada",
  },
  system: {
    title: "See arvuti",
    checking: "Arvuti kontrollimine",
    checked: "Arvuti kontrollitud",
    lowMemory: "Selles arvutis on alla 2 GB mälu. Botid võivad töötada aeglaselt või seisma jääda.",
    lowDisk: "Kettal on alla 5 GB vaba ruumi.",
    inContainer:
      "Paistab, et see on konteiner. Konteineris on lihtsam kasutada Novogenti tõmmist (deploy/docker).",
  },
  node: {
    looking: "Novogenti serverile sobiva Node’i otsimine",
    hermes: "Hermese Node {{version}}",
    system: "Selle arvuti Node {{version}} ({{path}})",
    installing: "Node’i installimine Hermese kaudu",
    installFailed: "Hermes ei saanud oma Node’i installida (väljumiskood {{code}}).",
    missing:
      "Ei Hermesel ega sellel arvutil ole Node’i versiooni {{min}} või uuemat ja Hermesel ei õnnestunud seda installida.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Mälu: vaba {{free}} GB / {{total}} GB",
    disk: "Ketas: vaba {{free}} GB",
    service: "Taustateenused: {{manager}}",
    serviceNone:
      "Taustateenuste haldur puudub; Novogent töötab ainult seni, kuni terminal on avatud",
    linger:
      "Kasutaja {{user}} teenused peatuvad väljalogimisel. Et Novogent tööle jääks, käivita üks kord: sudo loginctl enable-linger {{user}}",
    container: "Töötab konteineris",
    root: "Töötab juurkasutajana (root). Bottide jaoks on tavaline kasutajakonto turvalisem.",
    tools: "Leitud: {{tools}}",
    hermesNone: "Selles arvutis pole Hermest",
    hermesBroken: "ei käivitu: {{error}}",
    hermesMethod: "installiviis: {{method}}, kaust: {{dir}}",
    hermesOld: "vanem kui {{min}}, vanim Hermes, millega Novogent töötab",
    hermesNoClient: "sellel Hermesel pole Node’i jaoks lüüsiklienti; uuenda Hermest",
    hermesDesktop: "Hermese töölauarakendus on installitud: {{path}}",
    hermesContainer: "Töötab Hermese konteiner: {{name}}",
    homeMissing: "{{path}}: seda kausta veel pole",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_other: "{{count}} agenti: {{names}}",
    homeModel: "Mudel: {{model}} ({{provider}})",
    homeNoModel: "Mudel on veel valimata",
    homeGatewayUp: "Lüüs töötab (v{{version}})",
    homeGatewayDown: "Lüüs ei tööta",
    homePluginOn: "Novogenti lisandmoodul on sees ({{target}})",
    homePluginOff: "Novogenti lisandmoodul on lingitud, aga väljas ({{target}})",
    homeBotMode: "Siin on juba Novogenti Botid",
  },
  hermes: {
    title: "Hermes",
    looking: "Hermese otsimine",
    shared:
      "Peatatud, sest Hermese muutmine võib töö katkestada: {{names}}. Enne uuendamist või parandamist kontrolli, millised paigaldused sama Hermest kasutavad.",
    unknown: "tundmatu kohalik paigaldus",
    found_one: "Leitud {{count}} Hermes",
    found_other: "Leitud {{count}} Hermest",
    oldQuestion: "Hermes {{version}} on vanem kui {{min}}. Mida teha?",
    update: "Uuenda seda Hermest",
    install: "Installi uus Hermes selle ametliku installiprogrammiga",
    stop: "Peatu siin",
    stopHint: "Installi ise Hermes ja käivita siis see käsk uuesti",
    missingQuestion:
      "Selles arvutis pole Hermest, mida Novogent saaks kasutada. Kas installida see kohe?",
    namedBroken:
      "Novogenti jaoks valitud Hermes ei käivitu ({{bin}}: {{problem}}). Midagi ei muudetud. Paranda see Hermes või vali teine ja käivita siis uuesti.",
    namedNoClient:
      "Novogenti jaoks valitud Hermesel ({{bin}}) pole Novogentile vajalikku lüüsiklienti. Midagi ei muudetud. Uuenda seda Hermest või vali teine ja käivita siis uuesti.",
    stopped: "Peatatud. Installi Hermes ({{url}}) ja käivita uuesti novogent onboard.",
    stopped_app:
      "Peatatud. Installi Hermes ({{url}}) ja seejärel Novogent uuesti sellesse arvutisse.",
    updating: "Hermese uuendamine selle enda uuendajaga",
    updateFailed: "Hermese uuendamine lõppes koodiga {{code}}.",
    installing: "Hermese installiprogrammi käitamine ({{url}})",
    installFailed: "Hermese installiprogramm lõpetas koodiga {{code}}.",
    installed: "Hermes installitud",
    notSettled:
      "Ka pärast installimist ja uuendamist pole Hermest, mida Novogent saaks kasutada. Vaata põhjust käsuga novogent doctor.",
    notSettled_app:
      "Ka pärast installimist ja uuendamist pole Hermest, mida Novogent saaks kasutada. Vaata menüüst: Novogent selles arvutis > Kontrolli seda arvutit.",
    preparing: "Tööruumi Hermese ettevalmistamine",
    prepared: "Hermes on valmis",
  },
  home: {
    title: "Hermese kodukaustad",
    question: "Kus peaksid tööruumi Botid elama?",
    separate: "Omaette Hermese kodukaustas (soovitatav)",
    separateHint: "{{path}}; sinu enda Hermes jääb puutumata",
    existing: "Sinu Hermeses",
    existingHint_one: "{{path}}; seal olevast {{count}} agendist saab Bot",
    existingHint_other: "{{path}}; seal olevast {{count}} agendist saavad Botid",
    existingNew: "{{path}}, luuakse kohe",
    sharedGateway: "Sinu Hermese lüüs töötab ja Novogent kasutab sama lüüsi.",
  },
  workspace: {
    question: "Kaust Bottide failide ja projektide jaoks",
    absolute: "Sisesta täielik tee, mis algab märgiga / või Windowsis draivitähega.",
    inRepository:
      "{{repository}} on giti repositoorium. Seal töötavad Botid peaksid seda oma projektiks.",
  },
  port: {
    invalid: "{{port}} ei ole pordi number (1–65535).",
    moved: "Port {{from}} on hõivatud. Novogent kasutab porti {{to}}.",
    busy: "Porti {{port}} kasutab teine programm.",
  },
  access: {
    question: "Kuidas inimesed Novogentile juurde pääsevad?",
    addressUsed: "Seda aadressi kasutab teine tööruum. Vali muu hostinimi.",
    invalidHostname: "Sisesta hostinimi ilma https:// alguseta, näiteks novogent.example.com.",
    local: {
      label: "Ainult see arvuti",
      hint: "http://localhost; mujalt juurdepääsu saad lisada igal ajal: Seaded > Kaugjuurdepääs või käsk novogent connect",
      hint_app:
        "http://localhost; mujalt juurdepääsu saad lisada igal ajal menüüst Novogent selles arvutis",
    },
    lan: {
      label: "Kohtvõrk",
      hint: "Samas võrgus olevad telefonid avavad aadressi {{address}}",
      none: "Sellel arvutil pole kohtvõrgu aadressi.",
      passkeys:
        "Brauserid lubavad pääsuvõtmeid ja teavitusi ainult HTTPS-i või localhosti kaudu. Kohtvõrgu aadressil logi sisse parooliga.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (soovitatav, kui kasutad ka mujalt)",
      hint: "Püsiv https-aadress sinu domeenil ilma avatud portideta; vajab Cloudflare’i kontot, kuhu domeen on lisatud",
      hostname: "Aadress sinu domeenil",
      downloading: "cloudflaredi allalaadimine",
      downloaded: "cloudflared alla laaditud",
      needsLogin:
        "Cloudflare’i sisselogimiseks on vaja brauserit. Käivita terminalis novogent connect või vali tokeniga variant (cloudflare-token).",
      loginNote:
        "Brauseris avaneb Cloudflare’i leht: logi sisse, vali domeen ja kiida heaks. Kui brauser ei avane, ava link, mille cloudflared väljastab.",
      loginFailed: "Cloudflare’i sisselogimine jäi pooleli.",
      downloadFailed: "cloudflaredi ei õnnestunud alla laadida.",
      creating: "Tunneli seadistamine",
      tunnelFailed: "Tunnelit ei õnnestunud seadistada.",
      routing: "Aadressi suunamine tunnelisse",
      recordExists: "{{host}} viitab juba kuhugi. Kas suunata see hoopis sellesse tunnelisse?",
      routeFailed: "DNS-kirjet ei õnnestunud luua.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel tokeniga",
      hint: "Loo tunnel Cloudflare’i juhtpaneelil ja kleebi siia selle token; brauserit siin vaja pole",
      steps:
        "1. Ava Cloudflare’i juhtpaneelil Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Lisa „public hostname“ ja määra selle teenuseks {{service}}\n3. Kopeeri token seal näidatud installikäsust (pikk tekst pärast --token).",
      token: "Tunneli token",
      invalid: "See ei näe välja nagu tunneli token.",
    },
    tailscale: {
      label: "Tailscale (privaatvõrk)",
      ready: "Sinu tailneti seadmed avavad aadressi https://{{name}}",
      stopped: "Tailscale on installitud, aga ühendamata. Käivita enne tailscale up.",
      missing: "Tailscale pole installitud (tailscale.com/download).",
      serving: "Tailneti aadressi sisselülitamine",
      serveFailed:
        "tailscale serve ebaõnnestus. Võib-olla tuleb HTTPS tailneti jaoks Tailscale’i halduskonsoolis sisse lülitada. Ilma sudota kasutamiseks käivita üks kord: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Puhverserveri IP-aadress (külastajate andmeid usaldab Novogent ainult sellelt aadressilt)",
      invalidAddress: "Sisesta IP-aadress, näiteks 192.168.1.10.",
      label: "Oma domeen ja pöördpuhverserver",
      hint: "Caddy, nginx, Traefik või muu puhverserver selle arvuti ees",
      url: "Aadress, mida inimesed avavad",
      invalid: "Sisesta täielik aadress, näiteks https://novogent.example.com.",
      remote:
        "Kas puhverserver töötab teises arvutis? Siis võtab Novogent ühendusi vastu kogu võrgust, mitte ainult sellest arvutist.",
      snippet: "Puhverserveri seaded (salvestatud ka kausta {{folder}})",
    },
  },
  app: {
    installing: "Novogenti installimine",
    installed: "Novogent {{folder}} installitud",
  },
  plugin: {
    enabling: "Novogenti Hermese lisandmooduli sisselülitamine",
    enabled: "Lisandmoodul on sees",
    keptFolder: "Lisandmooduli kaust jäi puutumata",
    keptFolderNote:
      "Hermesel on juba oma kaust plugins/novogent, nii et see jäi puutumata. Selle versiooni lisandmooduli kasutamiseks eemalda kaust ja käivita uuesti.",
    reloading: "Uue lisandmooduli laadimine Hermesesse",
    reloaded_one: "Hermes kasutab uut lisandmoodulit {{count}} Boti jaoks",
    reloaded_other: "Hermes kasutab uut lisandmoodulit {{count}} Boti jaoks",
    noGateway: "Hermese lüüs ei tööta; uue lisandmooduli laadib see käivitumisel",
    notReloaded: "Hermes jäi eelmise lisandmooduli juurde",
    reloadFailed:
      "Kuni Hermese lüüs taaskäivitub (hermes gateway restart), kasutavad eelmist lisandmoodulit: {{bots}}.",
    reloadFailed_app:
      "Kuni Hermese lüüs taaskäivitub, näiteks koos arvutiga, kasutavad eelmist lisandmoodulit: {{bots}}.",
  },
  gateway: {
    installing: "Hermese lüüsi seadistamine teenusena",
    installed: "Hermese lüüsi teenus on valmis",
    failed:
      "Hermese lüüsi teenust ei õnnestunud seadistada; Novogenti server käivitab lüüsi siis, kui seda vajab",
    stopping: "Novogenti Bottide Hermese lüüsi peatamine",
    stopped: "Hermese lüüs peatatud",
    notStopped: "Hermese lüüs ei peatunud; selle Botid töötavad edasi, kuni lüüs lõpetab",
    checking: "Novogenti ja Hermese ühenduse kontrollimine",
    reachable: "Novogentil on Hermesega ühendus",
    unreachable: "Novogent ei saa Hermesega ühendust",
    reasonTitle: "Hermese teade",
    repairLater:
      "Botid ei saa vastata, kuni Novogentil pole Hermesega ühendust. Kui ülaltoodud põhjus on kõrvaldatud, kontrollib ja parandab ühenduse käsk novogent repair.",
    repairLater_app:
      "Botid ei saa vastata, kuni Novogentil pole Hermesega ühendust. Kui ülaltoodud põhjus on kõrvaldatud, vali menüüst Novogent selles arvutis > Paranda ühendus Hermesega.",
  },
  service: {
    installing: "Taustateenuse seadistamine",
    installed: "Teenus on valmis ({{manager}})",
    starting: "Novogenti käivitamine",
    started: "Novogent käivitatud",
    unavailable: "Selles arvutis pole taustateenuste haldurit. Käivita Novogent ise.",
    linger:
      "Kasutaja {{user}} teenused peatuvad väljalogimisel. Et Novogent tööle jääks, käivita üks kord: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent töötab edasi ka pärast väljalogimist",
    runYourself: "Käivita Novogent käsuga",
  },
  health: {
    waiting: "Serveri vastuse ootamine",
    up: "Server vastab (v{{version}})",
    timeout: "Server ei vastanud 90 sekundi jooksul",
    failed: "Novogent ei käivitunud.",
    logsTitle: "Põhjust näed käsuga",
  },
  done: {
    title: "Novogent on valmis",
    open: "Ava {{url}}",
    addresses: "Vastab ka neil aadressidel:",
    ownerLink: "Loo tööruumi omaniku konto sellel lingil, seadistuskood on juba sees:",
    ownerCode: "Seadistuskood, kui sisestad aadressi ise: {{code}}",
    model: "Seejärel küsib rakendus mudeli kontot ja esimene Bot ootab sind vestluses.",
    connectLater: "Telefonist või mujalt kasutamiseks: novogent connect",
    outro: "Valmis.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} on juba installitud kausta {{home}}. Tööruumi andmed jäävad alles ja muutub ainult see, mille sa valid.",
    applying: "Installimine",
    stopped: "Installimine peatatud.",
  },
  doctor: {
    title: "Novogenti kontroll",
    noInstall: "Novogent pole veel kausta {{home}} installitud (novogent onboard).",
    noInstall_app: "Novogent pole veel kausta {{home}} installitud.",
    done: "Kontroll lõpetatud, midagi ei muudetud.",
  },
  status: {
    title: "Paigaldus",
    version: "Versioon {{version}} ({{root}})",
    address: "Aadress: {{url}}",
    access: "Juurdepääs: {{kind}}",
    workspace: "Töökaust: {{path}}",
    hermes: "Hermes: {{bin}}, kodukaust {{home}}",
    server: "Serveri teenus: {{state}}",
    tunnel: "Tunneli teenus: {{state}}",
    noService: "Taustateenust pole; käivitatakse käsitsi",
    up: "Vastab (v{{version}})",
    down: "Ei vasta",
    ownerLink: "Omaniku konto loomine (kuni esimese kontoni): {{link}}",
    memory: "Mälu (Honcho): {{url}}, {{state}}",
    memoryUp: "töötab",
    memoryDown: "peatatud",
    memoryUnknown: "Docker ei vasta",
    kinds: {
      local: "ainult see arvuti",
      lan: "kohtvõrk",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel tokeniga",
      tailscale: "Tailscale",
      proxy: "oma domeen ja pöördpuhverserver",
    },
  },
  manage: {
    notInstalled: "Novogent pole kausta {{home}} installitud (novogent onboard).",
    notInstalled_app: "Novogent pole kausta {{home}} installitud.",
    noService: "Sellel paigaldusel pole taustateenust. Käivita see käsuga novogent serve.",
    noService_app:
      "See paigaldus töötab ilma taustateenuseta, nii et rakendus ei saa seda käivitada ega peatada.",
    started: "Käivitatud",
    stopped: "Peatatud",
    restarted: "Taaskäivitatud",
    restartYourself: "Uue versiooni kasutamiseks taaskäivita töötav novogent serve.",
    restartYourself_app: "Uue versiooni kasutamiseks taaskäivita Novogent seal, kus see töötab.",
  },
  memory: {
    ask: "Kas seadistada mälu selles arvutis? Novogent laadib mäluteenuse Honcho kohe Dockerisse alla ja käivitab selle, kui oled rakenduses mälu mudelid valinud.",
    preparing: "Mäluteenuse Honcho allalaadimine (esimesel korral mõni minut)",
    prepared: "Mäluteenus Honcho alla laaditud",
    turnOn:
      "Mälu sisselülitamiseks vali rakenduses mälu mudelid (Seaded > Mälu) ja siis „Seadista mälu“.",
    elsewhere:
      "Mälu töötab Honchoga. Linuxis ja macOS-is seadistab Novogent selle ise. Siin ühenda rakenduses enda käitatav Honcho: Seaded > Mälu.",
    docker: {
      missing:
        "Mälu töötab Dockeris oleva Honchoga, aga selles arvutis pole Dockerit. Installi Docker koos Compose’iga ja seadista siis rakenduses mälu: Seaded > Mälu.",
      stopped:
        "Mälu töötab Dockeris oleva Honchoga, aga Docker ei tööta. Käivita Docker ja seadista siis rakenduses mälu: Seaded > Mälu.",
      denied:
        "Mälu töötab Dockeris oleva Honchoga, aga Docker ei luba seda kasutajat. Lisa kasutaja gruppi docker ja seadista siis rakenduses mälu: Seaded > Mälu.",
    },
    problems: {
      unsupported: "Novogent seadistab mäluteenuse Honcho ise ainult Linuxis ja macOS-is.",
      noDocker: "Docker koos Compose’iga puudub.",
      dockerStopped: "Docker ei tööta.",
      dockerDenied: "Docker ei luba seda kasutajat.",
      portsBusy: "Mäluteenusele Honcho vajalikud pordid on teise programmi käes.",
      download:
        "Mäluteenust Honcho ei õnnestunud alla laadida. Rakenduses saab uuesti proovida: Seaded > Mälu.",
      start: "Mäluteenus Honcho ei käivitunud.",
      timeout: "Mäluteenus Honcho ei vastanud õigel ajal.",
      database: "Mälu andmebaasi ei õnnestunud lugeda või kirjutada.",
    },
    failed:
      "Mäluteenust Honcho ei õnnestunud ette valmistada. Rakenduses saab uuesti proovida: Seaded > Mälu.",
    updating: "Mäluteenuse Honcho uuendamine",
    updated: "Mäluteenus Honcho on ajakohane",
    updateFailed: "Mäluteenus Honcho jäi uuendamata",
    updateFailedNote:
      "Mäluteenus Honcho töötab edasi varasema versiooniga. Kontrolli, kas Docker töötab, ja uuenda siis uuesti.",
  },
  update: {
    title: "Novogenti uuendamine",
    done: "Uuendatud.",
    same: "Novogent {{version}} töötab juba selle järguga.",
    older:
      "Selles paketis on {{version}}, mis on vanem kui installitud {{installed}}. Varasemale versioonile saad tagasi minna käsuga novogent rollback.",
    older_app:
      "Selles rakenduses on {{version}}, mis on vanem kui installitud {{installed}}. Varasema versiooni jaoks vali menüüst Novogent selles arvutis > Mine tagasi eelmisele versioonile.",
    busy: "Varundamine või taastamine käib. Uuenda siis, kui see on lõppenud.",
    checkTitle: "Novogenti versioonile {{version}} uuendamise kontroll",
    checkInstalled: "Uue versiooni paketid installiti edukalt",
    checkBefore: "Enne uuendamist",
    checkOneWay:
      "See uuendus annab Bottidele uued identiteedid. Kui see on õnnestunud, ei saa novogent rollback seda enam tagasi võtta. Tee enne selle arvuti kettast koopia.",
    checkHermes: "Koos sellega uueneb ka Hermes uusimale versioonile ja seda ei saa tagasi võtta.",
    checkUntried:
      "Uue versiooni käivitumist ei saa ette kontrollida. Kui see ei käivitu, taastab uuendus praeguse versiooni.",
    checkDone:
      "Uuendus õnnestus sinu andmete koopial. Midagi ei muutunud: Novogent {{version}} töötas kogu aeg edasi. Installimiseks käivita novogent update.",
    checkFailed:
      "Uuendus jääks siin seisma. Midagi ei muutunud: Novogent {{version}} töötas kogu aeg edasi.",
    diskFilled:
      "Ketas sai mälu andmebaasi salvestamise ajal täis. Vabasta ruumi ja uuenda siis uuesti.",
    noRoom: "Uuendus vajab sellel kettal {{needed}} vaba ruumi, praegu on {{free}}.",
    hermesNeeded:
      "See versioon vajab Hermest {{min}} või uuemat, installitud on {{version}}. Hermest uuendatakse siis, kui uus versioon on sinu andmete koopial läbi proovitud.",
    hermesOld:
      "Hermes on endiselt versioonil {{version}}, aga see Novogent vajab versiooni {{min}} või uuemat. Novogenti ei muudetud. Uuenda Hermest ja siis uuesti Novogenti.",
    hermesUntested:
      "Seda Novogenti versiooni pole veel katsetatud Hermesega {{version}}; uusim katsetatud versioon on {{tested}}. Kas see mõjutab mõnda Novogenti osa, näed siit: Seaded > Server.",
    stopping: "Serveri peatamine",
    stopped: "Server peatatud",
    saving: "Andmebaasi praeguse seisu salvestamine",
    saved: "Andmebaas salvestatud faili {{file}}",
    savingMemory: "Mälu andmebaasi salvestamine",
    memorySaved: "Mälu andmebaas salvestatud faili {{file}}",
    memoryNotSaved:
      "Mälu andmebaasi ei õnnestunud salvestada, nii et mälu jääb seekord praegusele versioonile.",
    memoryKept:
      "Mälu jääb praegusele versioonile, sest selle andmebaasi ei õnnestunud enne salvestada.",
    trying: "Uue versiooni andmebaasimuudatuste proovimine koopial",
    tried_one: "{{count}} andmebaasimuudatus rakendub tõrgeteta",
    tried_other: "{{count}} andmebaasimuudatust rakendub tõrgeteta",
    noChanges: "See versioon andmebaasi ei muuda",
    transferring: "Bottide identiteetide ja tööruumi andmete kontrollimine",
    transferred: "Tööruumi andmed ja Bottide seosed kontrollitud",
    incompatible: "See järk ei suuda kõiki tööruume avada. Vali järk, mis neid toetab.",
    protected:
      "Selles paigalduses on veel teisi tööruume. Eemalda see ilma nende andmeid kustutamata.",
    savedTransfer:
      "Selle järgu jaoks on varasem andmebaas juba olemas. Selle taastefailid jäid alles.",
    uncertain:
      "Osa andmeid ei õnnestunud kontrollida. Kasuta algset Hermest, Bottide ajalugu ja tööruumi.",
    unverified: {
      home: "{{subject}} pole sama, millega see paigaldus seadistati. Pane algne Hermese kodukaust, lisandmooduli link ja tööruum tagasi ning uuenda siis uuesti.",
      renamed:
        "Botil {{subject}} oli varem teine nimi, nii et tema varasemaid andmeid ei saa teise Boti omadest eristada.",
      older:
        "{{subject}} on vanem kui sama nimega Bot, nii et see võib kuuluda mõnele varasemale. Ka kopeeritud või taastatud Hermese kodukaust paistab oma andmetest uuem.",
      history:
        "Boti {{subject}} kohta salvestatud toimingud on teise Boti ajaloos, nii et need võivad kuuluda talle.",
      folder: "{{subject}} on link. Pane selle asemele kaust ise ja uuenda siis uuesti.",
      database: "Seda andmebaasi pole loonud ükski avaldatud versioon ({{subject}}).",
      record: "Seda kirjet ei õnnestunud lugeda: {{subject}}.",
      changed: "{{subject}} muutus uuendamise ajal. Uuenda uuesti.",
    },
    deletedBots:
      "Kustutatud Bottide andmed ja failid jäid alles nende endi identiteedi all: {{names}}.",
    severalPeople:
      "Nüüd on igal inimesel oma vestlused. Senised vestlused jäävad esimesele omanikule. Kõik teised kontod saavad iga Botiga vestelda ja talle tööd anda. Seda saab muuta siin: Seaded > Inimesed.",
    unclaimed_one:
      "Ühe rutiini või kaardi puhul pole teada, kes selle lõi, nii et praegu saab see ainult andmeid lugeda. Ava see ja salvesta, siis tegutseb see sinu nimel.",
    unclaimed_other:
      "{{count}} rutiini ja kaardi puhul pole teada, kes need lõi, nii et praegu saavad need ainult andmeid lugeda. Ava igaüks neist ja salvesta, siis tegutsevad need sinu nimel.",
    trialFailed: "Uue versiooni andmebaasimuudatuste proovimine koopial ei õnnestunud",
    stoppedBy: "Mis uuenduse peatas",
    unchanged: "Midagi ei muutunud: Novogent {{version}} töötab taas samade andmetega.",
    stillDown:
      "Midagi ei muutunud, aga Novogent {{version}} ei vastanud pärast taaskäivitamist. Põhjust näed käsuga novogent logs.",
    stillDown_app:
      "Midagi ei muutunud, aga Novogent {{version}} ei vastanud pärast taaskäivitamist. Põhjust näed menüüst: Novogent selles arvutis > Serveri väljund.",
    waiting: "Novogenti {{version}} vastuse ootamine",
    noAnswer: "Novogent {{version}} ei vastanud",
    didNotStart: "Novogent {{version}} ei käivitunud.",
    serverOutput: "Serveri viimane väljund:",
    reverting: "Tagasiminek versioonile {{version}} koos uuenduseelse andmebaasiga",
    reverted: "Novogent {{version}} töötab taas uuenduseelsete andmetega. Uuendust ei tehtud.",
    revertFailed:
      "Ka Novogent {{version}} ei käivitunud. Uuenduseelne andmebaas on failis {{file}}. Põhjust näed käsuga novogent logs.",
    revertFailed_app:
      "Ka Novogent {{version}} ei käivitunud. Uuenduseelne andmebaas on failis {{file}}. Põhjust näed menüüst: Novogent selles arvutis > Serveri väljund.",
    cannotRevert:
      "Varasemat versiooni, mille juurde tagasi minna, pole. Põhjust näed käsuga novogent logs.",
    cannotRevert_app:
      "Varasemat versiooni, mille juurde tagasi minna, pole. Põhjust näed menüüst: Novogent selles arvutis > Serveri väljund.",
  },
  connect: {
    title: "Juurdepääs Novogentile",
    address: "Uus aadress",
    done: "Novogenti saab avada aadressil {{url}}.",
  },
  quick: {
    starting: "Ajutise aadressi avamine",
    ready: "Ajutine aadress (kuni Ctrl+C)",
    temporary:
      "Igaüks, kes seda aadressi teab, pääseb sisselogimislehele. Aadress muutub iga käivitusega. Püsiva aadressi saad käsuga novogent connect.",
    closed: "Ajutine aadress on suletud.",
  },
  backup: {
    title: "Novogenti varundamine",
    off: "Varukoopiatel pole veel taastevõtit. Lülita varundamine rakenduses sisse: Seaded > Varundamine. Võtit näidatakse seal üks kord.",
    steps: {
      hermes:
        "Hermese varundamine: kõik Botid, nende vestlused, mälu, oskused, rutiinid ja sisselogimised",
      database: "Novogenti andmebaasi ja salajaste andmete varundamine",
      memory: "Mälu andmebaasi varundamine",
      archive: "Varukoopia ja töökausta krüptimine taastevõtmega",
      folder: "Kopeerimine varukoopiate kausta",
      s3: "Üleslaadimine salvestusruumi",
    },
    problems: {
      off: "Varukoopiatel pole veel taastevõtit.",
      notInstalled: "Novogent pole siia installitud.",
      busy: "Teine varundamine või taastamine juba käib.",
      hermes: "Hermes ei suutnud end varundada.",
      database: "Novogenti andmebaasi ei õnnestunud lugeda.",
      archive: "Varukoopiafaili ei õnnestunud kirjutada. Kontrolli vaba kettaruumi.",
    },
    done: "Varundatud: {{file}} ({{size}})",
    missingMachines:
      "Sellest varukoopiast puuduvad ühe või mitme Hermese andmed. Kontrolli nende ühendust (Seaded > Server) ja varunda uuesti.",
    missingMemory: "Mälu andmebaasi selles varukoopias pole: Honcho ei töötanud.",
    missingHermesFiles: "Hermes jättis oma osast mõned failid välja, ülejäänu on varukoopias.",
    folderFailed: "Varukoopiate kausta kopeerimine ebaõnnestus.",
    s3Failed: "Salvestusruumi üleslaadimine ebaõnnestus.",
  },
  restore: {
    title: "Varukoopia taastamine",
    noFile: "Asukohas {{file}} pole faili.",
    askKey: "Varukoopia taastevõti",
    notAKey: "Taastevõtme alguses on AGE-SECRET-KEY-PQ-1.",
    fetching: "Varukoopia allalaadimine salvestusruumist",
    opening: "Varukoopia avamine",
    opened: "Varukoopia avatud, tehtud: {{date}}",
    wrongKey: "See taastevõti ei ava varukoopiat.",
    notABackup: "See fail pole Novogenti varukoopia või on rikutud.",
    summaryTitle: "Varukoopias",
    summary: "Tehtud: {{date}}, Novogent {{novogent}}, Hermes {{hermes}}.",
    summaryMemory: "Mälu andmebaas on kaasas.",
    summaryNoMemory: "Mälu andmebaasi kaasas pole.",
    undoPoint: "Selle paigalduse varundamine, et taastamist saaks tagasi võtta",
    undoPointMade: "See paigaldus on varundatud faili {{file}}",
    stopping: "Novogenti ja selle Bottide peatamine",
    steps: {
      hermes: "Hermese taastamine: kõik Botid, nende vestlused, mälu ja sisselogimised",
      database: "Novogenti andmebaasi ja salajaste andmete taastamine",
      workspace: "Töökausta taastamine",
      memory: "Mälu andmebaasi taastamine ja Honcho käivitamine",
    },
    hermesNote: "Hermes jättis mõned failid välja:",
    hermesRefused:
      "Hermes ei võtnud varukoopiat vastu ega taastanud midagi. See paigaldus jäi samaks.",
    unchanged: "Novogent töötab taas nagu enne.",
    startYourself: "Käivita Novogent uuesti: sellel paigaldusel pole teenust, mis seda teeks.",
    workspaceAside: "Siin olnud töökaust on nüüd {{folder}}.",
    memoryFailed:
      "Mäluteenust Honcho ei õnnestunud taastada: {{problem}} Botid ei pääse mälule ligi enne, kui see jälle töötab.",
    done: "Taastatud. Tagasivõtmiseks taasta {{file}} sama taastevõtmega.",
    failed: "Taastamine katkes enne lõppu.",
    undo: "Osa varukoopiast on juba taastatud. Endise seisu saad tagasi, kui taastad {{file}} sama taastevõtmega.",
  },
  rollback: {
    incompatible:
      "See versioon ei oska tööruumi Bottide ID-sid lugeda. Taasta varasem versioon koos selle enda andmebaasi ja tööruumi kaustadega.",
    none: "Varasemat versiooni, mille juurde tagasi minna, pole.",
    done: "Tagasi versioonil {{folder}}.",
  },
  repair: {
    title: "Novogenti ja Hermese ühenduse parandamine",
    noVersion:
      "Selles paigalduses pole versiooni, mida parandada. Installi see uuesti käsuga novogent onboard.",
    noVersion_app:
      "Selles paigalduses pole versiooni, mida parandada. Installi see uuesti menüüst: Novogent selles arvutis > Käivita installimine uuesti.",
    moved: "Novogent käivitab Hermese nüüd asukohast {{to}} (enne {{from}})",
    gateway: "Hermese lüüsi teenuse uuendamine",
    gatewayStarted: "Hermese lüüsi teenus on ajakohane ja töötab",
    gatewayFailed: "Hermese lüüsi teenus ei käivitunud",
    noGatewayService:
      "Selles Hermese kodukaustas pole lüüsi teenust; lüüsi käivitab Novogenti server",
    done: "Parandatud: Novogentil on Hermesega ühendus.",
    notDone: "Novogent ei saa ikka Hermesega ühendust. Põhjuse leiad ülalt Hermese teatest.",
    stopped: "Parandamine peatatud.",
  },
  uninstall: {
    purgeQuestion:
      "Kas kustutada {{home}} koos tööruumi andmebaasi, salajaste andmete ja Novogenti Hermese kodukaustaga? Seda ei saa tagasi võtta.",
    keptData:
      "Eemaldatud. Tööruumi andmed jäävad kausta {{home}} ja novogent onboard leiab need uuesti üles.",
    keptData_app:
      "Eemaldatud. Tööruumi andmed jäävad kausta {{home}}. Kui installid Novogenti sellesse arvutisse uuesti, leiab see need üles.",
    purged: "Eemaldatud koos kõigi andmetega.",
  },
};
