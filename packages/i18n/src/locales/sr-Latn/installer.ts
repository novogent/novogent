import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "da",
    no: "ne",
    cancelled:
      "Zaustavljeno. Već završeni koraci ostaju kakvi jesu. Za nastavak ponovo pokrenite komandu.",
    needsAnswer:
      "Nema odgovora na „{{question}}“. Pokrenite komandu u terminalu ili navedite odgovor kao opciju (novogent help).",
  },
  companion: {
    title: "Poveži Hermes sa postojećim radnim prostorom",
    origin:
      "Unesite HTTPS adresu radnog prostora. Na samom serveru možete da koristite http://127.0.0.1 sa portom servera.",
    name: "Unesite naziv za Hermes na ovom računaru. Pod istim nazivom kasnije možete ponovo da ga povežete.",
    invalidName:
      "Koristite od 1 do 32 mala slova od a do z, cifre ili crtice. Prvi znak mora da bude slovo ili cifra.",
    invalidOrigin: "Unesite samo adresu radnog prostora. Za daljinsku vezu je potreban HTTPS.",
    secret: "Unesite jednokratni kôd za uparivanje iz svog radnog prostora: Podešavanja > Server.",
    code: "Unesite ceo kôd za uparivanje.",
    restore:
      "Vratiti izgubljenu instalaciju Hermesa na ovaj računar iz rezervne kopije radnog prostora?",
    renewCode:
      "U radnom prostoru otvorite Podešavanja > Server, obnovite kôd za izgubljenu instalaciju i unesite ga ovde. Po kodu se prepoznaje radni prostor.",
    backupFile: "Unesite punu putanju do vlasnikove .age rezervne kopije na ovom računaru.",
    invalidFile: "Unesite punu putanju do postojećeg .age fajla.",
    installation: "Kopirajte ID izgubljene instalacije iz Podešavanja > Server i unesite ga ovde.",
    invalidInstallation: "Unesite ceo ID instalacije, zajedno sa crticama.",
    restoring: "Vraća se izabrana instalacija Hermesa",
    restoreFailed:
      "Instalacija nije vraćena. Proverite rezervnu kopiju, radni prostor i ID instalacije. Ako vraćate neku drugu instalaciju, unesite novi naziv.",
    incomplete:
      "U ovom folderu već ima podataka. Da biste vratili rezervnu kopiju, počnite ponovo sa nazivom koji nije zauzet.",
    retry:
      "Ova instalacija čeka uparivanje. Otvorite instalacioni program, unesite isti naziv i adresu radnog prostora i obnovite kôd za ovu instalaciju u Podešavanja > Server.",
    foreign: "Ovaj naziv pripada drugom radnom prostoru. Izaberite novi.",
    busy: "Uparivanje ili održavanje ove instalacije Hermesa je već u toku. Sačekajte da se završi.",
    protected:
      "U ovom folderu su zasebne instalacije Hermesa. Uklonite Novogent bez brisanja podataka.",
    options:
      "Za održavanje ove veze ne treba ni ažurirati Hermes ni brisati njegove podatke. Izostavite --hermes i --purge.",
    missing: "Nema uparene instalacije pod tim nazivom. Proverite naziv ili ponovo uparite Hermes.",
    incompatible:
      "Za ovu instalaciju je potreban Hermes {{min}} ili noviji, sa svojim klijentom za gateway. Proverite koja je verzija instalirana na ovom računaru.",
    working:
      "Nije potvrđeno da Botovi miruju. Proverite Hermes i sačekajte da se završi posao koji je u toku.",
    older:
      "Ovaj paket je stariji od instalirane verzije. Koristite rollback sa istim nazivom instalacije.",
    affected: "Ova promena utiče na Botove instalacije {{name}}: {{bots}}.",
    maintained: "{{name}} je ponovo na vezi sa radnim prostorom, verzija Novogenta je {{version}}.",
    removed:
      "Usluga za povezivanje i instalirane verzije su uklonjene. Hermesov folder, uparivanje i radni prostor su ostali netaknuti.",
    maintenanceFailed:
      "Održavanje nije uspelo. Pre novog pokušaja proverite fajlove ove instalacije i njenu vezu sa radnim prostorom.",
    recovered:
      "Vraćena je prethodna verzija. Da biste ponovo pokušali sa promenom, još jednom pokrenite komandu.",
    recoveryFailed:
      "Oporavak nije završen. Proverite Hermes i vezu sa radnim prostorom, pa pokrenite repair sa istim nazivom.",
    unavailable: "Na ovom računaru ne može da radi pozadinska usluga.",
    pairing: "Proveravaju se radni prostor i instalacija Hermesa",
    failed:
      "Veza nije potvrđena. Proverite adresu i zatražite novi kôd od vlasnika radnog prostora.",
    done: "Hermes je uparen. Rezultate provera pristupa možete da vidite u Podešavanja > Server.",
  },
  help: {
    companion: "Povezuje zasebnu instalaciju Hermesa sa postojećim radnim prostorom",
    usage: "Upotreba: novogent <command> [opcije]",
    onboard: "Instalira Novogent na ovaj računar ili ponovo pokreće instalaciju",
    doctor: "Proverava ovaj računar, njegov Hermes i instalaciju, a da pritom ništa ne menja",
    repair: "Ponovo pronalazi Hermes i otklanja ono što sprečava Novogent da mu pristupi",
    status: "Prikazuje podatke o instalaciji i da li server odgovara",
    control: "Pokreće, zaustavlja ili restartuje server (i njegov tunel)",
    logs: "Prikazuje evidenciju servera; -f je prati uživo, a --tunnel prikazuje evidenciju tunela",
    update:
      "Instalira ovu verziju i restartuje server; pre toga ažurira Hermes ako je ovoj verziji potrebno ili ako navedete --hermes",
    updateCheck:
      "Isprobava ažuriranje na kopiji podataka i javlja šta bi se promenilo; verzija koja radi ostaje kakva jeste",
    rollback: "Vraća verziju koja je bila instalirana pre ove",
    connect: "Menja način na koji ljudi pristupaju Novogentu",
    quick: "Otvara privremenu javnu adresu bez Cloudflare naloga, sve do Ctrl+C",
    serve: "Pokreće server u ovom terminalu (ovu komandu koristi pozadinska usluga)",
    uninstall: "Uklanja usluge i instalirane verzije; --purge briše i podatke",
    backup: "Odmah pravi rezervnu kopiju cele instalacije, istu kao po rasporedu",
    restore: "Zamenjuje podatke ove instalacije rezervnom kopijom; traži njen ključ za oporavak",
    options: "Opcije:",
    home: "Folder instalacije (podrazumevano ~/.novogent)",
    lang: "Jezik ovih poruka",
    yes: "Ništa ne pita, za svako pitanje uzima podrazumevani odgovor",
    access: "Kako ljudi pristupaju Novogentu, bez pitanja",
    memory: "Da li da se u Docker-u pripremi server Honcho za memoriju, bez pitanja",
  },
  system: {
    title: "Ovaj računar",
    checking: "Proverava se ovaj računar",
    checked: "Računar je proveren",
    lowMemory:
      "Ovaj računar ima manje od 2 GB radne memorije. Botovi će možda raditi sporo ili stati.",
    lowDisk: "Na disku ima manje od 5 GB slobodnog prostora.",
    inContainer:
      "Ovo izgleda kao kontejner. U kontejneru je jednostavnije koristiti Docker sliku Novogenta (deploy/docker).",
  },
  node: {
    looking: "Traži se Node koji će pokretati Novogent server",
    hermes: "Node {{version}} iz Hermesa",
    system: "Node {{version}} na ovom računaru ({{path}})",
    installing: "Hermes instalira svoj Node",
    installFailed: "Hermes nije uspeo da instalira svoj Node (izlazni kôd {{code}}).",
    missing:
      "Ni Hermes ni ovaj računar nemaju Node {{min}} ili noviji, a Hermes nije uspeo da ga instalira.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Radna memorija: slobodno {{free}} GB od {{total}} GB",
    disk: "Disk: slobodno {{free}} GB",
    service: "Pozadinske usluge: {{manager}}",
    serviceNone:
      "Nema upravljača pozadinskim uslugama; Novogent radi samo dok je otvoren u terminalu",
    linger:
      "Usluge naloga {{user}} staju posle odjave. Da bi Novogent nastavio da radi, jednom pokrenite: sudo loginctl enable-linger {{user}}",
    container: "Radi u kontejneru",
    root: "Pokrenuto kao root. Običan korisnički nalog je bezbedniji za Botove.",
    tools: "Pronađeno: {{tools}}",
    hermesNone: "Na ovom računaru nema Hermesa",
    hermesBroken: "ne radi: {{error}}",
    hermesMethod: "instaliran u {{dir}}, način: {{method}}",
    hermesOld: "stariji od verzije {{min}}, najstarije sa kojom Novogent radi",
    hermesNoClient: "ovaj Hermes nema klijent za gateway za Node; ažurirajte ga",
    hermesDesktop: "Instalirana je Hermesova aplikacija za računar: {{path}}",
    hermesContainer: "Radi kontejner sa Hermesom: {{name}}",
    homeMissing: "{{path}} još ne postoji",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_few: "{{count}} agenta: {{names}}",
    homeProfiles_other: "{{count}} agenata: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Model još nije izabran",
    homeGatewayUp: "Gateway radi (v{{version}})",
    homeGatewayDown: "Gateway ne radi",
    homePluginOn: "Novogentov dodatak je uključen ({{target}})",
    homePluginOff: "Novogentov dodatak je povezan, ali isključen ({{target}})",
    homeBotMode: "Već sadrži Botove iz Novogenta",
  },
  hermes: {
    title: "Hermes",
    looking: "Traži se Hermes",
    shared:
      "Zaustavljeno, jer bi promena Hermesa mogla da prekine posao na drugim instalacijama: {{names}}. Pre ažuriranja ili popravke proverite koje instalacije koriste isti Hermes.",
    unknown: "neprepoznata lokalna instalacija",
    found_one: "Pronađena je {{count}} instalacija Hermesa",
    found_few: "Pronađene su {{count}} instalacije Hermesa",
    found_other: "Pronađeno je {{count}} instalacija Hermesa",
    oldQuestion: "Hermes {{version}} je stariji od verzije {{min}}. Šta želite da uradite?",
    update: "Ažuriraj ovaj Hermes",
    install: "Instaliraj novi Hermes zvaničnim instalacionim programom",
    stop: "Zaustavi se ovde",
    stopHint: "Sami instalirajte Hermes i pokrenite ovo ponovo",
    missingQuestion:
      "Na ovom računaru nema Hermesa koji Novogent može da koristi. Instalirati ga sada?",
    namedBroken:
      "Hermes izabran za Novogent ne radi ({{bin}}: {{problem}}). Ništa nije promenjeno. Popravite taj Hermes ili izaberite drugi i pokrenite ovo ponovo.",
    namedNoClient:
      "Hermes izabran za Novogent ({{bin}}) nema klijent za gateway koji je Novogentu potreban. Ništa nije promenjeno. Ažurirajte taj Hermes ili izaberite drugi i pokrenite ovo ponovo.",
    stopped: "Zaustavljeno. Instalirajte Hermes ({{url}}) i ponovo pokrenite novogent onboard.",
    stopped_app:
      "Zaustavljeno. Instalirajte Hermes ({{url}}), pa ponovo instalirajte Novogent na ovaj računar.",
    updating: "Hermes se ažurira sopstvenim programom za ažuriranje",
    updateFailed: "Ažuriranje Hermesa se završilo sa kodom {{code}}.",
    installing: "Radi Hermesov instalacioni program ({{url}})",
    installFailed: "Hermesov instalacioni program se završio sa kodom {{code}}.",
    installed: "Hermes je instaliran",
    notSettled:
      "Ni posle instalacije i ažuriranja nema Hermesa koji Novogent može da koristi. Pokrenite novogent doctor.",
    notSettled_app:
      "Ni posle instalacije i ažuriranja nema Hermesa koji Novogent može da koristi. U meniju izaberite Novogent na ovom računaru > Proveri ovaj računar.",
    preparing: "Priprema se Hermes za radni prostor",
    prepared: "Hermes je spreman",
  },
  home: {
    title: "Hermesovi folderi",
    question: "Gde će živeti Botovi iz radnog prostora?",
    separate: "U zasebnom Hermesovom folderu (preporučeno)",
    separateHint: "{{path}}; vaš Hermes ostaje kakav jeste",
    existing: "U vašem Hermesu",
    existingHint_one: "{{path}}; {{count}} agent iz njega postaje Bot",
    existingHint_few: "{{path}}; {{count}} agenta iz njega postaju Botovi",
    existingHint_other: "{{path}}; {{count}} agenata iz njega postaju Botovi",
    existingNew: "{{path}}, pravi se sada",
    sharedGateway: "Gateway vašeg Hermesa već radi; koristiće ga i Novogent.",
  },
  workspace: {
    question: "Folder za fajlove i projekte Botova",
    absolute: "Unesite punu putanju: počinje znakom /, a na Windows-u slovom diska.",
    inRepository:
      "{{repository}} je git repozitorijum. Botovi koji rade u njemu smatrali bi ga svojim projektom.",
  },
  port: {
    invalid: "{{port}} nije broj porta (od 1 do 65535).",
    moved: "Port {{from}} je zauzet; Novogent koristi {{to}}.",
    busy: "Port {{port}} koristi neki drugi program.",
  },
  access: {
    question: "Kako će ljudi pristupati Novogentu?",
    addressUsed: "Ovu adresu koristi drugi radni prostor. Izaberite drugu.",
    invalidHostname: "Unesite ime hosta, npr. novogent.example.com, bez https://.",
    local: {
      label: "Samo sa ovog računara",
      hint: "http://localhost; pristup sa drugih mesta možete da dodate kad god želite u Podešavanja > Daljinski pristup ili komandom novogent connect",
      hint_app:
        "http://localhost; pristup sa drugih mesta možete da dodate kad god želite, u meniju Novogent na ovom računaru",
    },
    lan: {
      label: "Lokalna mreža",
      hint: "Telefoni na istoj mreži otvaraju {{address}}",
      none: "Ovaj računar nema adresu na lokalnoj mreži.",
      passkeys:
        "Pregledači dozvoljavaju pristupne ključeve i obaveštenja samo preko HTTPS-a ili na adresi localhost. Na adresi lokalne mreže prijavite se lozinkom.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (preporučeno za pristup sa drugih mesta)",
      hint: "Stalna https adresa na vašem domenu, bez otvorenih portova; potreban je Cloudflare nalog na kom je taj domen",
      hostname: "Adresa na vašem domenu",
      downloading: "Preuzima se cloudflared",
      downloaded: "cloudflared je preuzet",
      needsLogin:
        "Za prijavu na Cloudflare potreban je pregledač. Pokrenite novogent connect u terminalu ili izaberite način sa tokenom (cloudflare-token).",
      loginNote:
        "U pregledaču se otvara Cloudflare stranica: prijavite se, izaberite domen i odobrite pristup. Ako se pregledač ne otvori, otvorite link koji ispiše cloudflared.",
      loginFailed: "Prijava na Cloudflare nije završena.",
      downloadFailed: "cloudflared nije preuzet.",
      creating: "Podešava se tunel",
      tunnelFailed: "Tunel nije podešen.",
      routing: "Adresa se usmerava na tunel",
      recordExists: "{{host}} već negde vodi. Usmeriti tu adresu na ovaj tunel?",
      routeFailed: "DNS zapis nije napravljen.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel sa tokenom",
      hint: "Napravite tunel na kontrolnoj tabli Cloudflare-a i nalepite njegov token; ovde nije potreban pregledač",
      steps:
        "1. Na kontrolnoj tabli Cloudflare-a: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Dodajte public hostname i kao service unesite {{service}}\n3. Kopirajte token iz komande za instalaciju koja se tamo prikaže (dugački tekst posle --token).",
      token: "Token tunela",
      invalid: "Ovo ne liči na token tunela.",
    },
    tailscale: {
      label: "Tailscale (privatna mreža)",
      ready: "Vaši uređaji na tailnet mreži otvaraju https://{{name}}",
      stopped: "Tailscale je instaliran, ali nije povezan. Prvo pokrenite tailscale up.",
      missing: "Tailscale nije instaliran (tailscale.com/download).",
      serving: "Uključuje se adresa na tailnet mreži",
      serveFailed:
        "Komanda tailscale serve nije uspela. Možda treba uključiti HTTPS za tailnet mrežu u Tailscale administraciji, a za rad bez sudo jednom pokrenite: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "IP adresa računara na kom radi proxy (Novogent samo od njega prihvata podatak o tome ko pristupa)",
      invalidAddress: "Unesite IP adresu, npr. 192.168.1.10.",
      label: "Sopstveni domen i reverse proxy",
      hint: "Caddy, nginx, Traefik ili drugi proxy ispred ovog računara",
      url: "Adresa koju ljudi otvaraju",
      invalid: "Unesite celu adresu, npr. https://novogent.example.com.",
      remote:
        "Da li proxy radi na drugom računaru? Tada Novogent prima veze sa mreže, a ne samo sa ovog računara.",
      snippet: "Podešavanja za proxy (sačuvana i u {{folder}})",
    },
  },
  app: {
    installing: "Instalira se Novogent",
    installed: "Novogent {{folder}} je instaliran",
  },
  plugin: {
    enabling: "Uključuje se Novogentov dodatak za Hermes",
    enabled: "Dodatak je uključen",
    keptFolder: "Folder dodatka je ostao kakav jeste",
    keptFolderNote:
      "Hermes već ima sopstveni folder plugins/novogent, pa nije menjan. Uklonite ga i pokrenite ovo ponovo da biste koristili dodatak iz ove verzije.",
    reloading: "Hermes učitava novi dodatak",
    reloaded_one: "Hermes koristi novi dodatak za {{count}} Bota",
    reloaded_few: "Hermes koristi novi dodatak za {{count}} Bota",
    reloaded_other: "Hermes koristi novi dodatak za {{count}} Botova",
    noGateway: "Hermesov gateway ne radi; učitaće novi dodatak kad se pokrene",
    notReloaded: "Hermes je zadržao prethodni dodatak",
    reloadFailed:
      "Hermes koristi prethodni dodatak dok se njegov gateway ne restartuje (hermes gateway restart). Botovi: {{bots}}.",
    reloadFailed_app:
      "Hermes koristi prethodni dodatak dok se njegov gateway ne restartuje, na primer kad restartujete ovaj računar. Botovi: {{bots}}.",
  },
  gateway: {
    installing: "Hermesov gateway se podešava kao usluga",
    installed: "Usluga za Hermesov gateway je spremna",
    failed:
      "Usluga za Hermesov gateway nije podešena; Novogent server će pokrenuti gateway kad mu zatreba",
    stopping: "Zaustavlja se Hermesov gateway za Botove iz Novogenta",
    stopped: "Hermesov gateway je zaustavljen",
    notStopped: "Hermesov gateway se nije zaustavio; njegovi Botovi rade dok se ne ugasi",
    checking: "Proverava se da li je Hermes dostupan Novogentu",
    reachable: "Novogent je povezan sa Hermesom",
    unreachable: "Novogent ne može da pristupi Hermesu",
    reasonTitle: "Šta kaže Hermes",
    repairLater:
      "Botovi ne mogu da odgovaraju dok Novogent ne uspostavi vezu sa Hermesom. Kad otklonite gore navedeni uzrok, novogent repair će proveriti i popraviti vezu.",
    repairLater_app:
      "Botovi ne mogu da odgovaraju dok Novogent ne uspostavi vezu sa Hermesom. Kad otklonite gore navedeni uzrok, u meniju izaberite Novogent na ovom računaru > Popravi vezu sa Hermesom.",
  },
  service: {
    installing: "Podešava se pozadinska usluga",
    installed: "Usluga je spremna ({{manager}})",
    starting: "Pokreće se Novogent",
    started: "Novogent je pokrenut",
    unavailable: "Ovaj računar nema upravljač pozadinskim uslugama; pokrenite Novogent sami.",
    linger:
      "Usluge naloga {{user}} staju posle odjave. Da bi Novogent nastavio da radi, jednom pokrenite: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent radi i kad se odjavite",
    runYourself: "Pokrenite Novogent komandom",
  },
  health: {
    waiting: "Čeka se odgovor servera",
    up: "Server odgovara (v{{version}})",
    timeout: "Server nije odgovorio za 90 sekundi",
    failed: "Novogent se nije pokrenuo.",
    logsTitle: "Uzrok ćete videti komandom",
  },
  done: {
    title: "Novogent je spreman",
    open: "Otvorite {{url}}",
    addresses: "Dostupan je i na adresama:",
    ownerLink:
      "Napravite nalog vlasnika radnog prostora na ovom linku; kôd za podešavanje je već u njemu:",
    ownerCode: "Kôd za podešavanje, ako sami kucate adresu: {{code}}",
    model: "Aplikacija zatim traži nalog za model, a prvi Bot vas čeka u ćaskanju.",
    connectLater: "Za pristup sa telefona ili sa drugih mesta: novogent connect",
    outro: "Gotovo.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} je već instaliran u {{home}}. Podaci radnog prostora ostaju, a menja se samo ono što izaberete.",
    applying: "Instalira se",
    stopped: "Instalacija je zaustavljena.",
  },
  doctor: {
    title: "Provera Novogenta",
    noInstall: "Novogent još nije instaliran u {{home}} (novogent onboard).",
    noInstall_app: "Novogent još nije instaliran u {{home}}.",
    done: "Provera je završena; ništa nije promenjeno.",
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
    ownerLink: "Nalog vlasnika (dok se ne napravi prvi nalog): {{link}}",
    memory: "Memorija (Honcho): {{url}}, {{state}}",
    memoryUp: "radi",
    memoryDown: "zaustavljena",
    memoryUnknown: "Docker ne odgovara",
    kinds: {
      local: "samo sa ovog računara",
      lan: "lokalna mreža",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel sa tokenom",
      tailscale: "Tailscale",
      proxy: "sopstveni domen i reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent nije instaliran u {{home}} (novogent onboard).",
    notInstalled_app: "Novogent nije instaliran u {{home}}.",
    noService: "Ova instalacija nema pozadinsku uslugu; pokrenite je komandom novogent serve.",
    noService_app:
      "Ova instalacija radi bez pozadinske usluge, pa aplikacija ne može da je pokrene ni da je zaustavi.",
    started: "Pokrenuto",
    stopped: "Zaustavljeno",
    restarted: "Restartovano",
    restartYourself:
      "Da biste koristili novu verziju, restartujte novogent serve koji je pokrenut.",
    restartYourself_app: "Da biste koristili novu verziju, restartujte Novogent tamo gde radi.",
  },
  memory: {
    ask: "Podesiti memoriju na ovom računaru? Novogent odmah preuzima Honcho, uslugu za memoriju, u Docker, a pokreće ga kad u aplikaciji izaberete modele za memoriju.",
    preparing: "Preuzima se server Honcho za memoriju (prvi put traje nekoliko minuta)",
    prepared: "Server Honcho za memoriju je preuzet",
    turnOn:
      "Da biste uključili memoriju, u aplikaciji otvorite Podešavanja > Memorija, izaberite modele za memoriju, a zatim „Podesi memoriju“.",
    elsewhere:
      "Memorija radi na serveru Honcho. Na Linux-u i macOS-u ga Novogent podešava sam, a na ovom računaru povežite Honcho koji ste sami pokrenuli, u aplikaciji: Podešavanja > Memorija.",
    docker: {
      missing:
        "Memorija radi na serveru Honcho u Docker-u, a na ovom računaru nema Docker-a. Instalirajte Docker sa dodatkom Compose, pa podesite memoriju u aplikaciji: Podešavanja > Memorija.",
      stopped:
        "Memorija radi na serveru Honcho u Docker-u, a Docker nije pokrenut. Pokrenite ga, pa podesite memoriju u aplikaciji: Podešavanja > Memorija.",
      denied:
        "Memorija radi na serveru Honcho u Docker-u, a Docker odbija vaš korisnički nalog. Dodajte taj nalog u grupu docker, pa podesite memoriju u aplikaciji: Podešavanja > Memorija.",
    },
    problems: {
      unsupported: "Novogent sam podešava server Honcho za memoriju samo na Linux-u i macOS-u.",
      noDocker: "Nedostaje Docker sa dodatkom Compose.",
      dockerStopped: "Docker nije pokrenut.",
      dockerDenied: "Docker odbija vaš korisnički nalog.",
      portsBusy: "Portove koji su potrebni serveru Honcho za memoriju koristi drugi program.",
      download:
        "Server Honcho za memoriju nije preuzet; pokušajte ponovo u aplikaciji: Podešavanja > Memorija.",
      start: "Server Honcho za memoriju se nije pokrenuo.",
      timeout: "Server Honcho za memoriju nije odgovorio na vreme.",
      database: "Baza podataka memorije nije mogla da se pročita ili izmeni.",
    },
    failed:
      "Server Honcho za memoriju nije pripremljen; pokušajte ponovo u aplikaciji: Podešavanja > Memorija.",
    updating: "Ažurira se server Honcho za memoriju",
    updated: "Server Honcho za memoriju je ažuran",
    updateFailed: "Server Honcho za memoriju nije ažuriran",
    updateFailedNote:
      "Server Honcho za memoriju i dalje radi na ranijoj verziji. Proverite da li Docker radi i ponovo pokrenite ažuriranje.",
  },
  update: {
    title: "Ažurira se Novogent",
    done: "Ažurirano.",
    same: "Novogent {{version}} već radi na ovom izdanju.",
    older:
      "U ovom paketu je verzija {{version}}, starija od instalirane {{installed}}. Na raniju verziju se vraćate komandom novogent rollback.",
    older_app:
      "U ovoj aplikaciji je verzija {{version}}, starija od instalirane {{installed}}. Za povratak na raniju verziju u meniju izaberite Novogent na ovom računaru > Vrati prethodnu verziju.",
    busy: "U toku je pravljenje ili vraćanje rezervne kopije. Ažurirajte kad se završi.",
    checkTitle: "Proverava se ažuriranje na Novogent {{version}}",
    checkInstalled: "Paketi nove verzije mogu da se instaliraju",
    checkBefore: "Pre ažuriranja",
    checkOneWay:
      "Ovo ažuriranje daje Botovima nove identitete i kad jednom uspe, novogent rollback ne može da ga opozove. Prvo napravite kopiju diska ovog računara.",
    checkHermes: "Ažuriranje podiže i Hermes na najnoviju verziju, a to ne može da se opozove.",
    checkUntried:
      "Provera ne može da isproba pokretanje nove verzije. Ako se nova verzija ne pokrene, ažuriranje vraća ovu.",
    checkDone:
      "Ažuriranje prolazi na kopiji vaših podataka. Ništa nije promenjeno, Novogent {{version}} je sve vreme radio. Za instalaciju pokrenite novogent update.",
    checkFailed:
      "Ažuriranje bi se ovde zaustavilo. Ništa nije promenjeno, Novogent {{version}} je sve vreme radio.",
    diskFilled:
      "Disk se napunio dok se čuvala baza podataka memorije. Oslobodite prostor i ponovo pokrenite ažuriranje.",
    noRoom:
      "Za ažuriranje je na ovom disku potrebno {{needed}} slobodnog prostora, a ima {{free}}.",
    hermesNeeded:
      "Za ovu verziju je potreban Hermes {{min}} ili noviji, a instaliran je {{version}}. Hermes se ažurira kad se nova verzija isproba na kopiji vaših podataka.",
    hermesOld:
      "Hermes je i dalje na verziji {{version}}, a ovoj verziji Novogenta je potrebna {{min}} ili novija. Novogent nije promenjen. Ažurirajte Hermes, pa ponovo ažurirajte Novogent.",
    hermesUntested:
      "Ova verzija Novogenta još nije isprobana sa Hermesom {{version}}; najnovija isprobana verzija je {{tested}}. Da li to utiče na neki deo Novogenta, videćete u Podešavanja > Server.",
    stopping: "Zaustavlja se server",
    stopped: "Server je zaustavljen",
    saving: "Čuva se baza podataka u sadašnjem stanju",
    saved: "Baza podataka je sačuvana u {{file}}",
    savingMemory: "Čuva se baza podataka memorije",
    memorySaved: "Baza podataka memorije je sačuvana u {{file}}",
    memoryNotSaved:
      "Baza podataka memorije nije sačuvana, pa memorija ovog puta ostaje na sadašnjoj verziji.",
    memoryKept:
      "Memorija ostaje na sadašnjoj verziji, jer njena baza podataka nije prethodno sačuvana.",
    trying: "Promene baze podataka iz nove verzije isprobavaju se na kopiji",
    tried_one: "{{count}} promena baze podataka prolazi bez greške",
    tried_few: "{{count}} promene baze podataka prolaze bez greške",
    tried_other: "{{count}} promena baze podataka prolazi bez greške",
    noChanges: "Ova verzija ništa ne menja u bazi podataka",
    transferring: "Proveravaju se identiteti Botova i zapisi radnog prostora",
    transferred: "Zapisi radnog prostora i veze sa Botovima su provereni",
    incompatible:
      "Ovo izdanje ne može da otvori sve radne prostore. Izaberite izdanje koje ih podržava.",
    protected:
      "U ovoj instalaciji ima još radnih prostora. Deinstalirajte je bez brisanja njihovih podataka.",
    savedTransfer:
      "Već postoji ranija baza podataka za ovo izdanje. Njeni fajlovi za oporavak su sačuvani.",
    uncertain:
      "Neki zapisi nisu mogli da se provere. Potrebni su prvobitna instalacija Hermesa, istorija Botova i radni prostor.",
    unverified: {
      home: "{{subject}} nije ono sa čim je ova instalacija podešena. Vratite prvobitni Hermesov folder, link do dodatka i radni folder, pa ponovo pokrenite ažuriranje.",
      renamed:
        "Bot {{subject}} je ranije imao drugo ime, pa njegovi stariji zapisi ne mogu da se razlikuju od zapisa drugog Bota.",
      older:
        "{{subject}} je iz vremena pre Bota sa tim imenom, pa možda pripada nekom ranijem. I kopiran ili vraćen Hermesov folder izgleda novije od svojih zapisa.",
      history:
        "Radnje zabeležene za Bota {{subject}} nalaze se u istoriji drugog Bota, pa možda pripadaju njemu.",
      folder: "{{subject}} je link. Stavite tu sam folder i ponovo pokrenite ažuriranje.",
      database: "Ovu bazu podataka nije napravila nijedna objavljena verzija ({{subject}}).",
      record: "Ovaj zapis nije pročitan: {{subject}}.",
      changed: "Promena tokom ažuriranja: {{subject}}. Ponovo pokrenite ažuriranje.",
    },
    deletedBots:
      "Zapisi i fajlovi izbrisanih Botova sačuvani su pod sopstvenim identitetom: {{names}}.",
    severalPeople:
      "Sada svako ima svoja ćaskanja. Dosadašnja ćaskanja ostaju prvom vlasniku, a svi ostali koji imaju nalog mogu da pišu svim Botovima i da im daju zadatke. To možete da promenite u Podešavanja > Ljudi.",
    unclaimed_one:
      "Ne vidi se ko je podesio {{count}} rutinu ili karticu, pa ona za sada samo čita. Otvorite je i sačuvajte da bi radila u vaše ime.",
    unclaimed_few:
      "Ne vidi se ko je podesio {{count}} rutine i kartice, pa one za sada samo čitaju. Otvorite svaku i sačuvajte je da bi radila u vaše ime.",
    unclaimed_other:
      "Ne vidi se ko je podesio {{count}} rutina i kartica, pa one za sada samo čitaju. Otvorite svaku i sačuvajte je da bi radila u vaše ime.",
    trialFailed: "Promene baze podataka iz nove verzije nisu uspele na kopiji",
    stoppedBy: "Šta je zaustavilo ažuriranje",
    unchanged: "Ništa nije promenjeno: Novogent {{version}} ponovo radi, sa istim podacima.",
    stillDown:
      "Ništa nije promenjeno, ali Novogent {{version}} nije odgovorio posle ponovnog pokretanja. Uzrok ćete videti komandom novogent logs.",
    stillDown_app:
      "Ništa nije promenjeno, ali Novogent {{version}} nije odgovorio posle ponovnog pokretanja. Uzrok ćete videti u meniju: Novogent na ovom računaru > Evidencija servera.",
    waiting: "Čeka se da Novogent {{version}} odgovori",
    noAnswer: "Novogent {{version}} nije odgovorio",
    didNotStart: "Novogent {{version}} se nije pokrenuo.",
    serverOutput: "Poslednji redovi iz evidencije servera:",
    reverting: "Vraća se {{version}}, sa bazom podataka kakva je bila pre ažuriranja",
    reverted:
      "Novogent {{version}} ponovo radi, sa podacima kakvi su bili pre ažuriranja. Ažuriranje nije primenjeno.",
    revertFailed:
      "Ni Novogent {{version}} se nije pokrenuo. Baza podataka kakva je bila pre ažuriranja nalazi se u {{file}}. Uzrok ćete videti komandom novogent logs.",
    revertFailed_app:
      "Ni Novogent {{version}} se nije pokrenuo. Baza podataka kakva je bila pre ažuriranja nalazi se u {{file}}. Uzrok ćete videti u meniju: Novogent na ovom računaru > Evidencija servera.",
    cannotRevert:
      "Nema ranije verzije na koju biste mogli da se vratite. Uzrok ćete videti komandom novogent logs.",
    cannotRevert_app:
      "Nema ranije verzije na koju biste mogli da se vratite. Uzrok ćete videti u meniju: Novogent na ovom računaru > Evidencija servera.",
  },
  connect: {
    title: "Kako ljudi pristupaju Novogentu",
    address: "Nova adresa",
    done: "Novogent je sada dostupan na adresi {{url}}.",
  },
  quick: {
    starting: "Otvara se privremena adresa",
    ready: "Privremena adresa (do Ctrl+C)",
    temporary:
      "Ko god ima ovu adresu može da otvori stranicu za prijavu. Adresa se menja pri svakom pokretanju; za stalnu koristite novogent connect.",
    closed: "Privremena adresa je zatvorena.",
  },
  backup: {
    title: "Pravi se rezervna kopija Novogenta",
    off: "Rezervne kopije još nemaju ključ za oporavak. Uključite ih u aplikaciji: Podešavanja > Rezervne kopije. Ključ se prikazuje samo jednom.",
    steps: {
      hermes: "Kopira se Hermes: svi Botovi, njihova ćaskanja, memorija, veštine, rutine i prijave",
      database: "Kopiraju se baza podataka i tajni ključevi Novogenta",
      memory: "Kopira se baza podataka memorije",
      archive: "Kopija se šifruje ključem za oporavak, zajedno sa radnim folderom",
      folder: "Kopija se smešta u folder za rezervne kopije",
      s3: "Kopija se otprema u skladište",
    },
    problems: {
      off: "Rezervne kopije još nemaju ključ za oporavak.",
      notInstalled: "Novogent nije instaliran ovde.",
      busy: "Već se pravi ili vraća druga rezervna kopija.",
      hermes: "Hermes nije uspeo da napravi svoju rezervnu kopiju.",
      database: "Baza podataka Novogenta nije pročitana.",
      archive: "Fajl rezervne kopije nije upisan. Proverite slobodan prostor na disku.",
    },
    done: "Rezervna kopija je napravljena: {{file}} ({{size}})",
    missingMachines:
      "U ovoj rezervnoj kopiji nedostaju podaci bar jedne instalacije Hermesa. Proverite veze u Podešavanja > Server i napravite novu kopiju.",
    missingMemory: "U ovoj rezervnoj kopiji nema baze podataka memorije: server Honcho nije radio.",
    missingHermesFiles:
      "Hermes je izostavio neke fajlove iz svog dela; ostalo je u rezervnoj kopiji.",
    folderFailed: "Kopiranje u folder za rezervne kopije nije uspelo.",
    s3Failed: "Otpremanje u skladište nije uspelo.",
  },
  restore: {
    title: "Vraća se rezervna kopija",
    noFile: "Nema fajla na putanji {{file}}.",
    askKey: "Ključ za oporavak ove rezervne kopije",
    notAKey: "Ključ za oporavak počinje sa AGE-SECRET-KEY-PQ-1.",
    fetching: "Rezervna kopija se preuzima iz skladišta",
    opening: "Otvara se rezervna kopija",
    opened: "Rezervna kopija je otvorena (napravljena: {{date}})",
    wrongKey: "Ovaj ključ za oporavak ne otvara rezervnu kopiju.",
    notABackup: "Ovaj fajl nije rezervna kopija Novogenta ili je oštećen.",
    summaryTitle: "U rezervnoj kopiji",
    summary: "Napravljena: {{date}}, Novogent {{novogent}}, Hermes {{hermes}}.",
    summaryMemory: "Sadrži i bazu podataka memorije.",
    summaryNoMemory: "Ne sadrži bazu podataka memorije.",
    undoPoint: "Prvo se pravi rezervna kopija ove instalacije, da bi vraćanje moglo da se opozove",
    undoPointMade: "Rezervna kopija ove instalacije je u {{file}}",
    stopping: "Zaustavljaju se Novogent i njegovi Botovi",
    steps: {
      hermes: "Vraća se Hermes: svi Botovi, njihova ćaskanja, memorija i prijave",
      database: "Vraćaju se baza podataka i tajni ključ Novogenta",
      workspace: "Vraća se radni folder",
      memory: "Vraća se baza podataka memorije i pokreće njen server Honcho",
    },
    hermesNote: "Hermes je izostavio neke fajlove:",
    hermesRefused:
      "Hermes je odbio rezervnu kopiju i ništa nije vratio. Ova instalacija nije promenjena.",
    unchanged: "Novogent ponovo radi kao i pre.",
    startYourself: "Ponovo pokrenite Novogent: ova instalacija nema uslugu koja ga pokreće.",
    workspaceAside: "Radni folder koji je bio ovde sada je {{folder}}.",
    memoryFailed:
      "Server Honcho za memoriju nije vraćen: {{problem}} Botovi ne mogu da koriste memoriju dok ponovo ne proradi.",
    done: "Vraćeno. Da biste to opozvali, vratite {{file}} istim ključem za oporavak.",
    failed: "Vraćanje je prekinuto pre kraja.",
    undo: "Deo rezervne kopije je već vraćen. Za povratak na staro vratite {{file}} istim ključem za oporavak.",
  },
  rollback: {
    incompatible:
      "Ova verzija ne može da čita ID-ove Botova u radnom prostoru. Vratite raniju verziju zajedno sa njenom bazom podataka i radnim folderima.",
    none: "Nema ranije verzije na koju biste mogli da se vratite.",
    done: "Vraćena je verzija {{folder}}.",
  },
  repair: {
    title: "Popravlja se veza Novogenta sa Hermesom",
    noVersion:
      "U ovoj instalaciji nema verzije koja bi mogla da se popravi; pokrenite novogent onboard da je ponovo instalirate.",
    noVersion_app:
      "U ovoj instalaciji nema verzije koja bi mogla da se popravi. Da biste je ponovo instalirali, u meniju izaberite Novogent na ovom računaru > Ponovo pokreni instalaciju.",
    moved: "Novogent sada pokreće Hermes iz {{to}} (ranije iz {{from}})",
    gateway: "Ažurira se usluga za Hermesov gateway",
    gatewayStarted: "Usluga za Hermesov gateway je ažurna i radi",
    gatewayFailed: "Usluga za Hermesov gateway se nije pokrenula",
    noGatewayService:
      "U ovom Hermesovom folderu nema usluge za gateway; gateway pokreće Novogent server",
    done: "Popravljeno: Novogent je povezan sa Hermesom.",
    notDone:
      "Novogent i dalje ne može da pristupi Hermesu; uzrok je naveden gore, u onome što kaže Hermes.",
    stopped: "Popravka je prekinuta.",
  },
  uninstall: {
    purgeQuestion:
      "Izbrisati {{home}} zajedno sa bazom podataka radnog prostora, njegovim tajnim ključem i Hermesovim folderom za Novogent? Ovo ne može da se opozove.",
    keptData:
      "Uklonjeno. Podaci radnog prostora ostaju u {{home}}; novogent onboard će ih ponovo pronaći.",
    keptData_app:
      "Uklonjeno. Podaci radnog prostora ostaju u {{home}}; kad ponovo instalirate Novogent na ovaj računar, biće pronađeni.",
    purged: "Uklonjeno, zajedno sa svim podacima.",
  },
};
