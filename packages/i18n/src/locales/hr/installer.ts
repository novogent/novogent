import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "da",
    no: "ne",
    cancelled:
      "Zaustavljeno. Dovršeni koraci ostaju kakvi jesu. Za nastavak ponovno pokrenite naredbu.",
    needsAnswer:
      "Nema odgovora na pitanje „{{question}}”. Pokrenite naredbu u terminalu ili odgovor navedite kao opciju (novogent help).",
  },
  companion: {
    title: "Poveži Hermes s postojećim radnim prostorom",
    origin:
      "Upišite HTTPS adresu radnog prostora. Na samom poslužitelju možete upisati http://127.0.0.1 i port poslužitelja.",
    name: "Dajte naziv instalaciji Hermesa na ovom računalu. Pod istim nazivom možete je ponovno povezati.",
    invalidName:
      "Upišite od 1 do 32 znaka: mala slova od a do z, znamenke ili crtice. Prvi znak mora biti slovo ili znamenka.",
    invalidOrigin: "Upišite samo adresu radnog prostora. Za vezu na daljinu potreban je HTTPS.",
    secret:
      "Upišite jednokratni kod za uparivanje iz svojeg radnog prostora: Postavke > Poslužitelj.",
    code: "Upišite cijeli kod za uparivanje.",
    restore:
      "Vratiti izgubljenu instalaciju Hermesa na ovo računalo iz sigurnosne kopije radnog prostora?",
    renewCode:
      "Na stranici Postavke > Poslužitelj obnovite kod izgubljene instalacije i upišite ga ovdje. Po kodu se prepoznaje radni prostor.",
    backupFile: "Upišite punu putanju do vlasnikove sigurnosne kopije .age na ovom računalu.",
    invalidFile: "Upišite punu putanju do postojeće datoteke .age.",
    installation:
      "Kopirajte ID izgubljene instalacije sa stranice Postavke > Poslužitelj i upišite ga ovdje.",
    invalidInstallation: "Upišite cijeli ID instalacije, zajedno s crticama.",
    restoring: "Vraćanje odabrane instalacije Hermesa",
    restoreFailed:
      "Instalacija nije vraćena. Provjerite sigurnosnu kopiju, radni prostor i ID instalacije. Za drugo odredište upišite novi naziv.",
    incomplete:
      "U ovoj mapi već ima podataka. Za vraćanje sigurnosne kopije počnite ispočetka s nazivom koji još nije iskorišten.",
    retry:
      "Ova instalacija čeka uparivanje. Otvorite instalacijski program, upišite isti naziv i adresu radnog prostora pa obnovite kod instalacije na stranici Postavke > Poslužitelj.",
    foreign: "Ovaj naziv pripada drugom radnom prostoru. Odaberite novi.",
    busy: "Uparivanje ili održavanje ove instalacije Hermesa već je u tijeku. Pričekajte da završi.",
    protected:
      "U ovoj su mapi zasebne instalacije Hermesa. Uklonite Novogent bez brisanja podataka.",
    options:
      "Ovu vezu možete održavati bez ažuriranja Hermesa i bez brisanja njegovih podataka. Izostavite --hermes i --purge.",
    missing:
      "Pod tim nazivom nema uparene instalacije. Provjerite naziv ili ponovno uparite Hermes.",
    incompatible:
      "Ova instalacija treba Hermes {{min}} ili noviji i njegov klijent za gateway. Provjerite koja je verzija instalirana na ovom računalu.",
    working:
      "Nije potvrđeno da Botovi miruju. Provjerite Hermes i pričekajte da završi posao u tijeku.",
    older:
      "Ovaj je paket stariji od instalirane verzije. Upotrijebite rollback s istim nazivom instalacije.",
    affected: "Promjena utječe na ove Botove u instalaciji {{name}}: {{bots}}.",
    maintained:
      "Instalacija {{name}} ponovno je povezana s radnim prostorom, uz Novogent {{version}}.",
    removed:
      "Servis za vezu i instalirane verzije su uklonjeni. Hermesova mapa, uparivanje i radni prostor ostali su netaknuti.",
    maintenanceFailed:
      "Održavanje nije uspjelo. Prije novog pokušaja provjerite datoteke ove instalacije i vezu s radnim prostorom.",
    recovered: "Vraćena je prethodna verzija. Za novi pokušaj ponovno pokrenite naredbu.",
    recoveryFailed:
      "Oporavak nije dovršen. Provjerite Hermes i vezu s radnim prostorom pa pokrenite repair s istim nazivom.",
    unavailable: "Na ovom se računalu ne može pokrenuti pozadinski servis.",
    pairing: "Provjera radnog prostora i instalacije Hermesa",
    failed:
      "Veza nije potvrđena. Provjerite adresu i zatražite novi kod od vlasnika radnog prostora.",
    done: "Hermes je uparen. Rezultate provjera pristupa pogledajte na stranici Postavke > Poslužitelj.",
  },
  help: {
    companion: "Povezuje zasebnu instalaciju Hermesa s postojećim radnim prostorom",
    usage: "Upotreba: novogent <command> [opcije]",
    onboard: "Instalira Novogent na ovo računalo ili ponovno pokreće instalaciju",
    doctor: "Provjerava računalo, Hermes i instalaciju, a ništa ne mijenja",
    repair: "Ponovno pronalazi Hermes i popravlja njegovu vezu s Novogentom",
    status: "Prikazuje podatke o instalaciji i provjerava odgovara li",
    control: "Pokreće, zaustavlja ili ponovno pokreće poslužitelj (i njegov tunel)",
    logs: "Prikazuje ispis poslužitelja; -f ga prati uživo, --tunnel prikazuje ispis tunela",
    update:
      "Instalira ovu verziju i ponovno pokreće Novogent; prvo ažurira Hermes ako ova verzija to traži ili uz --hermes",
    updateCheck:
      "Isprobava ažuriranje na kopiji podataka i javlja što bi se dogodilo; verzija koja radi ostaje kakva jest",
    rollback: "Vraća verziju koja je bila instalirana prije ove",
    connect: "Mijenja način na koji ljudi pristupaju Novogentu",
    quick: "Otvara privremenu javnu adresu bez Cloudflare računa, do Ctrl+C",
    serve: "Pokreće poslužitelj u ovom terminalu (to pokreće servis)",
    uninstall: "Uklanja servise i instalirane verzije; --purge briše i podatke",
    backup: "Odmah izrađuje sigurnosnu kopiju cijele instalacije, kao i prema rasporedu",
    restore:
      "Zamjenjuje podatke ove instalacije sigurnosnom kopijom i traži njezin ključ za oporavak",
    options: "Opcije:",
    home: "Mapa instalacije (zadano ~/.novogent)",
    lang: "Jezik ovih poruka",
    yes: "Ništa ne pita i svugdje uzima zadani odgovor",
    access: "Kako ljudi pristupaju Novogentu, bez pitanja",
    memory: "Hoće li se u Dockeru pripremiti Honcho za memoriju, bez pitanja",
  },
  system: {
    title: "Ovo računalo",
    checking: "Provjera računala",
    checked: "Računalo je provjereno",
    lowMemory:
      "Ovo računalo ima manje od 2 GB radne memorije. Botovi bi mogli raditi sporo ili stati.",
    lowDisk: "Na disku je slobodno manje od 5 GB.",
    inContainer:
      "Čini se da je ovo spremnik. U spremniku je jednostavnije upotrijebiti Docker sliku Novogenta (deploy/docker).",
  },
  node: {
    looking: "Traženje Nodea za Novogentov poslužitelj",
    hermes: "Node {{version}} iz Hermesa",
    system: "Node {{version}} na ovom računalu ({{path}})",
    installing: "Hermes instalira svoj Node",
    installFailed: "Hermes nije uspio instalirati svoj Node (izlazni kod {{code}}).",
    missing:
      "Ni Hermes ni ovo računalo nemaju Node {{min}} ili noviji, a Hermes ga nije uspio instalirati.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Radna memorija: slobodno {{free}} GB od {{total}} GB",
    disk: "Disk: slobodno {{free}} GB",
    service: "Pozadinski servisi: {{manager}}",
    serviceNone:
      "Nema upravitelja pozadinskih servisa; Novogent radi samo dok je otvoren u terminalu",
    linger:
      "Servisi računa {{user}} zaustavljaju se pri odjavi. Da bi Novogent nastavio raditi, jednom pokrenite: sudo loginctl enable-linger {{user}}",
    container: "Radi u spremniku",
    root: "Radi kao root. Za Botove je sigurniji običan korisnički račun.",
    tools: "Pronađeno: {{tools}}",
    hermesNone: "Na ovom računalu nema Hermesa",
    hermesBroken: "ne radi: {{error}}",
    hermesMethod: "instalirano putem {{method}} u {{dir}}",
    hermesOld: "starije od {{min}}, najstarije verzije Hermesa s kojom Novogent radi",
    hermesNoClient: "ovaj Hermes nema klijent za gateway za Node; ažurirajte ga",
    hermesDesktop: "Instalirana je Hermesova aplikacija za računalo: {{path}}",
    hermesContainer: "Radi spremnik s Hermesom: {{name}}",
    homeMissing: "{{path}} još ne postoji",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_few: "{{count}} agenta: {{names}}",
    homeProfiles_other: "{{count}} agenata: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Model još nije odabran",
    homeGatewayUp: "Gateway radi (v{{version}})",
    homeGatewayDown: "Gateway ne radi",
    homePluginOn: "Novogentov dodatak je uključen ({{target}})",
    homePluginOff: "Novogentov dodatak je povezan, ali isključen ({{target}})",
    homeBotMode: "Ovdje su već Novogentovi Botovi",
  },
  hermes: {
    title: "Hermes",
    looking: "Traženje Hermesa",
    shared:
      "Zaustavljeno jer bi promjena Hermesa mogla prekinuti posao na ovim instalacijama: {{names}}. Prije ažuriranja ili popravka provjerite koje instalacije dijele isti Hermes.",
    unknown: "neprepoznata lokalna instalacija",
    found_one: "Pronađena je {{count}} instalacija Hermesa",
    found_few: "Pronađene su {{count}} instalacije Hermesa",
    found_other: "Pronađeno je {{count}} instalacija Hermesa",
    oldQuestion: "Hermes {{version}} stariji je od verzije {{min}}. Što želite učiniti?",
    update: "Ažuriraj ovaj Hermes",
    install: "Instaliraj novi Hermes službenim instalacijskim programom",
    stop: "Stani ovdje",
    stopHint: "Sami instalirajte Hermes pa ovo ponovno pokrenite",
    missingQuestion:
      "Na ovom računalu nema Hermesa s kojim Novogent može raditi. Instalirati ga sada?",
    namedBroken:
      "Hermes odabran za Novogent ne radi ({{bin}}: {{problem}}). Ništa nije promijenjeno. Popravite taj Hermes ili odaberite drugi pa ovo ponovno pokrenite.",
    namedNoClient:
      "Hermes odabran za Novogent ({{bin}}) nema klijent za gateway koji Novogent treba. Ništa nije promijenjeno. Ažurirajte taj Hermes ili odaberite drugi pa ovo ponovno pokrenite.",
    stopped: "Zaustavljeno. Instalirajte Hermes ({{url}}) pa ponovno pokrenite novogent onboard.",
    stopped_app:
      "Zaustavljeno. Instalirajte Hermes ({{url}}) pa ponovno instalirajte Novogent na ovo računalo.",
    updating: "Hermes se ažurira vlastitim programom za ažuriranje",
    updateFailed: "Ažuriranje Hermesa završilo je s kodom {{code}}.",
    installing: "Pokretanje Hermesova instalacijskog programa ({{url}})",
    installFailed: "Hermesov instalacijski program završio je s kodom {{code}}.",
    installed: "Hermes je instaliran",
    notSettled:
      "Ni nakon instalacije i ažuriranja nema Hermesa s kojim Novogent može raditi. Pokrenite novogent doctor.",
    notSettled_app:
      "Ni nakon instalacije i ažuriranja nema Hermesa s kojim Novogent može raditi. U izborniku odaberite Novogent na ovom računalu > Provjeri ovo računalo.",
    preparing: "Priprema Hermesa za radni prostor",
    prepared: "Hermes je spreman",
  },
  home: {
    title: "Hermesove mape",
    question: "Gdje će biti smješteni Botovi ovog radnog prostora?",
    separate: "U vlastitoj Hermesovoj mapi (preporučeno)",
    separateHint: "{{path}}; vaš Hermes ostaje kakav jest",
    existing: "U vašem Hermesu",
    existingHint_one: "{{path}}; {{count}} agent iz te mape postat će Bot",
    existingHint_few: "{{path}}; {{count}} agenta iz te mape postat će Botovi",
    existingHint_other: "{{path}}; {{count}} agenata iz te mape postat će Botovi",
    existingNew: "{{path}}, izrađuje se sada",
    sharedGateway: "Gateway vašeg Hermesa već radi pa će ga upotrebljavati i Novogent.",
  },
  workspace: {
    question: "Mapa za datoteke i projekte Botova",
    absolute: "Upišite punu putanju: počinje znakom /, a u Windowsu slovom pogona.",
    inRepository:
      "{{repository}} je git repozitorij. Botovi koji rade u njemu smatrali bi ga svojim projektom.",
  },
  port: {
    invalid: "{{port}} nije broj porta (od 1 do 65535).",
    moved: "Port {{from}} je zauzet; Novogent će raditi na portu {{to}}.",
    busy: "Port {{port}} zauzeo je drugi program.",
  },
  access: {
    question: "Kako će ljudi pristupati Novogentu?",
    addressUsed: "Ovu adresu već ima drugi radni prostor. Odaberite drugi naziv hosta.",
    invalidHostname: "Upišite naziv hosta bez https://, npr. novogent.example.com.",
    local: {
      label: "Samo ovo računalo",
      hint: "http://localhost; pristup s drugih mjesta možete dodati kad god želite: Postavke > Udaljeni pristup ili novogent connect",
      hint_app:
        "http://localhost; pristup s drugih mjesta možete dodati kad god želite: u izborniku otvorite Novogent na ovom računalu",
    },
    lan: {
      label: "Lokalna mreža",
      hint: "Mobiteli na istoj mreži otvaraju {{address}}",
      none: "Ovo računalo nema adresu u lokalnoj mreži.",
      passkeys:
        "Preglednici dopuštaju pristupne ključeve i obavijesti samo uz HTTPS ili na localhostu. Na adresi u lokalnoj mreži prijavite se lozinkom.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (preporučeno za pristup s drugih mjesta)",
      hint: "Stalna https adresa na vašoj domeni bez otvorenih portova; potreban je Cloudflare račun na kojem je ta domena",
      hostname: "Adresa na vašoj domeni",
      downloading: "Preuzimanje programa cloudflared",
      downloaded: "Program cloudflared je preuzet",
      needsLogin:
        "Za prijavu na Cloudflare potreban je preglednik. Pokrenite novogent connect u terminalu ili odaberite način s tokenom (cloudflare-token).",
      loginNote:
        "U pregledniku se otvara stranica Cloudflarea: prijavite se, odaberite domenu i odobrite. Ako se preglednik ne otvori, otvorite poveznicu koju ispiše cloudflared.",
      loginFailed: "Prijava na Cloudflare nije dovršena.",
      downloadFailed: "Program cloudflared nije preuzet.",
      creating: "Postavljanje tunela",
      tunnelFailed: "Tunel nije postavljen.",
      routing: "Usmjeravanje adrese na tunel",
      recordExists: "{{host}} već vodi nekamo drugamo. Usmjeriti tu adresu na ovaj tunel?",
      routeFailed: "DNS zapis nije izrađen.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel s tokenom",
      hint: "Izradite tunel na nadzornoj ploči Cloudflarea i zalijepite njegov token; preglednik ovdje nije potreban",
      steps:
        "1. Na nadzornoj ploči Cloudflarea: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Dodajte Public hostname i kao Service upišite {{service}}\n3. Kopirajte token iz prikazane instalacijske naredbe (dugi tekst iza --token).",
      token: "Token tunela",
      invalid: "Ovo ne izgleda kao token tunela.",
    },
    tailscale: {
      label: "Tailscale (privatna mreža)",
      ready: "Vaši uređaji na tailnetu otvaraju https://{{name}}",
      stopped: "Tailscale je instaliran, ali nije povezan. Prvo pokrenite tailscale up.",
      missing: "Tailscale nije instaliran (tailscale.com/download).",
      serving: "Uključivanje adrese na tailnetu",
      serveFailed:
        "Naredba tailscale serve nije uspjela. Možda u administratorskoj konzoli Tailscalea treba uključiti HTTPS za tailnet, a za rad bez sudo Tailscale jednom traži: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "IP adresa računala s proxyjem (Novogent samo od njega prihvaća podatke o posjetiteljima)",
      invalidAddress: "Upišite IP adresu, npr. 192.168.1.10.",
      label: "Vlastita domena i reverse proxy",
      hint: "Caddy, nginx, Traefik ili drugi proxy ispred ovog računala",
      url: "Adresa koju ljudi otvaraju",
      invalid: "Upišite punu adresu, npr. https://novogent.example.com.",
      remote:
        "Radi li proxy na drugom računalu? Tada će Novogent biti dostupan na mreži, a ne samo na ovom računalu.",
      snippet: "Postavke proxyja (spremljene i u mapu {{folder}})",
    },
  },
  app: {
    installing: "Instaliranje Novogenta",
    installed: "Novogent {{folder}} je instaliran",
  },
  plugin: {
    enabling: "Uključivanje Novogentova dodatka za Hermes",
    enabled: "Dodatak je uključen",
    keptFolder: "Mapa dodatka ostala je kakva jest",
    keptFolderNote:
      "Hermes već ima svoju mapu plugins/novogent pa nije mijenjana. Ako želite dodatak iz ove verzije, uklonite je i ovo ponovno pokrenite.",
    reloading: "Učitavanje novog dodatka u Hermes",
    reloaded_one: "Novi dodatak u Hermesu radi za {{count}} Bota",
    reloaded_few: "Novi dodatak u Hermesu radi za {{count}} Bota",
    reloaded_other: "Novi dodatak u Hermesu radi za {{count}} Botova",
    noGateway: "Hermesov gateway ne radi; učitat će novi dodatak kad se pokrene",
    notReloaded: "Hermes je zadržao prethodni dodatak",
    reloadFailed:
      "Za ove Botove Hermes zadržava prethodni dodatak dok se njegov gateway ponovno ne pokrene (hermes gateway restart): {{bots}}.",
    reloadFailed_app:
      "Za ove Botove Hermes zadržava prethodni dodatak dok se njegov gateway ponovno ne pokrene, na primjer pri ponovnom pokretanju ovog računala: {{bots}}.",
  },
  gateway: {
    installing: "Postavljanje Hermesova gatewaya kao servisa",
    installed: "Servis Hermesova gatewaya je spreman",
    failed:
      "Servis Hermesova gatewaya nije postavljen; Novogentov poslužitelj pokrenut će gateway kad mu zatreba",
    stopping: "Zaustavljanje Hermesova gatewaya za Novogentove Botove",
    stopped: "Hermesov gateway je zaustavljen",
    notStopped: "Hermesov gateway nije stao; njegovi Botovi rade dok se ne ugasi",
    checking: "Provjera veze između Novogenta i Hermesa",
    reachable: "Novogent je povezan s Hermesom",
    unreachable: "Novogent se ne može povezati s Hermesom",
    reasonTitle: "Što kaže Hermes",
    repairLater:
      "Botovi ne mogu odgovarati dok se Novogent ne poveže s Hermesom. Kad riješite gore navedeni uzrok, novogent repair će provjeriti i popraviti vezu.",
    repairLater_app:
      "Botovi ne mogu odgovarati dok se Novogent ne poveže s Hermesom. Kad riješite gore navedeni uzrok, u izborniku odaberite Novogent na ovom računalu > Popravi vezu s Hermesom.",
  },
  service: {
    installing: "Postavljanje pozadinskog servisa",
    installed: "Servis je spreman ({{manager}})",
    starting: "Pokretanje Novogenta",
    started: "Novogent je pokrenut",
    unavailable: "Ovo računalo nema upravitelja pozadinskih servisa; Novogent pokrenite sami.",
    linger:
      "Servisi računa {{user}} zaustavljaju se pri odjavi. Da bi Novogent nastavio raditi, jednom pokrenite: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent nastavlja raditi i nakon vaše odjave",
    runYourself: "Novogent se pokreće naredbom",
  },
  health: {
    waiting: "Čekanje na odgovor poslužitelja",
    up: "Poslužitelj odgovara (v{{version}})",
    timeout: "Poslužitelj nije odgovorio u 90 sekundi",
    failed: "Novogent se nije pokrenuo.",
    logsTitle: "Razlog ćete vidjeti naredbom",
  },
  done: {
    title: "Novogent je spreman",
    open: "Otvorite {{url}}",
    addresses: "Odgovara i na ovim adresama:",
    ownerLink:
      "Na ovoj poveznici izradite račun vlasnika radnog prostora; u njoj je i kod za postavljanje:",
    ownerCode: "Kod za postavljanje, ako adresu upisujete sami: {{code}}",
    model: "Aplikacija će zatim zatražiti račun za model, a prvi vas Bot čeka u svojem razgovoru.",
    connectLater: "Za pristup s mobitela ili drugog mjesta: novogent connect",
    outro: "Gotovo.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} već je instaliran u mapi {{home}}. Podaci radnog prostora ostaju, a mijenja se samo ono što odaberete.",
    applying: "Instaliranje",
    stopped: "Instalacija je zaustavljena.",
  },
  doctor: {
    title: "Provjera Novogenta",
    noInstall: "Novogent još nije instaliran u mapi {{home}} (novogent onboard).",
    noInstall_app: "Novogent još nije instaliran u mapi {{home}}.",
    done: "Provjera je završena; ništa nije promijenjeno.",
  },
  status: {
    title: "Instalacija",
    version: "Verzija {{version}} ({{root}})",
    address: "Adresa: {{url}}",
    access: "Pristup: {{kind}}",
    workspace: "Radna mapa: {{path}}",
    hermes: "Hermes: {{bin}}, mapa {{home}}",
    server: "Servis poslužitelja: {{state}}",
    tunnel: "Servis tunela: {{state}}",
    noService: "Nema pozadinskog servisa; pokreće se ručno",
    up: "Odgovara (v{{version}})",
    down: "Ne odgovara",
    ownerLink: "Izrada računa vlasnika (do prvog računa): {{link}}",
    memory: "Memorija (Honcho): {{url}}, {{state}}",
    memoryUp: "radi",
    memoryDown: "zaustavljena",
    memoryUnknown: "Docker ne odgovara",
    kinds: {
      local: "samo ovo računalo",
      lan: "lokalna mreža",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel s tokenom",
      tailscale: "Tailscale",
      proxy: "vlastita domena i reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent nije instaliran u mapi {{home}} (novogent onboard).",
    notInstalled_app: "Novogent nije instaliran u mapi {{home}}.",
    noService: "Ova instalacija nema pozadinski servis; pokrenite je naredbom novogent serve.",
    noService_app:
      "Ova instalacija radi bez pozadinskog servisa pa je aplikacija ne može pokrenuti ni zaustaviti.",
    started: "Pokrenuto",
    stopped: "Zaustavljeno",
    restarted: "Ponovno pokrenuto",
    restartYourself: "Za prelazak na novu verziju ponovno pokrenite novogent serve.",
    restartYourself_app: "Za prelazak na novu verziju ponovno pokrenite Novogent ondje gdje radi.",
  },
  memory: {
    ask: "Postaviti memoriju na ovom računalu? Novogent sada u Docker preuzima Honcho, uslugu za memoriju, a pokreće ga kad u aplikaciji odaberete modele za memoriju.",
    preparing: "Preuzimanje Honcha za memoriju (prvi put traje nekoliko minuta)",
    prepared: "Honcho za memoriju je preuzet",
    turnOn:
      "Za uključivanje memorije u aplikaciji otvorite Postavke > Memorija, odaberite modele pa „Postavi memoriju”.",
    elsewhere:
      "Memorija radi na Honchu. Novogent ga sam postavlja na Linuxu i macOS-u. Na ovom računalu povežite Honcho koji sami pokrećete: u aplikaciji otvorite Postavke > Memorija.",
    docker: {
      missing:
        "Memorija radi na Honchu u Dockeru, a na ovom računalu nema Dockera. Instalirajte Docker s Composeom pa postavite memoriju u aplikaciji: Postavke > Memorija.",
      stopped:
        "Memorija radi na Honchu u Dockeru, a Docker nije pokrenut. Pokrenite ga pa postavite memoriju u aplikaciji: Postavke > Memorija.",
      denied:
        "Memorija radi na Honchu u Dockeru, a Docker odbija ovaj korisnički račun. Dodajte račun u grupu docker pa postavite memoriju u aplikaciji: Postavke > Memorija.",
    },
    problems: {
      unsupported: "Novogent sam postavlja Honcho za memoriju samo na Linuxu i macOS-u.",
      noDocker: "Nedostaje Docker s Composeom.",
      dockerStopped: "Docker nije pokrenut.",
      dockerDenied: "Docker odbija ovaj korisnički račun.",
      portsBusy: "Portove koje treba Honcho za memoriju zauzeo je drugi program.",
      download:
        "Honcho za memoriju nije preuzet; pokušajte ponovno u aplikaciji: Postavke > Memorija.",
      start: "Honcho za memoriju nije se pokrenuo.",
      timeout: "Honcho za memoriju nije odgovorio na vrijeme.",
      database: "Čitanje baze podataka memorije ili upisivanje u nju nije uspjelo.",
    },
    failed:
      "Honcho za memoriju nije pripremljen; pokušajte ponovno u aplikaciji: Postavke > Memorija.",
    updating: "Ažuriranje Honcha za memoriju",
    updated: "Honcho za memoriju je ažuran",
    updateFailed: "Honcho za memoriju nije ažuriran",
    updateFailedNote:
      "Honcho za memoriju i dalje radi na ranijoj verziji. Provjerite radi li Docker pa ponovno ažurirajte.",
  },
  update: {
    title: "Ažuriranje Novogenta",
    done: "Ažurirano.",
    same: "Novogent {{version}} već je na ovom izdanju.",
    older:
      "U ovom je paketu verzija {{version}}, starija od instalirane {{installed}}. Na raniju verziju vraća vas novogent rollback.",
    older_app:
      "U ovoj je aplikaciji verzija {{version}}, starija od instalirane {{installed}}. Za raniju verziju u izborniku odaberite Novogent na ovom računalu > Vrati prethodnu verziju.",
    busy: "U tijeku je izrada ili vraćanje sigurnosne kopije. Ažurirajte kad završi.",
    checkTitle: "Provjera ažuriranja na Novogent {{version}}",
    checkInstalled: "Paketi nove verzije mogu se instalirati",
    checkBefore: "Prije ažuriranja",
    checkOneWay:
      "Ovo ažuriranje Botovima daje nove identitete i nakon uspjeha ga novogent rollback ne može poništiti. Prvo izradite kopiju diska ovog računala.",
    checkHermes: "Ažuriranje i Hermes podiže na najnoviju verziju, a to se ne može poništiti.",
    checkUntried:
      "Provjera ne može isprobati pokretanje nove verzije. Ako se ne pokrene, ažuriranje vraća ovu verziju.",
    checkDone:
      "Ažuriranje je na kopiji vaših podataka prošlo bez problema. Ništa nije promijenjeno i Novogent {{version}} cijelo je vrijeme radio. Za instalaciju pokrenite novogent update.",
    checkFailed:
      "Ažuriranje bi ovdje stalo. Ništa nije promijenjeno i Novogent {{version}} cijelo je vrijeme radio.",
    diskFilled:
      "Disk se napunio dok se spremala baza podataka memorije. Oslobodite prostor pa ponovno ažurirajte.",
    noRoom: "Za ažuriranje na ovom disku treba {{needed}} slobodnog prostora, a ima ga {{free}}.",
    hermesNeeded:
      "Ova verzija treba Hermes {{min}} ili noviji, a instaliran je {{version}}. Hermes će se ažurirati nakon što se nova verzija isproba na kopiji vaših podataka.",
    hermesOld:
      "Hermes je i dalje na verziji {{version}}, a ova verzija Novogenta treba {{min}} ili noviju. Novogent nije promijenjen. Ažurirajte Hermes, a zatim ponovno Novogent.",
    hermesUntested:
      "Ova verzija Novogenta još nije isprobana s Hermesom {{version}}; najnovija isprobana je {{tested}}. Na stranici Postavke > Poslužitelj vidjet ćete utječe li to na neki dio Novogenta.",
    stopping: "Zaustavljanje poslužitelja",
    stopped: "Poslužitelj je zaustavljen",
    saving: "Spremanje baze podataka u trenutačnom stanju",
    saved: "Baza podataka je spremljena u {{file}}",
    savingMemory: "Spremanje baze podataka memorije",
    memorySaved: "Baza podataka memorije je spremljena u {{file}}",
    memoryNotSaved:
      "Baza podataka memorije nije spremljena pa memorija ovaj put ostaje na sadašnjoj verziji.",
    memoryKept:
      "Memorija ostaje na sadašnjoj verziji jer njezina baza podataka prije toga nije spremljena.",
    trying: "Isprobavanje promjena baze podataka na kopiji",
    tried_one: "{{count}} promjena baze podataka prolazi bez problema",
    tried_few: "{{count}} promjene baze podataka prolaze bez problema",
    tried_other: "{{count}} promjena baze podataka prolazi bez problema",
    noChanges: "Ova verzija ništa ne mijenja u bazi podataka",
    transferring: "Provjera identiteta Botova i zapisa radnog prostora",
    transferred: "Zapisi radnog prostora i veze Botova su provjereni",
    incompatible:
      "Ovo izdanje ne može otvoriti sve radne prostore. Odaberite izdanje koje ih podržava.",
    protected:
      "U ovoj su instalaciji i drugi radni prostori. Deinstalirajte je bez brisanja njihovih podataka.",
    savedTransfer:
      "Za ovo izdanje već postoji ranija baza podataka. Njezine datoteke za oporavak su sačuvane.",
    uncertain:
      "Neki se zapisi ne mogu potvrditi. Potrebni su izvorna instalacija Hermesa, povijest Botova i radna mapa.",
    unverified: {
      home: "{{subject}} nije ono s čime je ova instalacija postavljena. Vratite izvornu Hermesovu mapu, poveznicu na dodatak i radnu mapu pa ponovno ažurirajte.",
      renamed:
        "Bot {{subject}} prije je imao drugo ime pa se njegovi raniji zapisi ne mogu razlikovati od zapisa drugog Bota.",
      older:
        "{{subject}} potječe iz vremena prije Bota s tim imenom pa možda pripada nekom ranijem Botu. I kopirana ili vraćena Hermesova mapa izgleda novija od svojih zapisa.",
      history:
        "Radnje zabilježene za Bota {{subject}} nalaze se u povijesti drugog Bota pa možda pripadaju njemu.",
      folder: "{{subject}} je poveznica. Na to mjesto stavite samu mapu pa ponovno ažurirajte.",
      database: "Ovu bazu podataka nije zapisala nijedna objavljena verzija ({{subject}}).",
      record: "Ovaj se zapis ne može pročitati: {{subject}}.",
      changed: "Tijekom ažuriranja promijenilo se: {{subject}}. Ponovno ažurirajte.",
    },
    deletedBots:
      "Zapisi i datoteke izbrisanih Botova sačuvani su pod njihovim identitetom: {{names}}.",
    severalPeople:
      "Sada svatko ima svoje razgovore. Dosadašnji ostaju prvom vlasniku, a svi ostali računi mogu razgovarati sa svakim Botom i davati mu zadatke. To možete promijeniti na stranici Postavke > Ljudi.",
    unclaimed_one:
      "Ne zna se tko je postavio {{count}} rutinu ili karticu pa zasad samo čita. Otvorite je i spremite pa će raditi u vaše ime.",
    unclaimed_few:
      "Ne zna se tko je postavio {{count}} rutine ili kartice pa zasad samo čitaju. Otvorite i spremite svaku pa će raditi u vaše ime.",
    unclaimed_other:
      "Ne zna se tko je postavio {{count}} rutina ili kartica pa zasad samo čitaju. Otvorite i spremite svaku pa će raditi u vaše ime.",
    trialFailed: "Promjene baze podataka iz nove verzije nisu uspjele na kopiji",
    stoppedBy: "Što je zaustavilo ažuriranje",
    unchanged: "Ništa nije promijenjeno: Novogent {{version}} ponovno radi s istim podacima.",
    stillDown:
      "Ništa nije promijenjeno, ali Novogent {{version}} nije odgovorio nakon ponovnog pokretanja. Razlog ćete vidjeti naredbom novogent logs.",
    stillDown_app:
      "Ništa nije promijenjeno, ali Novogent {{version}} nije odgovorio nakon ponovnog pokretanja. Razlog pogledajte u izborniku: Novogent na ovom računalu > Ispis poslužitelja.",
    waiting: "Čekanje na odgovor Novogenta {{version}}",
    noAnswer: "Novogent {{version}} nije odgovorio",
    didNotStart: "Novogent {{version}} nije se pokrenuo.",
    serverOutput: "Posljednji ispis poslužitelja:",
    reverting: "Povratak na verziju {{version}}, s bazom podataka kakva je bila prije ažuriranja",
    reverted:
      "Novogent {{version}} ponovno radi s podacima kakvi su bili prije ažuriranja. Ažuriranje nije primijenjeno.",
    revertFailed:
      "Ni Novogent {{version}} nije se pokrenuo. Baza podataka kakva je bila prije ažuriranja nalazi se u {{file}}. Razlog ćete vidjeti naredbom novogent logs.",
    revertFailed_app:
      "Ni Novogent {{version}} nije se pokrenuo. Baza podataka kakva je bila prije ažuriranja nalazi se u {{file}}. Razlog pogledajte u izborniku: Novogent na ovom računalu > Ispis poslužitelja.",
    cannotRevert:
      "Nema ranije verzije na koju biste se vratili. Razlog ćete vidjeti naredbom novogent logs.",
    cannotRevert_app:
      "Nema ranije verzije na koju biste se vratili. Razlog pogledajte u izborniku: Novogent na ovom računalu > Ispis poslužitelja.",
  },
  connect: {
    title: "Kako ljudi pristupaju Novogentu",
    address: "Nova adresa",
    done: "Novogent je dostupan na adresi {{url}}.",
  },
  quick: {
    starting: "Otvaranje privremene adrese",
    ready: "Privremena adresa (do Ctrl+C)",
    temporary:
      "Svatko s ovom adresom može otvoriti stranicu za prijavu. Mijenja se pri svakom pokretanju; za stalnu adresu pokrenite novogent connect.",
    closed: "Privremena adresa je zatvorena.",
  },
  backup: {
    title: "Izrada sigurnosne kopije Novogenta",
    off: "Sigurnosne kopije još nemaju ključ za oporavak. Uključite ih u aplikaciji: Postavke > Sigurnosne kopije. Ključ se prikazuje samo jednom.",
    steps: {
      hermes:
        "Kopiranje Hermesa: svi Botovi, njihovi razgovori, memorija, vještine, rutine i prijave",
      database: "Kopiranje Novogentove baze podataka i tajnih ključeva",
      memory: "Kopiranje baze podataka memorije",
      archive: "Šifriranje kopije ključem za oporavak, zajedno s radnom mapom",
      folder: "Kopiranje u mapu za sigurnosne kopije",
      s3: "Prijenos u pohranu",
    },
    problems: {
      off: "Sigurnosne kopije još nemaju ključ za oporavak.",
      notInstalled: "Novogent ovdje nije instaliran.",
      busy: "Već je u tijeku izrada ili vraćanje druge sigurnosne kopije.",
      hermes: "Hermes nije uspio izraditi svoju sigurnosnu kopiju.",
      database: "Novogentova baza podataka ne može se pročitati.",
      archive: "Datoteka sigurnosne kopije nije zapisana. Provjerite slobodan prostor na disku.",
    },
    done: "Sigurnosna kopija je izrađena: {{file}} ({{size}})",
    missingMachines:
      "U ovoj kopiji nedostaju podaci iz barem jedne instalacije Hermesa. Provjerite veze na stranici Postavke > Poslužitelj pa izradite novu kopiju.",
    missingMemory: "U ovoj kopiji nema baze podataka memorije jer njezin Honcho nije radio.",
    missingHermesFiles: "Hermes je izostavio neke svoje datoteke; sve ostalo je u kopiji.",
    folderFailed: "Kopiranje u mapu za sigurnosne kopije nije uspjelo.",
    s3Failed: "Prijenos u pohranu nije uspio.",
  },
  restore: {
    title: "Vraćanje sigurnosne kopije",
    noFile: "Na putanji {{file}} nema datoteke.",
    askKey: "Ključ za oporavak ove sigurnosne kopije",
    notAKey: "Ključ za oporavak počinje s AGE-SECRET-KEY-PQ-1.",
    fetching: "Preuzimanje sigurnosne kopije iz pohrane",
    opening: "Otvaranje sigurnosne kopije",
    opened: "Otvorena je sigurnosna kopija, izrađena {{date}}",
    wrongKey: "Ovaj ključ za oporavak ne otvara sigurnosnu kopiju.",
    notABackup: "Ova datoteka nije Novogentova sigurnosna kopija ili je oštećena.",
    summaryTitle: "U sigurnosnoj kopiji",
    summary: "Izrađeno {{date}}: Novogent {{novogent}}, Hermes {{hermes}}.",
    summaryMemory: "Sadrži i bazu podataka memorije.",
    summaryNoMemory: "Ne sadrži bazu podataka memorije.",
    undoPoint: "Prvo se izrađuje kopija ove instalacije, tako da se vraćanje može poništiti",
    undoPointMade: "Kopija ove instalacije je u {{file}}",
    stopping: "Zaustavljanje Novogenta i njegovih Botova",
    steps: {
      hermes: "Vraćanje Hermesa: svi Botovi, njihovi razgovori, memorija i prijave",
      database: "Vraćanje Novogentove baze podataka i tajnog ključa",
      workspace: "Vraćanje radne mape",
      memory: "Vraćanje baze podataka memorije i pokretanje njezina Honcha",
    },
    hermesNote: "Hermes je izostavio neke datoteke:",
    hermesRefused:
      "Hermes je odbio sigurnosnu kopiju i ništa nije vratio. Ova instalacija nije promijenjena.",
    unchanged: "Novogent ponovno radi kao prije.",
    startYourself: "Ponovno pokrenite Novogent: ova instalacija nema servis koji bi ga pokrenuo.",
    workspaceAside: "Radna mapa koja je bila ovdje sada je {{folder}}.",
    memoryFailed:
      "Honcho za memoriju nije vraćen: {{problem}} Botovi neće imati pristup memoriji dok ponovno ne proradi.",
    done: "Vraćeno. Ako to želite poništiti, istim ključem za oporavak vratite {{file}}.",
    failed: "Vraćanje je stalo prije kraja.",
    undo: "Dio sigurnosne kopije već je vraćen. Za povratak na staro istim ključem za oporavak vratite {{file}}.",
  },
  rollback: {
    incompatible:
      "Ova verzija ne može čitati ID-ove Botova iz radnog prostora. Vratite raniju verziju zajedno s njezinom bazom podataka i radnim mapama.",
    none: "Nema ranije verzije na koju biste se vratili.",
    done: "Ponovno je aktivna verzija {{folder}}.",
  },
  repair: {
    title: "Popravljanje veze između Novogenta i Hermesa",
    noVersion:
      "U ovoj instalaciji nema verzije koja bi se popravila; za ponovnu instalaciju pokrenite novogent onboard.",
    noVersion_app:
      "U ovoj instalaciji nema verzije koja bi se popravila; u izborniku odaberite Novogent na ovom računalu > Ponovno pokreni instalaciju.",
    moved: "Novogent sada pokreće Hermes iz {{to}} (prije: {{from}})",
    gateway: "Ažuriranje servisa Hermesova gatewaya",
    gatewayStarted: "Servis Hermesova gatewaya je ažuran i radi",
    gatewayFailed: "Servis Hermesova gatewaya nije se pokrenuo",
    noGatewayService:
      "U ovoj Hermesovoj mapi nema servisa za gateway; gateway pokreće Novogentov poslužitelj",
    done: "Popravljeno: Novogent je povezan s Hermesom.",
    notDone:
      "Novogent se i dalje ne može povezati s Hermesom; uzrok je u gornjoj Hermesovoj poruci.",
    stopped: "Popravak je zaustavljen.",
  },
  uninstall: {
    purgeQuestion:
      "Izbrisati {{home}} zajedno s bazom podataka radnog prostora, njezinim tajnim ključem i Hermesovom mapom koju upotrebljava Novogent? To se ne može poništiti.",
    keptData:
      "Uklonjeno. Podaci radnog prostora ostaju u mapi {{home}}; novogent onboard će ih ponovno pronaći.",
    keptData_app:
      "Uklonjeno. Podaci radnog prostora ostaju u mapi {{home}} i bit će tu kad ponovno instalirate Novogent na ovo računalo.",
    purged: "Uklonjeno, zajedno sa svim podacima.",
  },
};
