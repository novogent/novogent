import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "da",
    no: "ne",
    cancelled:
      "Zaustavljeno. Završeni koraci ostaju kakvi jesu. Za nastavak ponovo pokrenite komandu.",
    needsAnswer:
      "Nema odgovora na „{{question}}”. Pokrenite komandu u terminalu ili navedite odgovor kao opciju (novogent help).",
  },
  companion: {
    title: "Povežite Hermes s postojećim radnim prostorom",
    origin:
      "Upišite HTTPS adresu radnog prostora. Na samom serveru možete koristiti http://127.0.0.1 s portom servera.",
    name: "Dajte naziv instalaciji Hermesa na ovom računaru. S istim nazivom je kasnije možete ponovo povezati.",
    invalidName:
      "Upišite od 1 do 32 znaka: mala slova od a do z, cifre ili crtice. Prvi znak mora biti slovo ili cifra.",
    invalidOrigin:
      "Upišite samo adresu radnog prostora. Za povezivanje na daljinu potreban je HTTPS.",
    secret: "Upišite jednokratni kod za uparivanje. U radnom prostoru je pod Postavke > Server.",
    code: "Upišite cijeli kod za uparivanje.",
    restore:
      "Vratiti izgubljenu instalaciju Hermesa na ovaj računar iz sigurnosne kopije radnog prostora?",
    renewCode:
      "Pod Postavke > Server obnovite kod za izgubljenu instalaciju i upišite ga ovdje. Po kodu se prepoznaje radni prostor.",
    backupFile: "Upišite punu putanju do vlasnikove .age sigurnosne kopije na ovom računaru.",
    invalidFile: "Upišite punu putanju do postojećeg .age fajla.",
    installation: "Kopirajte ID izgubljene instalacije, pod Postavke > Server, i upišite ga ovdje.",
    invalidInstallation: "Upišite cijeli ID instalacije, zajedno s crticama.",
    restoring: "Vraćanje odabrane instalacije Hermesa",
    restoreFailed:
      "Instalacija nije vraćena. Provjerite sigurnosnu kopiju, radni prostor i ID instalacije. Ako želite vratiti drugu instalaciju, upišite novi naziv.",
    incomplete:
      "U ovom folderu već ima podataka. Da vratite sigurnosnu kopiju, počnite ponovo s nazivom koji nije u upotrebi.",
    retry:
      "Ova instalacija čeka uparivanje. Otvorite program za instalaciju, upišite isti naziv i adresu radnog prostora i obnovite kod za ovu instalaciju pod Postavke > Server.",
    foreign: "Ovaj naziv pripada drugom radnom prostoru. Odaberite novi naziv.",
    busy: "Uparivanje ili održavanje ove instalacije Hermesa je već u toku. Sačekajte da završi.",
    protected:
      "U ovom folderu su odvojene instalacije Hermesa. Uklonite Novogent bez brisanja podataka.",
    options:
      "Ovu vezu možete održavati bez ažuriranja Hermesa i bez brisanja njegovih podataka. Izostavite --hermes i --purge.",
    missing: "Nema uparene instalacije s tim nazivom. Provjerite naziv ili ponovo uparite Hermes.",
    incompatible:
      "Ovoj instalaciji treba Hermes {{min}} ili noviji i njegov gateway klijent. Provjerite koja je verzija instalirana na ovom računaru.",
    working:
      "Nije potvrđeno da Botovi miruju. Provjerite Hermes i sačekajte da završi posao u toku.",
    older:
      "Ovaj paket je stariji od instalirane verzije. Koristite rollback s istim nazivom instalacije.",
    affected: "Promjena utiče na sljedeće Botove na instalaciji {{name}}: {{bots}}.",
    maintained:
      "Instalacija {{name}} je ponovo povezana s radnim prostorom, uz Novogent {{version}}.",
    removed:
      "Usluga za povezivanje i instalirane verzije su uklonjene. Hermesov folder, uparivanje i radni prostor su netaknuti.",
    maintenanceFailed:
      "Održavanje nije uspjelo. Prije novog pokušaja provjerite fajlove ove instalacije i vezu s radnim prostorom.",
    recovered:
      "Vraćena je prethodna verzija. Da ponovo pokušate promjenu, još jednom pokrenite komandu.",
    recoveryFailed:
      "Oporavak nije završen. Provjerite Hermes i vezu s radnim prostorom pa pokrenite repair s istim nazivom.",
    unavailable: "Na ovom računaru ne može raditi pozadinska usluga.",
    pairing: "Provjera radnog prostora i instalacije Hermesa",
    failed:
      "Veza nije potvrđena. Provjerite adresu i zatražite novi kod od vlasnika radnog prostora.",
    done: "Hermes je uparen. Stanje provjera pristupa pogledajte pod Postavke > Server.",
  },
  help: {
    companion: "Povezuje zasebnu instalaciju Hermesa s postojećim radnim prostorom",
    usage: "Upotreba: novogent <command> [opcije]",
    onboard: "Instalira Novogent na ovaj računar ili ponavlja instalaciju",
    doctor: "Provjerava ovaj računar, njegov Hermes i instalaciju, a ništa ne mijenja",
    repair: "Ponovo pronalazi Hermes i otklanja ono zbog čega se Novogent ne može povezati s njim",
    status: "Prikazuje instalaciju i provjerava odgovara li",
    control: "Pokreće, zaustavlja ili ponovo pokreće server (i njegov tunel)",
    logs: "Prikazuje ispis servera; -f ga prati uživo, --tunnel prikazuje ispis tunela",
    update:
      "Instalira ovu verziju i ponovo pokreće Novogent; prvo ažurira Hermes ako ova verzija to traži ili uz --hermes",
    updateCheck:
      "Isprobava ažuriranje na kopiji podataka i javlja šta bi uradilo; verzija koja radi ostaje ista",
    rollback: "Vraća verziju instaliranu prije ove",
    connect: "Mijenja način na koji ljudi pristupaju Novogentu",
    quick: "Otvara privremenu javnu adresu bez Cloudflare računa, dok ne pritisnete Ctrl+C",
    serve: "Pokreće server u ovom terminalu (ovu komandu koristi usluga)",
    uninstall: "Uklanja usluge i instalirane verzije; --purge briše i podatke",
    backup: "Odmah pravi sigurnosnu kopiju cijele instalacije, kao i po rasporedu",
    restore:
      "Zamjenjuje podatke ove instalacije sigurnosnom kopijom i traži njen ključ za oporavak",
    options: "Opcije:",
    home: "Folder instalacije (zadano ~/.novogent)",
    lang: "Jezik ovih poruka",
    yes: "Ništa ne pita i za svako pitanje uzima zadani odgovor",
    access: "Kako ljudi pristupaju Novogentu, bez pitanja",
    memory: "Određuje hoće li se u Dockeru pripremiti Honcho za memoriju, bez pitanja",
  },
  system: {
    title: "Ovaj računar",
    checking: "Provjera ovog računara",
    checked: "Računar je provjeren",
    lowMemory:
      "Ovaj računar ima manje od 2 GB radne memorije. Botovi bi mogli raditi sporo ili stati.",
    lowDisk: "Na disku je slobodno manje od 5 GB.",
    inContainer:
      "Ovo izgleda kao kontejner. U kontejneru je jednostavnije koristiti gotovu Docker sliku Novogenta (deploy/docker).",
  },
  node: {
    looking: "Traženje Nodea koji će pokretati server Novogenta",
    hermes: "Node {{version}} iz Hermesa",
    system: "Node {{version}} na ovom računaru ({{path}})",
    installing: "Hermes instalira svoj Node",
    installFailed: "Hermes nije uspio instalirati svoj Node (izlazni kod {{code}}).",
    missing:
      "Ni Hermes ni ovaj računar nemaju Node {{min}} ili noviji, a Hermes ga nije uspio instalirati.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Radna memorija: slobodno {{free}} GB od {{total}} GB",
    disk: "Disk: slobodno {{free}} GB",
    service: "Pozadinske usluge: {{manager}}",
    serviceNone:
      "Nema upravitelja pozadinskih usluga, pa Novogent radi samo dok je terminal otvoren",
    linger:
      "Usluge računa {{user}} prestaju raditi nakon odjave. Da Novogent nastavi raditi, jednom pokrenite: sudo loginctl enable-linger {{user}}",
    container: "Radi u kontejneru",
    root: "Radi kao root. Za Botove je sigurniji običan korisnički račun.",
    tools: "Pronađeno: {{tools}}",
    hermesNone: "Na ovom računaru nema Hermesa",
    hermesBroken: "ne radi: {{error}}",
    hermesMethod: "instaliran u {{dir}}, način: {{method}}",
    hermesOld: "stariji od verzije {{min}}, najstarije s kojom Novogent radi",
    hermesNoClient: "ovaj Hermes nema gateway klijent za Node; ažurirajte ga",
    hermesDesktop: "Instalirana je Hermesova aplikacija za računar: {{path}}",
    hermesContainer: "Radi kontejner s Hermesom: {{name}}",
    homeMissing: "{{path}} još ne postoji",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_few: "{{count}} agenta: {{names}}",
    homeProfiles_other: "{{count}} agenata: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Model još nije odabran",
    homeGatewayUp: "Gateway radi (v{{version}})",
    homeGatewayDown: "Gateway ne radi",
    homePluginOn: "Dodatak Novogenta je uključen ({{target}})",
    homePluginOff: "Dodatak Novogenta je povezan, ali isključen ({{target}})",
    homeBotMode: "Već sadrži Botove Novogenta",
  },
  hermes: {
    title: "Hermes",
    looking: "Traženje Hermesa",
    shared:
      "Zaustavljeno, jer bi promjena Hermesa mogla prekinuti posao na ovim instalacijama: {{names}}. Prije ažuriranja ili popravke provjerite koje instalacije dijele Hermes.",
    unknown: "nepoznata lokalna instalacija",
    found_one: "Pronađen je {{count}} Hermes",
    found_few: "Pronađena su {{count}} Hermesa",
    found_other: "Pronađeno je {{count}} Hermesa",
    oldQuestion: "Hermes {{version}} je stariji od verzije {{min}}. Šta želite uraditi?",
    update: "Ažuriraj ovaj Hermes",
    install: "Instaliraj novi Hermes zvaničnim programom za instalaciju",
    stop: "Stani ovdje",
    stopHint: "Sami instalirajte Hermes pa ponovite postupak",
    missingQuestion:
      "Na ovom računaru nema Hermesa koji Novogent može koristiti. Instalirati ga sada?",
    namedBroken:
      "Hermes odabran za Novogent ne radi ({{bin}}: {{problem}}). Ništa nije promijenjeno. Popravite taj Hermes ili odaberite drugi pa ponovite postupak.",
    namedNoClient:
      "Hermes odabran za Novogent ({{bin}}) nema gateway klijent koji Novogentu treba. Ništa nije promijenjeno. Ažurirajte taj Hermes ili odaberite drugi pa ponovite postupak.",
    stopped: "Zaustavljeno. Instalirajte Hermes ({{url}}) pa ponovo pokrenite novogent onboard.",
    stopped_app:
      "Zaustavljeno. Instalirajte Hermes ({{url}}) pa ponovo instalirajte Novogent na ovaj računar.",
    updating: "Hermes se ažurira vlastitim programom za ažuriranje",
    updateFailed: "Ažuriranje Hermesa je završilo s kodom {{code}}.",
    installing: "Radi program za instalaciju Hermesa ({{url}})",
    installFailed: "Program za instalaciju Hermesa je završio s kodom {{code}}.",
    installed: "Hermes je instaliran",
    notSettled:
      "Ni nakon instalacije i ažuriranja nema Hermesa koji Novogent može koristiti. Pokrenite novogent doctor.",
    notSettled_app:
      "Ni nakon instalacije i ažuriranja nema Hermesa koji Novogent može koristiti. Otvorite u meniju: Novogent na ovom računaru > Provjeri ovaj računar.",
    preparing: "Priprema Hermesa za radni prostor",
    prepared: "Hermes je spreman",
  },
  home: {
    title: "Hermesovi folderi",
    question: "Gdje će biti smješteni Botovi radnog prostora?",
    separate: "U zasebnom Hermesovom folderu (preporučeno)",
    separateHint: "{{path}}; vaš Hermes ostaje kakav jeste",
    existing: "U vašem Hermesu",
    existingHint_one: "{{path}}; {{count}} agent iz njega postaje Bot",
    existingHint_few: "{{path}}; {{count}} agenta iz njega postaju Botovi",
    existingHint_other: "{{path}}; {{count}} agenata iz njega postaju Botovi",
    existingNew: "{{path}}, pravi se sada",
    sharedGateway: "Gateway vašeg Hermesa radi, pa ga koristi i Novogent.",
  },
  workspace: {
    question: "Folder za fajlove i projekte Botova",
    absolute: "Navedite punu putanju: počinje znakom / ili, na Windowsu, slovom diska.",
    inRepository:
      "{{repository}} je git repozitorij. Botovi koji rade u njemu smatrali bi ga svojim projektom.",
  },
  port: {
    invalid: "{{port}} nije broj porta (od 1 do 65535).",
    moved: "Port {{from}} je zauzet, pa Novogent koristi {{to}}.",
    busy: "Port {{port}} koristi drugi program.",
  },
  access: {
    question: "Kako će ljudi pristupati Novogentu?",
    addressUsed: "Ovu adresu koristi drugi radni prostor. Odaberite drugi naziv hosta.",
    invalidHostname: "Navedite naziv hosta, npr. novogent.example.com, bez https://.",
    local: {
      label: "Samo ovaj računar",
      hint: "http://localhost; pristup s drugih mjesta možete dodati bilo kad pod Postavke > Daljinski pristup ili komandom novogent connect",
      hint_app:
        "http://localhost; pristup s drugih mjesta možete dodati bilo kad u meniju Novogent na ovom računaru",
    },
    lan: {
      label: "Lokalna mreža",
      hint: "Telefoni u istoj mreži otvaraju {{address}}",
      none: "Ovaj računar nema adresu u lokalnoj mreži.",
      passkeys:
        "Preglednici dozvoljavaju pristupne ključeve i obavještenja samo preko HTTPS-a ili na localhostu. Na adresi u lokalnoj mreži prijavite se lozinkom.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (preporučeno za pristup s drugih mjesta)",
      hint: "Stalna https adresa na vašoj domeni, bez otvorenih portova; potreban je Cloudflare račun na kojem je ta domena",
      hostname: "Adresa na vašoj domeni",
      downloading: "Preuzimanje programa cloudflared",
      downloaded: "cloudflared je preuzet",
      needsLogin:
        "Za prijavu na Cloudflare potreban je preglednik. Pokrenite novogent connect u terminalu ili odaberite način s tokenom (cloudflare-token).",
      loginNote:
        "U pregledniku se otvara stranica Cloudflarea: prijavite se, odaberite domenu i odobrite. Ako se preglednik ne otvori, otvorite link koji ispiše cloudflared.",
      loginFailed: "Prijava na Cloudflare nije završena.",
      downloadFailed: "cloudflared nije preuzet.",
      creating: "Postavljanje tunela",
      tunnelFailed: "Tunel nije postavljen.",
      routing: "Usmjeravanje adrese na tunel",
      recordExists: "{{host}} već vodi na drugo mjesto. Usmjeriti tu adresu na ovaj tunel?",
      routeFailed: "DNS zapis nije napravljen.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel s tokenom",
      hint: "Napravite tunel na kontrolnoj tabli Cloudflarea i zalijepite njegov token; ovdje ne treba preglednik",
      steps:
        "1. Na kontrolnoj tabli Cloudflarea: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Dodajte public hostname i kao service upišite {{service}}\n3. Kopirajte token iz komande za instalaciju koja je tamo prikazana (dugi tekst iza --token).",
      token: "Token tunela",
      invalid: "Ovo ne izgleda kao token tunela.",
    },
    tailscale: {
      label: "Tailscale (privatna mreža)",
      ready: "Vaši uređaji u tailnetu otvaraju https://{{name}}",
      stopped: "Tailscale je instaliran, ali nije povezan. Prvo pokrenite tailscale up.",
      missing: "Tailscale nije instaliran (tailscale.com/download).",
      serving: "Uključivanje adrese u tailnetu",
      serveFailed:
        "Komanda tailscale serve nije uspjela. Možda treba uključiti HTTPS za tailnet u administratorskoj konzoli Tailscalea, a za rad bez sudo jednom treba pokrenuti: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "IP adresa računara na kojem je proxy (Novogent samo od njega prihvata podatak ko mu pristupa)",
      invalidAddress: "Navedite IP adresu, npr. 192.168.1.10.",
      label: "Vlastita domena i reverse proxy",
      hint: "Caddy, nginx, Traefik ili drugi proxy ispred ovog računara",
      url: "Adresa koju ljudi otvaraju",
      invalid: "Navedite punu adresu, npr. https://novogent.example.com.",
      remote:
        "Radi li proxy na drugom računaru? Tada Novogent prima veze iz mreže, a ne samo s ovog računara.",
      snippet: "Postavke za proxy (sačuvane i u {{folder}})",
    },
  },
  app: {
    installing: "Instaliranje Novogenta",
    installed: "Novogent {{folder}} je instaliran",
  },
  plugin: {
    enabling: "Uključivanje dodatka Novogenta za Hermes",
    enabled: "Dodatak je uključen",
    keptFolder: "Folder dodatka nije mijenjan",
    keptFolderNote:
      "Hermes već ima vlastiti folder plugins/novogent, pa nije mijenjan. Da koristite dodatak iz ove verzije, uklonite taj folder i ponovite postupak.",
    reloading: "Učitavanje novog dodatka u Hermes",
    reloaded_one: "Hermes koristi novi dodatak za {{count}} Bota",
    reloaded_few: "Hermes koristi novi dodatak za {{count}} Bota",
    reloaded_other: "Hermes koristi novi dodatak za {{count}} Botova",
    noGateway: "Hermesov gateway ne radi; novi dodatak će učitati kad se pokrene",
    notReloaded: "Hermes je zadržao prethodni dodatak",
    reloadFailed:
      "Hermes koristi prethodni dodatak dok se njegov gateway ponovo ne pokrene (hermes gateway restart). Botovi: {{bots}}.",
    reloadFailed_app:
      "Hermes koristi prethodni dodatak dok se njegov gateway ponovo ne pokrene, npr. kad ponovo pokrenete računar. Botovi: {{bots}}.",
  },
  gateway: {
    installing: "Postavljanje Hermesovog gatewaya kao usluge",
    installed: "Usluga Hermesovog gatewaya je spremna",
    failed:
      "Usluga Hermesovog gatewaya nije postavljena; server Novogenta pokreće gateway kad mu zatreba",
    stopping: "Zaustavljanje Hermesovog gatewaya za Botove Novogenta",
    stopped: "Hermesov gateway je zaustavljen",
    notStopped: "Hermesov gateway nije zaustavljen; njegovi Botovi rade dok se ne ugasi",
    checking: "Provjera veze između Novogenta i Hermesa",
    reachable: "Novogent je povezan s Hermesom",
    unreachable: "Hermes nije dostupan Novogentu",
    reasonTitle: "Šta Hermes kaže",
    repairLater:
      "Botovi ne mogu odgovarati dok se Novogent ne poveže s Hermesom. Kad otklonite gore navedeni uzrok, vezu provjerite i popravite komandom novogent repair.",
    repairLater_app:
      "Botovi ne mogu odgovarati dok se Novogent ne poveže s Hermesom. Kad otklonite gore navedeni uzrok, vezu provjerite i popravite iz menija: Novogent na ovom računaru > Popravi vezu s Hermesom.",
  },
  service: {
    installing: "Postavljanje pozadinske usluge",
    installed: "Usluga je spremna ({{manager}})",
    starting: "Pokretanje Novogenta",
    started: "Novogent je pokrenut",
    unavailable: "Ovaj računar nema upravitelja pozadinskih usluga; sami pokrenite Novogent.",
    linger:
      "Usluge računa {{user}} prestaju raditi nakon odjave. Da Novogent nastavi raditi, jednom pokrenite: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent radi i nakon što se odjavite",
    runYourself: "Novogent pokrećete komandom",
  },
  health: {
    waiting: "Čeka se odgovor servera",
    up: "Server odgovara (v{{version}})",
    timeout: "Server nije odgovorio ni nakon 90 sekundi",
    failed: "Novogent se nije pokrenuo.",
    logsTitle: "Uzrok provjerite komandom",
  },
  done: {
    title: "Novogent je spreman",
    open: "Otvorite {{url}}",
    addresses: "Odgovara i na ovim adresama:",
    ownerLink:
      "Na ovom linku napravite račun vlasnika radnog prostora; kod za postavljanje je već u njemu:",
    ownerCode: "Kod za postavljanje, ako sami upisujete adresu: {{code}}",
    model: "Zatim aplikacija traži račun za model, a prvi Bot vas čeka u svom razgovoru.",
    connectLater: "Za pristup s telefona ili s drugog mjesta: novogent connect",
    outro: "Gotovo.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} je već instaliran u {{home}}. Podaci radnog prostora ostaju, a mijenja se samo ono što odaberete.",
    applying: "Instaliranje",
    stopped: "Instalacija je zaustavljena.",
  },
  doctor: {
    title: "Provjera Novogenta",
    noInstall: "Novogent još nije instaliran u {{home}} (novogent onboard).",
    noInstall_app: "Novogent još nije instaliran u {{home}}.",
    done: "Provjera je završena; ništa nije promijenjeno.",
  },
  status: {
    title: "Instalacija",
    version: "Verzija {{version}} ({{root}})",
    address: "Adresa: {{url}}",
    access: "Način pristupa: {{kind}}",
    workspace: "Radni folder: {{path}}",
    hermes: "Hermes: {{bin}}, folder {{home}}",
    server: "Usluga servera: {{state}}",
    tunnel: "Usluga tunela: {{state}}",
    noService: "Nema pozadinske usluge; pokreće se ručno",
    up: "Odgovara (v{{version}})",
    down: "Ne odgovara",
    ownerLink: "Račun vlasnika (dok ne postoji prvi račun): {{link}}",
    memory: "Memorija (Honcho): {{url}}, {{state}}",
    memoryUp: "radi",
    memoryDown: "zaustavljena",
    memoryUnknown: "Docker ne odgovara",
    kinds: {
      local: "samo ovaj računar",
      lan: "lokalna mreža",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel s tokenom",
      tailscale: "Tailscale",
      proxy: "vlastita domena i reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent nije instaliran u {{home}} (novogent onboard).",
    notInstalled_app: "Novogent nije instaliran u {{home}}.",
    noService: "Ova instalacija nema pozadinsku uslugu; pokrenite je komandom novogent serve.",
    noService_app:
      "Ova instalacija radi bez pozadinske usluge, pa je aplikacija ne može pokrenuti ni zaustaviti.",
    started: "Pokrenuto",
    stopped: "Zaustavljeno",
    restarted: "Ponovo pokrenuto",
    restartYourself: "Da koristite novu verziju, ponovo pokrenite novogent serve.",
    restartYourself_app: "Da koristite novu verziju, ponovo pokrenite Novogent tamo gdje radi.",
  },
  memory: {
    ask: "Postaviti memoriju na ovom računaru? Novogent sada u Docker preuzima Honcho, uslugu za memoriju, a pokreće ga kad u aplikaciji odaberete modele za memoriju.",
    preparing: "Preuzimanje Honcha za memoriju (prvi put traje nekoliko minuta)",
    prepared: "Honcho za memoriju je preuzet",
    turnOn:
      "Da uključite memoriju, u aplikaciji otvorite Postavke > Memorija, odaberite modele za memoriju pa „Postavi memoriju”.",
    elsewhere:
      "Memorija radi na Honchu. Novogent ga sam postavlja na Linuxu i macOS-u. Ovdje u aplikaciji, pod Postavke > Memorija, povežite Honcho koji sami pokrećete.",
    docker: {
      missing:
        "Memorija radi na Honchu u Dockeru, a ovaj računar ga nema. Instalirajte Docker s Composeom pa postavite memoriju u aplikaciji, pod Postavke > Memorija.",
      stopped:
        "Memorija radi na Honchu u Dockeru, a Docker nije pokrenut. Pokrenite ga pa postavite memoriju u aplikaciji, pod Postavke > Memorija.",
      denied:
        "Memorija radi na Honchu u Dockeru, a Docker odbija ovaj korisnički račun. Dodajte ga u grupu docker pa postavite memoriju u aplikaciji, pod Postavke > Memorija.",
    },
    problems: {
      unsupported: "Novogent sam postavlja Honcho za memoriju samo na Linuxu i macOS-u.",
      noDocker: "Nedostaje Docker s Composeom.",
      dockerStopped: "Docker nije pokrenut.",
      dockerDenied: "Docker odbija ovaj korisnički račun.",
      portsBusy: "Portove koji trebaju Honchu za memoriju zauzeo je drugi program.",
      download:
        "Honcho za memoriju nije preuzet. Pokušajte ponovo u aplikaciji, pod Postavke > Memorija.",
      start: "Honcho za memoriju se nije pokrenuo.",
      timeout: "Honcho za memoriju nije odgovorio na vrijeme.",
      database: "Čitanje baze memorije ili pisanje u nju nije uspjelo.",
    },
    failed:
      "Honcho za memoriju nije pripremljen. Pokušajte ponovo u aplikaciji, pod Postavke > Memorija.",
    updating: "Ažuriranje Honcha za memoriju",
    updated: "Honcho za memoriju je ažuriran",
    updateFailed: "Honcho za memoriju nije ažuriran",
    updateFailedNote:
      "Honcho za memoriju i dalje radi na ranijoj verziji. Provjerite radi li Docker pa ponovo ažurirajte.",
  },
  update: {
    title: "Ažuriranje Novogenta",
    done: "Ažurirano.",
    same: "Ova verzija je već instalirana: Novogent {{version}}.",
    older:
      "U ovom paketu je verzija {{version}}, starija od instalirane {{installed}}. Na raniju verziju se vraćate komandom novogent rollback.",
    older_app:
      "U ovoj aplikaciji je verzija {{version}}, starija od instalirane {{installed}}. Da se vratite na raniju, otvorite u meniju: Novogent na ovom računaru > Vrati prethodnu verziju.",
    busy: "Sigurnosna kopija se upravo pravi ili vraća. Ažurirajte kad to završi.",
    checkTitle: "Provjera ažuriranja na Novogent {{version}}",
    checkInstalled: "Instaliranje paketa nove verzije",
    checkBefore: "Prije ažuriranja",
    checkOneWay:
      "Ovo ažuriranje daje Botovima nove identitete i kad uspije, novogent rollback ga ne može opozvati. Prvo napravite kopiju diska ovog računara.",
    checkHermes: "Ažuriranje podiže i Hermes na najnoviju verziju, a to se ne može opozvati.",
    checkUntried:
      "Provjera ne može isprobati pokretanje nove verzije. Ako se ona ne pokrene, ažuriranje vraća ovu verziju.",
    checkDone:
      "Ažuriranje je uspjelo na kopiji vaših podataka. Ništa nije promijenjeno, a Novogent {{version}} je radio cijelo vrijeme. Da instalirate ažuriranje, pokrenite novogent update.",
    checkFailed:
      "Ažuriranje bi ovdje stalo. Ništa nije promijenjeno, a Novogent {{version}} je radio cijelo vrijeme.",
    diskFilled:
      "Disk se napunio dok se čuvala baza memorije. Oslobodite prostor pa ponovo ažurirajte.",
    noRoom: "Ažuriranju na ovom disku treba {{needed}} slobodnog prostora, a ima {{free}}.",
    hermesNeeded:
      "Ovoj verziji treba Hermes {{min}} ili noviji, a instaliran je {{version}}. Hermes se ažurira nakon što se nova verzija isproba na kopiji vaših podataka.",
    hermesOld:
      "Hermes je i dalje na verziji {{version}}, a ovoj verziji Novogenta treba {{min}} ili novija. Novogent nije promijenjen. Ažurirajte Hermes pa ponovo ažurirajte Novogent.",
    hermesUntested:
      "Ova verzija Novogenta još nije isprobana s Hermesom {{version}}; najnovija isprobana je {{tested}}. Pod Postavke > Server piše utiče li to na neki dio Novogenta.",
    stopping: "Zaustavljanje servera",
    stopped: "Server je zaustavljen",
    saving: "Čuvanje baze u sadašnjem stanju",
    saved: "Baza je sačuvana u {{file}}",
    savingMemory: "Čuvanje baze memorije",
    memorySaved: "Baza memorije je sačuvana u {{file}}",
    memoryNotSaved:
      "Baza memorije nije sačuvana, pa memorija ovaj put ostaje na sadašnjoj verziji.",
    memoryKept: "Memorija ostaje na sadašnjoj verziji jer njena baza prije toga nije sačuvana.",
    trying: "Isprobavanje promjena baze iz nove verzije na kopiji",
    tried_one: "{{count}} promjena baze prolazi bez greške",
    tried_few: "{{count}} promjene baze prolaze bez greške",
    tried_other: "{{count}} promjena baze prolazi bez greške",
    noChanges: "Ova verzija ne mijenja ništa u bazi",
    transferring: "Provjera identiteta Botova i zapisa radnog prostora",
    transferred: "Zapisi radnog prostora i veze s Botovima su provjereni",
    incompatible:
      "Ova verzija ne može otvoriti sve radne prostore. Odaberite verziju koja ih podržava.",
    protected:
      "U ovoj instalaciji ima još radnih prostora. Uklonite Novogent bez brisanja njihovih podataka.",
    savedTransfer:
      "Prethodna baza za ovu verziju već postoji. Fajlovi za njen oporavak su zadržani.",
    uncertain:
      "Neki zapisi nisu potvrđeni. Koristite izvornu instalaciju Hermesa, historiju Botova i radni folder.",
    unverified: {
      home: "{{subject}} nije ono s čim je ova instalacija postavljena. Vratite izvorni Hermesov folder, vezu dodatka i radni folder pa ponovo ažurirajte.",
      renamed:
        "Bot {{subject}} je ranije imao drugo ime, pa se njegovi stariji zapisi ne mogu razlikovati od zapisa nekog drugog Bota.",
      older:
        "Starije od Bota s tim imenom: {{subject}}. Možda pripada nekom ranijem Botu. Hermesov folder koji je kopiran ili vraćen također izgleda noviji od svojih zapisa.",
      history:
        "Radnje zapisane za Bota {{subject}} nalaze se u historiji drugog Bota, pa možda pripadaju njemu.",
      folder: "{{subject}} je samo veza do foldera. Stavite tamo sam folder pa ponovo ažurirajte.",
      database: "Ovu bazu nije zapisala nijedna objavljena verzija ({{subject}}).",
      record: "Ovaj zapis nije pročitan: {{subject}}.",
      changed: "Tokom ažuriranja se promijenilo: {{subject}}. Ponovo ažurirajte.",
    },
    deletedBots:
      "Zapisi i fajlovi izbrisanih Botova zadržani su pod njihovim identitetom: {{names}}.",
    severalPeople:
      "Svaka osoba sada ima svoje razgovore. Dosadašnji razgovori ostaju prvom vlasniku, a svi ostali računi mogu razgovarati sa svakim Botom i davati mu zadatke. To možete promijeniti pod Postavke > Ljudi.",
    unclaimed_one:
      "Ne zna se ko je postavio {{count}} rutinu ili karticu, pa ona zasad samo čita podatke. Otvorite je i sačuvajte da bi radila u vaše ime.",
    unclaimed_few:
      "Ne zna se ko je postavio {{count}} rutine ili kartice, pa one zasad samo čitaju podatke. Otvorite svaku i sačuvajte je da bi radila u vaše ime.",
    unclaimed_other:
      "Ne zna se ko je postavio {{count}} rutina ili kartica, pa one zasad samo čitaju podatke. Otvorite svaku i sačuvajte je da bi radila u vaše ime.",
    trialFailed: "Promjene baze iz nove verzije nisu uspjele na kopiji",
    stoppedBy: "Šta je zaustavilo ažuriranje",
    unchanged: "Ništa nije promijenjeno: Novogent {{version}} ponovo radi, s istim podacima.",
    stillDown:
      "Ništa nije promijenjeno, ali Novogent {{version}} nije odgovorio nakon ponovnog pokretanja. Uzrok provjerite komandom novogent logs.",
    stillDown_app:
      "Ništa nije promijenjeno, ali Novogent {{version}} nije odgovorio nakon ponovnog pokretanja. Uzrok potražite u meniju: Novogent na ovom računaru > Ispis servera.",
    waiting: "Čeka se odgovor: Novogent {{version}}",
    noAnswer: "Novogent {{version}} nije odgovorio",
    didNotStart: "Novogent {{version}} se nije pokrenuo.",
    serverOutput: "Posljednji ispis servera:",
    reverting: "Vraćanje na verziju {{version}}, s bazom u stanju prije ažuriranja",
    reverted:
      "Novogent {{version}} ponovo radi, s podacima iz stanja prije ažuriranja. Ažuriranje nije primijenjeno.",
    revertFailed:
      "Ni Novogent {{version}} se nije pokrenuo. Baza u stanju prije ažuriranja sačuvana je u {{file}}. Uzrok provjerite komandom novogent logs.",
    revertFailed_app:
      "Ni Novogent {{version}} se nije pokrenuo. Baza u stanju prije ažuriranja sačuvana je u {{file}}. Uzrok potražite u meniju: Novogent na ovom računaru > Ispis servera.",
    cannotRevert:
      "Nema ranije verzije na koju se možete vratiti. Uzrok provjerite komandom novogent logs.",
    cannotRevert_app:
      "Nema ranije verzije na koju se možete vratiti. Uzrok potražite u meniju: Novogent na ovom računaru > Ispis servera.",
  },
  connect: {
    title: "Kako ljudi pristupaju Novogentu",
    address: "Nova adresa",
    done: "Novogent je dostupan na {{url}}.",
  },
  quick: {
    starting: "Otvaranje privremene adrese",
    ready: "Privremena adresa (dok ne pritisnete Ctrl+C)",
    temporary:
      "Ko god ima ovu adresu, može otvoriti stranicu za prijavu. Mijenja se pri svakom pokretanju; za stalnu adresu koristite novogent connect.",
    closed: "Privremena adresa je zatvorena.",
  },
  backup: {
    title: "Pravljenje sigurnosne kopije Novogenta",
    off: "Sigurnosne kopije još nemaju ključ za oporavak. Uključite ih u aplikaciji, pod Postavke > Sigurnosne kopije; ključ se prikazuje samo jednom.",
    steps: {
      hermes:
        "Kopiranje Hermesa: svi Botovi, njihovi razgovori, memorija, vještine, rutine i prijave",
      database: "Kopiranje baze i tajnih ključeva Novogenta",
      memory: "Kopiranje baze memorije",
      archive: "Šifriranje sigurnosne kopije ključem za oporavak, zajedno s radnim folderom",
      folder: "Kopiranje u folder za sigurnosne kopije",
      s3: "Otpremanje u pohranu",
    },
    problems: {
      off: "Sigurnosne kopije još nemaju ključ za oporavak.",
      notInstalled: "Novogent ovdje nije instaliran.",
      busy: "Druga sigurnosna kopija se upravo pravi ili vraća.",
      hermes: "Hermes nije uspio napraviti svoju sigurnosnu kopiju.",
      database: "Baza Novogenta nije pročitana.",
      archive: "Fajl sigurnosne kopije nije zapisan. Provjerite slobodan prostor na disku.",
    },
    done: "Sigurnosna kopija je napravljena: {{file}} ({{size}})",
    missingMachines:
      "U ovoj sigurnosnoj kopiji nedostaju podaci barem jedne instalacije Hermesa. Provjerite veze instalacija pod Postavke > Server pa napravite novu kopiju.",
    missingMemory: "Baza memorije nije u ovoj sigurnosnoj kopiji jer njen Honcho nije radio.",
    missingHermesFiles:
      "Hermes je iz svog dijela izostavio neke fajlove; sve ostalo je u sigurnosnoj kopiji.",
    folderFailed: "Kopiranje u folder za sigurnosne kopije nije uspjelo.",
    s3Failed: "Otpremanje u pohranu nije uspjelo.",
  },
  restore: {
    title: "Vraćanje sigurnosne kopije",
    noFile: "Nema fajla na putanji {{file}}.",
    askKey: "Ključ za oporavak ove sigurnosne kopije",
    notAKey: "Ključ za oporavak počinje sa AGE-SECRET-KEY-PQ-1.",
    fetching: "Preuzimanje sigurnosne kopije iz pohrane",
    opening: "Otvaranje sigurnosne kopije",
    opened: "Sigurnosna kopija je otvorena (napravljena: {{date}})",
    wrongKey: "Ovaj ključ za oporavak ne otvara sigurnosnu kopiju.",
    notABackup: "Ovaj fajl nije sigurnosna kopija Novogenta ili je oštećen.",
    summaryTitle: "U sigurnosnoj kopiji",
    summary: "Napravljena: {{date}}. Novogent {{novogent}}, Hermes {{hermes}}.",
    summaryMemory: "Baza memorije je u njoj.",
    summaryNoMemory: "Baza memorije nije u njoj.",
    undoPoint: "Prvo se pravi sigurnosna kopija ove instalacije, da se vraćanje može opozvati",
    undoPointMade: "Sigurnosna kopija ove instalacije je u {{file}}",
    stopping: "Zaustavljanje Novogenta i njegovih Botova",
    steps: {
      hermes: "Vraćanje Hermesa: svi Botovi, njihovi razgovori, memorija i prijave",
      database: "Vraćanje baze i tajnog ključa Novogenta",
      workspace: "Vraćanje radnog foldera",
      memory: "Vraćanje baze memorije i pokretanje njenog Honcha",
    },
    hermesNote: "Hermes je izostavio neke fajlove:",
    hermesRefused:
      "Hermes je odbio sigurnosnu kopiju i ništa nije vratio. Ova instalacija nije promijenjena.",
    unchanged: "Novogent ponovo radi kao i prije.",
    startYourself: "Ponovo pokrenite Novogent: ova instalacija nema uslugu koja ga pokreće.",
    workspaceAside: "Radni folder koji je bio ovdje sada je {{folder}}.",
    memoryFailed:
      "Honcho za memoriju nije vraćen: {{problem}} Memorija nije dostupna Botovima dok Honcho ponovo ne proradi.",
    done: "Vraćeno. Da to opozovete, vratite {{file}} istim ključem za oporavak.",
    failed: "Vraćanje je stalo prije kraja.",
    undo: "Vraćen je samo dio sigurnosne kopije. Za povratak na staro stanje vratite {{file}} istim ključem za oporavak.",
  },
  rollback: {
    incompatible:
      "Ova verzija ne može čitati ID-ove Botova iz radnog prostora. Vratite raniju verziju zajedno s njenom bazom i radnim folderima.",
    none: "Nema ranije verzije na koju se možete vratiti.",
    done: "Vraćena je verzija {{folder}}.",
  },
  repair: {
    title: "Popravljanje veze između Novogenta i Hermesa",
    noVersion:
      "U ovoj instalaciji nema verzije koja bi se popravila; pokrenite novogent onboard da je ponovo instalirate.",
    noVersion_app:
      "U ovoj instalaciji nema verzije koja bi se popravila. Instalirajte je ponovo iz menija: Novogent na ovom računaru > Ponovi instalaciju.",
    moved: "Novogent sada pokreće Hermes s putanje {{to}} (ranije {{from}})",
    gateway: "Ažuriranje usluge Hermesovog gatewaya",
    gatewayStarted: "Usluga Hermesovog gatewaya je ažurirana i radi",
    gatewayFailed: "Usluga Hermesovog gatewaya se nije pokrenula",
    noGatewayService:
      "U ovom Hermesovom folderu nema usluge za gateway; pokreće ga server Novogenta",
    done: "Popravljeno: Novogent je povezan s Hermesom.",
    notDone: "Hermes i dalje nije dostupan Novogentu; uzrok je naveden gore, u poruci Hermesa.",
    stopped: "Popravka je zaustavljena.",
  },
  uninstall: {
    purgeQuestion:
      "Izbrisati {{home}} zajedno s bazom radnog prostora, njenim tajnim ključem i Hermesovim folderom Novogenta? To se ne može opozvati.",
    keptData:
      "Uklonjeno. Podaci radnog prostora ostaju u {{home}}; novogent onboard ih ponovo pronalazi.",
    keptData_app:
      "Uklonjeno. Podaci radnog prostora ostaju u {{home}}; Novogent će ih naći kad ga ponovo instalirate na ovaj računar.",
    purged: "Uklonjeno, zajedno sa svim podacima.",
  },
};
