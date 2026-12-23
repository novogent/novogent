import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Setări",
  loadError: "Serverul nu răspunde momentan. Verifică dacă rulează, apoi încearcă din nou.",
  hermesOffline: "Hermes nu răspunde momentan. Verifică dacă rulează, apoi încearcă din nou.",
  repair: {
    intro:
      "Repararea găsește din nou Hermes, îi actualizează serviciul gateway și verifică conexiunea. Datele din spațiul de lucru rămân neschimbate.",
    start: "Repară conexiunea",
    running: "Se repară…",
    reason: "Mesaj de la Hermes",
    done: "Conexiunea este reparată. Novogent comunică din nou cu Hermes.",
    restarting: "Conexiunea este reparată. Novogent repornește ca să o folosească…",
    notDone: "Novogent tot nu poate comunica cu Hermes. Ultimii pași de mai sus arată de ce.",
    failed: "Repararea s-a oprit înainte să se termine. Încearcă din nou.",
    notInstalled: "Serverul acesta nu rulează dintr-o instalare pe care Novogent o poate repara.",
  },
  readOnly: "Doar persoana care a instalat Novogent poate modifica asta.",
  mainBot: {
    fallback: "Botul tău principal",
  },
  sections: {
    label: "Secțiunile din setări",
    setup: "Configurare",
    account: "Cont",
    company: "Spațiu de lucru",
    models: "Modele",
    notifications: "Notificări",
    security: "Securitate",
    remoteAccess: "Acces la distanță",
    backups: "Backupuri",
    memory: "Memorie",
    server: "Server",
    about: "Despre",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Spațiu de lucru și Boți",
    access: "Acces și securitate",
    services_one: "{{count}} serviciu",
    services_few: "{{count}} servicii",
    services_other: "{{count}} de servicii",
    quiet: "Nu deranja: {{start}}–{{end}}",
    devices_one: "{{count}} dispozitiv",
    devices_few: "{{count}} dispozitive",
    devices_other: "{{count}} de dispozitive",
    version: "Versiunea {{version}}",
    serverHealthy: "Funcționează bine",
    serverDegraded: "De verificat",
    serverUnreachable: "Hermes nu răspunde",
  },
  account: {
    title: "Cont",
    intro: "Oamenii din acest spațiu de lucru îți văd numele și poza.",
  },
  company: {
    title: "Spațiu de lucru",
    intro: "Toți cei din acest spațiu de lucru văd același nume, aceeași culoare și același logo.",
    name: "Nume",
    nameHint: "Apare lângă pictograma spațiului de lucru, în meniuri și pe pagina Spațiu de lucru.",
    nameFailed: "Numele nu s-a salvat. Încearcă din nou.",
    saveName: "Salvează numele",
    timeZone: "Fus orar",
    timeZoneNote:
      "Rutinele noi și rapoartele săptămânale urmează acest fus orar. Rutinele existente îl păstrează pe al lor.",
    timeZoneFailed: "Fusul orar nu s-a salvat. Încearcă din nou.",
    contents: "În acest spațiu de lucru",
    teams: "Echipe",
    budget: "Buget",
    monthlyLimit: "Limită lunară",
    noLimit: "Fără",
    spent: "Cheltuit luna aceasta",
    spentShare: "{{spent}} · {{share}} %",
  },
  rows: {
    models: "Modele",
    modelsNone: "Încă niciunul",
    bots: "Boți",
    people: "Persoane",
    transfer: "Mutare și predare",
    server: "Server",
    remoteAccess: "Acces la distanță",
    backups: "Backupuri",
    backupsOn: "Activate",
    backupsOff: "Dezactivate",
    security: "Conectare și securitate",
    changes: "Istoricul modificărilor",
    about: "Despre",
  },
  chat: {
    title: "Conversații",
    steps: "Afișează pașii cât timp lucrează un Bot",
    stepsNote:
      "Când opțiunea este dezactivată, se vede doar ultimul pas. Atinge-l ca să îi vezi pe toți.",
    lookout: "Observații cât timp lucrează un Bot",
    lookoutNote:
      "După ce un Bot termină o treabă mai lungă pentru tine, conversația este verificată pe scurt și poate apărea o observație despre un lucru pe care ți-ar părea rău să îl ratezi. Se folosește modelul Botului.",
  },
  appearance: {
    title: "Aspect",
    theme: "Temă",
    system: "Sistem",
    light: "Deschisă",
    dark: "Întunecată",
    sample: "A",
    textSize: "Dimensiunea textului",
    small: "Text mic",
    default: "Dimensiune implicită",
    large: "Text mare",
    larger: "Text mai mare",
    largest: "Cel mai mare text",
    note: "Se păstrează în contul tău, așa că Novogent arată la fel pe toate dispozitivele de pe care te conectezi.",
    companyColour: "Culoarea spațiului de lucru",
    companyColourNote:
      "Pictograma din partea de sus a meniului are această culoare pentru toată lumea. Alege una care te ajută să îți deosebești spațiile de lucru.",
    companyColourFailed: "Culoarea nu s-a schimbat. Încearcă din nou.",
    companyLogo: "Logoul spațiului de lucru",
    companyLogoNote:
      "Toată lumea vede acest logo în stânga pe ecranele late, în fila browserului și în lista de spații de lucru din aplicația desktop.",
    companyLogoFailed: "Logoul nu s-a schimbat. Încearcă din nou.",
  },
  picture: {
    choose: "Alege o imagine",
    change: "Schimbă",
    remove: "Elimină",
    unreadable:
      "Novogent nu poate citi fișierul ca imagine. Alege un fișier PNG, JPEG, WebP sau SVG.",
  },
  profile: {
    title: "Profil",
    picture: "Poza ta",
    pictureNote: "Toți cei din acest spațiu de lucru o văd lângă numele tău.",
    pictureFailed: "Poza nu s-a schimbat. Încearcă din nou.",
    name: "Nume",
    nameHint: "Numele pe care îl văd oamenii din acest spațiu de lucru.",
    nameEmpty: "Scrie un nume.",
    nameFailed: "Numele nu s-a schimbat. Încearcă din nou.",
    save: "Salvează",
    email: "E-mail",
  },
  language: {
    title: "Limbă",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Fus orar",
    note: "Orele se afișează și se aleg în acest fus orar.",
    device: "Automat ({{zone}})",
    server: "Ora serverului",
    company: "Ora spațiului de lucru",
  },
  signOut: "Deconectează-te",
  signingOut: "Se deconectează…",
  signOutFailed: "Deconectarea nu a reușit. Verifică conexiunea și încearcă din nou.",
  backups: {
    title: "Backupuri",
    intro:
      "După programul ales de tine, Novogent face backup la datele, conturile, folderul de lucru și memoria spațiului de lucru, dar și la Boții, conversațiile și rutinele de pe fiecare computer conectat.",
    unavailable:
      "Serverul acesta rulează fără un folder de instalare, așa că nu face backupuri. Fă backup la folderul de date din locul în care rulează.",
    unavailableRestore:
      "Ca să revii la o stare anterioară, oprește containerul, pune la loc volumul de date din backupul păstrat de platforma care îl rulează (Docker, Coolify), apoi pornește-l din nou.",
    off: {
      title: "Fă backup spațiului de lucru după un program",
      body: "Fiecare backup este criptat cu o cheie de recuperare pe care o ai doar tu. Fără cheie, nimeni nu poate deschide un backup, nici măcar Novogent.",
      start: "Activează backupurile",
    },
    key: {
      title: "Cheia ta de recuperare",
      body: "Păstreaz-o într-un manager de parole sau tipărește-o și pune-o la loc sigur. Cu ea se deschid toate backupurile făcute de acum înainte. Novogent nu o păstrează și nu o mai poate afișa.",
      replacing:
        "Backupurile de până acum se deschid în continuare doar cu cheia veche. Păstreaz-o până când se șterg toate.",
      copy: "Copiază",
      copied: "Copiat",
      save: "Salvează ca fișier",
      fileName: "novogent-cheie-de-recuperare.txt",
      fileText:
        "# Cheia de recuperare Novogent\n# Deschide backupurile făcute cu ea: novogent restore --key-file <acest fișier> sau age -d -i <acest fișier>.\n{{key}}\n",
      saved: "Am salvat cheia de recuperare",
      turnOn: "Activează backupurile",
      useNew: "Folosește cheia nouă",
      failed: "Nu s-a putut crea o cheie. Încearcă din nou.",
    },
    status: {
      title: "Stare",
      last: "Ultimul backup",
      never: "Încă niciunul",
      next: "Următorul backup",
      soon: "Peste câteva minute",
      running: "Se face backup",
      now: "Fă backup acum",
      failed: "Ultimul backup nu a reușit",
    },
    steps: {
      hermes: "Se face backup la Boți",
      database: "Se face backup la datele Novogent",
      memory: "Se face backup la memorie",
      archive: "Se criptează backupul",
      folder: "Se copiază în folder",
      s3: "Se încarcă în spațiul de stocare",
    },
    problems: {
      off: "Backupurile nu au încă o cheie de recuperare.",
      notInstalled: "Serverul acesta nu face backupuri.",
      busy: "Rulează deja un alt backup sau o restaurare. Încearcă din nou după ce se termină.",
      hermes: "Hermes nu și-a putut face backup. Verifică dacă rulează, apoi încearcă din nou.",
      database: "Nu s-au putut citi datele Novogent.",
      archive: "Nu s-a putut scrie backupul. Verifică spațiul liber pe discul serverului.",
    },
    missingMachines:
      "Din ultimul backup lipsesc datele unuia sau mai multor computere asociate. Reconectează-le și fă din nou backup înainte să restaurezi spațiul de lucru.",
    missingMemory:
      "Baza de date a memoriei nu este în ultimul backup, pentru că serviciul de memorie era oprit. Vezi starea lui în Setări > Memorie.",
    missingHermesFiles:
      "Hermes a lăsat câteva fișiere în afara ultimului backup. Restul sunt incluse.",
    folderFailed: "Ultimul backup nu s-a putut copia în folder.",
    s3Failed: "Ultimul backup nu s-a putut încărca în spațiul de stocare.",
    kept: {
      title: "Pe server",
      footer_one:
        "Pe server, în {{location}}. În fiecare loc se păstrează doar cel mai nou backup.",
      footer_few:
        "Pe server, în {{location}}. În fiecare loc se păstrează cele mai noi {{count}} backupuri.",
      footer_other:
        "Pe server, în {{location}}. În fiecare loc se păstrează cele mai noi {{count}} de backupuri.",
      incomplete: "Backup incomplet",
      memory: "cu memorie",
      beforeRestore: "făcut înaintea unei restaurări",
      download: "Descarcă backupul din {{date}}",
      none: "Primul backup apare aici când este gata.",
    },
    schedule: {
      title: "Când",
      shortcuts: "Variante rapide",
      nightly: "În fiecare noapte la 04:00",
      sixHours: "La fiecare 6 ore",
      hourly: "În fiecare oră",
      weekly: "Duminica la 04:00",
      label: "Expresie cron",
      hint: "Minutul, ora, ziua din lună, luna și ziua din săptămână, după ora serverului ({{zone}}).",
      next: "Urmează: {{runs}}.",
      invalid:
        "Cu acest program nu ar rula nimic. Scrie cinci câmpuri, de exemplu 0 4 * * * pentru fiecare noapte la 04:00.",
      save: "Salvează",
      footer:
        "Un backup ratat cât timp serverul era oprit se face imediat ce serverul pornește. Cu „Fă backup acum” îl poți face oricând.",
    },
    keep: {
      title: "Păstrare",
      label: "Backupuri păstrate în fiecare loc",
      roomLabel: "Spațiu maxim ocupat în fiecare loc, în GB",
      roomHint:
        "Lasă câmpul gol dacă nu vrei o limită. Se șterg întâi cele mai vechi, iar cel mai nou rămâne chiar dacă depășește limita.",
      roomInvalid: "Introdu un număr întreg de GB sau lasă câmpul gol.",
      hint: "Când se face unul nou, cel mai vechi se șterge.",
      invalid: "Introdu un număr întreg de la 1 la {{max}}.",
      save: "Salvează",
    },
    folder: {
      title: "Copiază într-un folder",
      footer:
        "Un folder de pe computerul serverului, de exemplu pe alt disc sau unul încărcat de o aplicație de sincronizare. Fiecare backup se copiază și acolo.",
      label: "Folder",
      hint: "Calea completă a unui folder existent, de exemplu /mnt/backup/novogent",
      none: "Niciunul",
      save: "Salvează",
      remove: "Oprește copierea",
      unwritable:
        "Novogent nu poate scrie în acest folder. Verifică dacă există și dacă serverul are permisiunea să scrie în el.",
    },
    s3: {
      title: "Copiază într-un spațiu de stocare S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 sau orice spațiu de stocare cu API-ul S3. Fiecare backup se încarcă și acolo, criptat.",
      endpoint: "Endpoint",
      endpointHint:
        "De exemplu https://<account>.r2.cloudflarestorage.com sau https://s3.eu-central-1.amazonaws.com",
      region: "Regiune",
      regionHint: "auto pentru Cloudflare R2",
      bucket: "Bucket",
      prefix: "Folder în bucket",
      prefixHint: "Opțional, se termină cu /, de exemplu novogent/",
      accessKeyId: "Access key ID",
      secretAccessKey: "Secret access key",
      secretKept: "Lasă gol ca să o păstrezi pe cea salvată",
      save: "Verifică și salvează",
      remove: "Oprește încărcarea",
      refused:
        "Spațiul de stocare a respins cheile ({{code}}). Verifică bucketul și permisiunile cheii.",
      unreachable: "Spațiul de stocare nu răspunde. Verifică endpointul.",
      needsSecret: "Introdu cheia secretă (Secret access key).",
    },
    recovery: {
      title: "Cheie de recuperare",
      newKey: "Creează o cheie de recuperare nouă",
      newKeyHint: "Dacă este posibil ca altcineva să fi văzut cheia actuală",
    },
    turnOff: "Dezactivează backupurile",
    restore: {
      title: "Restaurare",
      footer:
        "Novogent face mai întâi backup la acest server, ca să poți anula restaurarea. Restaurarea înlocuiește datele spațiului de lucru și deconectează pe toată lumea. Dacă după backup cineva a pierdut accesul la un Bot, nu îl recapătă. Pe un computer nou, la început doar proprietarii își păstrează Boții. Ca să și-i recapete și ceilalți, toți odată, apasă Anulează la „Modificări recente ale organigramei”, în Organigramă.",
      pairing:
        "Pe fiecare computer asociat, deschide aplicația desktop Novogent. Folosește arhiva acelui computer din backupul restaurat și un cod de asociere nou din spațiul de lucru.",
      start: "Restaurează un backup",
      startHint:
        "De pe server, din folder, din spațiul de stocare sau dintr-un fișier de pe acest dispozitiv",
      noService: {
        title: "Serverul acesta nu poate reporni pe cont propriu",
        body: "Novogent se oprește ca să pună backupul la loc, iar aici nu există un serviciu care să îl pornească din nou. Rulează novogent restore cu fișierul de backup pe computerul serverului.",
      },
      last: "Ultima restaurare",
      stages: {
        fetching: "Se descarcă backupul din spațiul de stocare",
        opening: "Se deschide backupul",
        undoPoint: "Se face backup la datele actuale, ca restaurarea să poată fi anulată",
        stopping: "Se opresc Novogent și Boții",
        hermes: "Se restaurează Boții",
        database: "Se restaurează datele Novogent",
        workspace: "Se restaurează folderul de lucru",
        memory: "Se restaurează memoria",
        starting: "Se pornește din nou Novogent",
      },
      restarting:
        "Novogent este oprit cât timp se restaurează backupul. Pagina continuă automat după ce pornește din nou.",
      done: "Serverul a fost restaurat din backupul din {{date}}.",
      undo: "Ca să anulezi restaurarea, restaurează backupul făcut înaintea ei ({{backup}}) cu aceeași cheie de recuperare.",
      changedUndo:
        "O parte din backup este deja restaurată. Ca să revii, restaurează backupul făcut înainte ({{backup}}) cu aceeași cheie de recuperare.",
      hermesNote: "Hermes a omis câteva fișiere.",
      hermesSays: "Mesaj de la Hermes",
      workspaceAside: "Folderul de lucru care era aici este acum {{folder}}, pe server.",
      memoryFailed: "Memoria nu s-a putut restaura. În Setări > Memorie vezi de ce are nevoie.",
      signIn:
        "Novogent rulează din nou, cu conturile din backup. Conectează-te cu unul dintre ele, cu datele de atunci, ca să vezi cum s-a încheiat restaurarea.",
      signInAction: "Conectează-te",
      notBack:
        "Novogent nu a pornit încă. Reîncarcă pagina peste câteva minute. Dacă tot nu răspunde, pornește Novogent pe computerul serverului.",
      problems: {
        notInstalled: "Pe acest server nu există o instalare de restaurat.",
        noService:
          "Niciun serviciu nu pornește din nou serverul după restaurare. Rulează novogent restore pe computerul serverului.",
        busy: "Rulează deja un backup sau o altă restaurare. Încearcă din nou după ce se termină.",
        updating: "Hermes se actualizează. Restaurează după ce se termină actualizarea.",
        noFile: "Backupul nu mai este unde era. Alege-l din nou.",
        fetch:
          "Backupul nu s-a putut descărca din spațiul de stocare. Verifică secțiunea „Copiază într-un spațiu de stocare S3”, apoi încearcă din nou.",
        wrongKey: "Această cheie de recuperare nu deschide backupul.",
        notABackup: "Novogent nu a putut verifica acest backup. Alege alt backup complet.",
        undoPoint:
          "Nu s-a putut face întâi backup la datele actuale, așa că nu s-a restaurat nimic.",
        hermesRefused:
          "Hermes a respins backupul și nu a restaurat nimic. Novogent a rămas neschimbat.",
        failed: "Restaurarea s-a oprit înainte să se termine.",
        lost: "Restaurarea s-a încheiat fără să se știe cu ce rezultat.",
      },
      sheet: {
        title: "Restaurează un backup",
        description: "Backupul ales înlocuiește datele spațiului de lucru de pe acest server.",
        backup: "Backup",
        choose: "Alege un backup",
        loadFailed: "Lista de backupuri nu se poate încărca momentan.",
        none: "Nu există încă niciun backup aici. Încarcă unul de pe acest dispozitiv.",
        incomplete:
          "Ca să restaurezi spațiul de lucru ai nevoie de un backup complet. Alege alt backup sau încarcă un fișier.",
        unverified: "Neverificat",
        checkOnOpen:
          "Fișierul nu a fost verificat. Novogent îl verifică cu cheia ta de recuperare înainte să înlocuiască datele.",
        places: {
          here: "Pe server",
          folder: "În folder",
          s3: "În spațiul de stocare",
        },
        unread: {
          folder:
            "Folderul în care se copiază backupurile nu s-a putut citi, așa că backupurile de acolo nu apar în listă.",
          s3: "Spațiul de stocare nu răspunde, așa că backupurile de acolo nu apar în listă.",
        },
        upload: "Încarcă un fișier de backup",
        uploading: "Se încarcă {{name}}: {{percent}}",
        uploaded: "De pe acest dispozitiv: {{name}}",
        uploadFailed: "Încărcarea s-a oprit. Încearcă din nou.",
        uploadNoRoom:
          "Pe discul serverului nu este loc pentru acest backup. Eliberează spațiu și încearcă din nou.",
        cancelUpload: "Anulează încărcarea",
        key: "Cheie de recuperare",
        keyHint: "Cheia salvată la activarea backupurilor. Începe cu AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent face backup la datele actuale, le înlocuiește și deconectează pe toată lumea. După repornire, conectează-te cu un cont din backup.",
        run: "Restaurează",
      },
    },
    moving: {
      title: "Mutarea pe alt computer",
      steps:
        "Fă un backup complet și oprește serverul vechi, ca Boții să ruleze într-un singur loc. Instalează Novogent pe computerul nou. În Setări > Backupuri, încarcă fișierul sau alege folderul ori spațiul de stocare în care se află. Restaurează-l cu cheia de recuperare.",
    },
  },
  remoteAccess: {
    title: "Acces la distanță",
    intro:
      "Cum ajung telefoanele și alte computere la acest Novogent, de acasă, de la birou sau de oriunde.",
    now: "Acum",
    alsoAt: "Răspunde și la {{addresses}}.",
    choose: "Schimbă în",
    kinds: {
      local: "Doar acest computer",
      lan: "Rețea locală",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel cu token",
      tailscale: "Tailscale",
      proxy: "Domeniu și reverse proxy proprii",
    },
    hints: {
      local: "Se deschide doar pe acest computer, la {{address}}.",
      lan: "Dispozitivele din aceeași rețea deschid {{address}}. Cheile de acces și notificările au nevoie de HTTPS, deci acolo conectează-te cu parola.",
      lanNone: "Acest computer nu are o adresă în rețeaua locală.",
      cloudflare:
        "Recomandat pentru acces de oriunde: o adresă https fixă pe domeniul tău, fără porturi deschise. Ai nevoie de contul Cloudflare în care se află domeniul.",
      cloudflareToken:
        "Pentru un tunel creat de tine în tabloul de bord Cloudflare: lipește tokenul aici.",
      tailscaleReady:
        "Dispozitivele tale din tailnet deschid https://{{name}} cât timp Tailscale este pornit.",
      tailscaleStopped: "Tailscale este instalat pe acest computer, dar nu este conectat.",
      tailscaleMissing: "Tailscale nu este instalat pe acest computer.",
      proxy: "Caddy, nginx sau alt reverse proxy pe care îl rulezi în fața acestui computer.",
    },
    hostname: "Adresa de pe domeniul tău",
    hostnameHint:
      "De exemplu novogent.example.com, fără https://. Domeniul trebuie să fie în contul tău Cloudflare.",
    signedIn: "Acest computer este conectat la Cloudflare.",
    signInFirst:
      "Cloudflare îți cere întâi să te conectezi: aici apare un link, apoi alegi domeniul și aprobi.",
    tokenSteps:
      "În tabloul de bord Cloudflare, deschide Zero Trust, Networks, Tunnels și creează un tunel (Cloudflared). Adaugă un public hostname cu serviciul http://127.0.0.1:{{port}}, apoi copiază tokenul din comanda de instalare afișată acolo: textul lung de după --token.",
    tokenStepsSocket:
      "În tabloul de bord Cloudflare, deschide Zero Trust, Networks, Tunnels și creează un tunel (Cloudflared). Adaugă un public hostname cu serviciul unix:{{socket}}, apoi copiază tokenul din comanda de instalare afișată acolo: textul lung de după --token.",
    token: "Tokenul tunelului",
    tokenHint: "Rămâne pe acest computer și poate fi citit doar de Novogent.",
    proxyUrl: "Adresa pe care o deschid oamenii",
    proxyUrlHint: "De exemplu https://novogent.example.com.",
    remoteProxy: "Proxy-ul rulează pe alt computer",
    remoteProxyHint:
      "În acest caz, Novogent acceptă conexiuni din rețea, nu doar de pe acest computer.",
    proxyAddress: "Adresa IP a computerului cu proxy-ul",
    proxyAddressHint:
      "De exemplu 192.168.1.10. Novogent limitează încercările de conectare pentru fiecare vizitator și află cine este vizitatorul doar de la această adresă.",
    leaving:
      "După modificare, adresa acestei pagini, {{address}}, nu mai funcționează. Deschide apoi {{next}}. Pe acest computer, http://localhost:{{port}} funcționează întotdeauna.",
    passkeys:
      "O cheie de acces funcționează doar la adresa la care a fost creată. La adresa nouă, conectează-te o dată cu parola și adaugă acolo o cheie de acces.",
    apply: "Aplică",
    applying: "Se aplică…",
    stop: "Oprește",
    stopped: "Oprit. Nu s-a schimbat nimic.",
    steps: {
      download: "Se descarcă cloudflared",
      signIn: "Se așteaptă conectarea la Cloudflare",
      tunnel: "Se configurează tunelul",
      route: "Se direcționează adresa către tunel",
      serve: "Se activează adresa din tailnet",
    },
    starting: "Se pornește",
    signInTitle: "Conectează-te la Cloudflare",
    signInBody:
      "Deschide pagina de conectare, alege domeniul și aprobă. După ce aprobi, pagina aceasta continuă automat. Linkul funcționează pe orice dispozitiv.",
    signInOpen: "Deschide conectarea la Cloudflare",
    restarting: "S-a salvat. Novogent repornește cu adresa nouă…",
    back: "Accesul la distanță s-a modificat. Novogent răspunde la {{address}}.",
    elsewhere: "S-a salvat. Adresa aceasta nu mai funcționează: deschide Novogent la adresa nouă.",
    openNew: "Deschide {{address}}",
    later: "S-a salvat. Se aplică data viitoare când pornește Novogent.",
    timeout: "Novogent nu a pornit încă. Așteaptă puțin, apoi reîncarcă pagina.",
    proxySettings: "Pune aceste setări în proxy. Sunt salvate și în {{folder}}.",
    done: "Gata",
    tryAgain: "Reîncearcă",
    replaceRecord: "Direcționeaz-o aici",
    notInstalled:
      "Acest Novogent rulează fără programul de instalare, de exemplu într-un container, așa că adresa se stabilește acolo unde rulează.",
    answersAt: "Răspunde la {{addresses}}.",
    problems: {
      busy: "O altă modificare este în curs. Încearcă din nou după ce se termină.",
      notInstalled:
        "Acest Novogent rulează fără programul de instalare, așa că adresa se stabilește acolo unde rulează.",
      hostname: "Scrie o adresă ca novogent.example.com, fără https://.",
      token: "Acesta nu pare un token de tunel.",
      proxyUrl: "Scrie o adresă completă, de exemplu https://novogent.example.com.",
      proxyAddress: "Scrie o adresă IP, de exemplu 192.168.1.10.",
      noLanAddress: "Acest computer nu are o adresă în rețeaua locală.",
      download:
        "Nu s-a putut descărca cloudflared. Verifică conexiunea la internet a acestui computer și încearcă din nou.",
      signIn:
        "Conectarea la Cloudflare nu s-a finalizat. Încearcă din nou și aprobă în pagina care se deschide.",
      tunnel: "Cloudflare nu a configurat tunelul. Încearcă din nou peste puțin timp.",
      recordExists: "{{host}} duce deja în altă parte. Vrei să ducă la acest tunel?",
      route:
        "Cloudflare nu a creat adresa. Verifică dacă domeniul este în contul Cloudflare cu care te-ai conectat.",
      tailscaleMissing:
        "Tailscale nu este instalat pe acest computer. Instalează-l de pe tailscale.com, conectează-l, apoi încearcă din nou.",
      tailscaleStopped:
        "Tailscale este instalat, dar nu este conectat. Conectează-l, apoi încearcă din nou.",
      addressUsed: "Alt spațiu de lucru folosește această adresă. Alege altă adresă.",
      tailscaleServe:
        "Tailscale nu a deschis adresa. Poate că HTTPS trebuie activat pentru tailnet în consola de administrare Tailscale.",
      failed: "Accesul la distanță nu s-a putut modifica. Încearcă din nou.",
    },
  },
  keepAwake: {
    title: "Ține computerul activ",
    off: "Dezactivat",
    offHint: "Computerul intră în repaus după programul lui, chiar dacă lucrează Boți.",
    working: "Cât timp lucrează Boții",
    workingHint: "Computerul rămâne activ cât timp lucrează cel puțin un Bot de pe el.",
    always: "Mereu",
    alwaysHint: "Computerul rămâne activ cât timp rulează Novogent.",
    holding: "Acum este ținut activ.",
    resting: "Acum nu este ținut activ.",
    lid: "Dacă închizi capacul unui laptop, acesta tot intră în repaus.",
    notHere:
      "Aici Novogent rulează într-un container, așa că nu poate ține computerul activ. Setează repausul pe computerul care rulează containerul.",
    failed: "Setarea nu s-a putut modifica. Încearcă din nou.",
  },
  health: {
    title: "Diagnosticare",
    logs: "Jurnale",
    logsLine: "Ce au notat Hermes și acest server în timp ce lucrau",
    hermesLogs: "Ce a înregistrat Hermes pe acest computer",
    issues: "Probleme în setări",
    issuesNone: "Pe acest computer, Hermes nu găsește nicio problemă în setările Boților.",
    issuesCount_one: "{{count}} problemă",
    issuesCount_few: "{{count}} probleme",
    issuesCount_other: "{{count}} de probleme",
    issuesFailed: "Nu s-au putut citi problemele din setări.",
    codex:
      "La modelele OpenAI, pentru acest Bot răspunde Codex, nu Hermes. Novogent nu este compatibil cu acest mod: Botul nu își poate folosi acolo memoria și nici instrumentele Novogent.",
    codexLeave: "Folosește Hermes",
    codexLeaveFor: "Folosește Hermes pentru {{name}}",
    codexLeft: "De la următorul răspuns, {{name}} folosește Hermes",
    codexFailed: "Setarea nu s-a putut modifica. Încearcă din nou.",
    error: "Eroare",
    warning: "Avertisment",
    audit: "Verificare de securitate",
    auditRun: "Verifică acum",
    auditRunning: "Se verifică pachetele pe care rulează Hermes…",
    auditNever: "Neverificat încă",
    auditClean_one: "Nicio vulnerabilitate cunoscută în {{count}} pachet",
    auditClean_few: "Nicio vulnerabilitate cunoscută în {{count}} pachete",
    auditClean_other: "Nicio vulnerabilitate cunoscută în {{count}} de pachete",
    auditFound_one: "{{count}} vulnerabilitate cunoscută, pachete verificate: {{components}}",
    auditFound_few: "{{count}} vulnerabilități cunoscute, pachete verificate: {{components}}",
    auditFound_other: "{{count}} de vulnerabilități cunoscute, pachete verificate: {{components}}",
    auditAt: "Verificat pe {{day}}, la {{time}}",
    auditFailed: "Verificarea nu s-a încheiat. Mesaj de la Hermes:",
    auditStartFailed: "Nu s-a putut porni verificarea. Încearcă din nou.",
    auditPrivacy:
      "Hermes verifică pachetele folosite pe acest computer de Hermes, de pluginurile lui și de conexiunile Botului implicit. Trimite doar numele și versiunile pachetelor la OSV.dev, o bază de date publică de vulnerabilități.",
    fixedIn: "Remediată în {{versions}}",
    noFix: "Încă nu există o versiune remediată",
    severity: {
      critical: "Critică",
      high: "Ridicată",
      moderate: "Medie",
      low: "Scăzută",
      unknown: "Neevaluată",
    },
  },
  logs: {
    title: "Jurnale",
    intro:
      "Cele mai noi linii, cu cea mai recentă la final. Pot conține ce a citit sau a scris un Bot, așa că le vezi doar tu.",
    source: "Jurnal",
    bot: "Bot",
    level: "Nivel",
    search: "Caută",
    searchHint: "Afișează doar liniile care conțin aceste cuvinte.",
    refresh: "Reîncarcă",
    sources: {
      errors: "Erori",
      agent: "Munca Boților",
      gateway: "Gateway",
      mcp: "Conexiuni",
      update: "Actualizări Hermes",
      server: "Serverul Novogent",
    },
    levels: {
      all: "Toate",
      info: "Informații",
      warning: "Avertismente",
      error: "Erori",
    },
    lines: "Liniile jurnalului",
    empty: "Nicio linie nu corespunde.",
    noServerLog:
      "Aici serverul nu este instalat ca serviciu, așa că jurnalul lui este acolo unde a fost pornit Novogent.",
    failed: "Jurnalul nu s-a putut citi.",
  },
  server: {
    title: "Server",
    intro: "Cum rulează Hermes pe acest computer.",
    status: "Stare",
    healthy: "Funcționează bine",
    degraded: "De verificat",
    hermes: "Hermes",
    plugin: "Pluginul Novogent",
    pluginOff: "Neactivat",
    pluginStopped:
      "Funcțiile spațiului de lucru rămân ascunse până când pluginul este activat. Cere în conversație ca {{name}} să activeze pluginul novogent în Hermes.",
    background: "Mesagerie și rutine",
    running: "Pornite",
    stopped: "Oprite",
    backgroundStopped:
      "Rutinele și aplicațiile de mesagerie stau pe loc până la repornire. Cere în conversație ca {{name}} să le pornească din nou.",
    storage: "Stocare",
    storageOk: "În regulă",
    storageDegraded: "De verificat",
    unknown: "Necunoscut",
    apps: "Aplicații de mesagerie",
    appsCount: "Conectate: {{connected}} din {{configured}}",
    memory: "Memorie RAM",
    disk: "Disc",
    free: "{{free}} liberi din {{total}}",
    memoryElevated: "Memoria RAM este pe terminate. Boții se pot mișca mai încet.",
    memoryCritical:
      "Memoria RAM este aproape plină. Hermes se poate opri până se eliberează o parte.",
    diskElevated: "Spațiul pe disc este pe terminate.",
    diskCritical:
      "Discul este aproape plin. Este posibil ca munca nouă să nu se salveze până eliberezi spațiu.",
    data: "Unde își păstrează Hermes datele",
    dataLine:
      "Aici păstrează Hermes conversațiile, memoria, rutinele și panoul de sarcini de pe acest computer.",
    update: "Actualizări Hermes",
    checking: "Se verifică…",
    upToDate: "La zi",
    updateAvailable: "Există o versiune Hermes mai nouă",
    behind_one: "{{count}} modificare neinstalată",
    behind_few: "{{count}} modificări neinstalate",
    behind_other: "{{count}} de modificări neinstalate",
    updateUnknown: "Momentan nu se pot verifica actualizările.",
  },
  workspaces: {
    title: "Alte spații de lucru pe acest server",
    refresh: "Reîncarcă spațiile de lucru",
    loadFailed: "Lista spațiilor de lucru nu s-a putut încărca. Încearcă să o reîncarci.",
    empty: "Acesta este singurul spațiu de lucru de pe server.",
    name: "Numele noului spațiu de lucru",
    hint: "Fiecare spațiu de lucru are propriile conturi, propriii Boți și propriile fișiere.",
    invalid: "Introdu un nume de 1 până la 80 de caractere.",
    create: "Creează un spațiu de lucru",
    making:
      "Poate dura cam un minut, apoi se deschide singur. Dacă părăsești această pagină, pregătirea continuă și poți deschide spațiul de lucru din Setări.",
    steps: {
      hermes: "Locul lui în Hermes",
      plugin: "Legătura dintre Hermes și Novogent",
      start: "Baza de date și prima pornire",
    },
    createFailed:
      "Nu s-a putut confirma crearea spațiului de lucru. Verifică lista înainte să încerci din nou.",
    open: "Deschide",
    openNamed: "Deschide {{name}}",
    openFailed: "Spațiul de lucru nu s-a putut deschide. Încearcă din nou.",
    unavailable: "Indisponibil. Reîncarcă lista ca să verifici din nou.",
  },
  machines: {
    title: "Computere cu Hermes",
    primary: "Acest server",
    unnamed: "Computerul {{id}}",
    add: "Asociază alt computer",
    empty: "Niciun computer asociat încă.",
    refresh: "Reîncarcă lista de computere",
    loadFailed: "Nu s-au putut încărca computerele asociate cu acest spațiu de lucru.",
    state: {
      online: "Online",
      pending: "Verificări în așteptare",
      offline: "Offline",
      paused: "Pe pauză",
      unpaired: "De asociat",
    },
    pending:
      "Munca așteaptă până când Novogent verifică regulile spațiului de lucru, bugetele, pluginurile și accesul la fișiere.",
    paused: "Reconectează computerul ca să aibă din nou acces la spațiul de lucru.",
    unpaired: "Creează un cod de asociere nou ca să conectezi din nou acest computer.",
    address: "Adresa computerului",
    version: "Versiunea Hermes",
    identity: "ID-ul instalării Hermes",
    seen: "Ultima conectare",
    never: "Niciodată",
    capabilities: "Funcții raportate",
    pluginFailed: "Pluginul Novogent nu s-a putut verifica.",
    noModules: "Niciun modul",
    roster: "Lista de Boți",
    busyInput: "Mesaje cât timp lucrează un Bot",
    none: "Nicio funcție raportată",
    name: "Numele computerului",
    invalid:
      "Folosește de la 1 la 64 de caractere: litere, cifre, spații, puncte, liniuțe, liniuțe de subliniere și paranteze.",
    create: "Obține codul de asociere",
    pairHelp:
      "Pe celălalt computer, deschide instalarea programului de conectare. Introdu adresa HTTPS a spațiului de lucru și acest cod de unică folosință.",
    expires: "Codul expiră la {{time}} și dispare când închizi fereastra.",
    expired: "Codul a expirat. Închide fereastra și cere un cod nou.",
    pairFailed:
      "Nu s-a putut obține un cod. Verifică lista de computere înainte să încerci din nou.",
    rename: "Redenumește",
    save: "Salvează numele",
    test: "Testează conexiunea",
    testing: "Se testează conexiunea…",
    testOk: "Computerul a răspuns.",
    testFailed: "Niciun răspuns. Verifică dacă programul de conectare rulează și încearcă din nou.",
    disconnect: "Pune conexiunea pe pauză",
    reconnect: "Reconectează",
    rotate: "Înlocuiește cheia de asociere",
    recoveryId: "ID-ul computerului, pentru recuperarea din backup",
    rotateWarning:
      "Imediat ce creezi un cod, cheia actuală nu mai funcționează. Computerul trebuie asociat din nou înainte să se reconecteze.",
    revoke: "Revocă accesul",
    revokeWarning:
      "Computerul pierde definitiv accesul la acest spațiu de lucru. Acțiunea nu poate fi anulată. Datele de pe celălalt computer rămân acolo.",
    saving: "Se salvează modificările…",
    failed:
      "Modificarea nu s-a putut confirma. Reîncarcă lista de computere înainte să încerci din nou.",
  },
  maintenanceRisk:
    "Întreținerea poate întrerupe și munca de pe: {{names}}. Reconectează computerele offline și coordonează actualizarea sau repararea pe computerele care folosesc același Hermes.",
  unknownMachine: "computer neidentificat",
  updates: {
    title: "Actualizări Novogent",
    notSetUp:
      "Actualizările automate nu sunt configurate în această versiune. Novogent nu caută automat versiuni noi.",
    neverChecked: "Încă nu s-au căutat actualizări",
    checked: "La zi. Ultima verificare: {{time}}.",
    checkedWaiting: "Ultima verificare: {{time}}",
    check: "Verifică acum",
    checking: "Se verifică…",
    checkFailed: "Nu s-au putut căuta actualizări. Încearcă din nou.",
    loadFailed: "Nu s-au putut încărca actualizările Novogent.",
    problem: {
      unreachable:
        "La ultima verificare nu a venit niciun răspuns. Novogent încearcă din nou în aproximativ o oră.",
      refused:
        "La ultima verificare s-a găsit ceva nesemnat de creatorii Novogent. Nu a fost folosit, iar versiunea actuală rulează în continuare.",
      tooNew:
        "Există o versiune nouă pe care cea actuală nu o poate citi. Rulează novogent update pe server sau instalează cea mai nouă aplicație desktop.",
      older:
        "La ultima verificare s-a găsit o versiune mai veche decât una văzută deja. Nu a fost folosită.",
    },
    quiet: {
      unreached:
        "Novogent nu a mai ajuns de două săptămâni la adresa de actualizare, așa că îi pot lipsi actualizări de securitate. Verifică conexiunea la internet a serverului.",
      old: "Novogent nu a mai găsit nimic nou de câteva luni. Dacă știi că există o versiune mai nouă, poate că acest server nu ajunge la ea.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Actualizare de securitate urgentă",
      security: "Actualizare de securitate",
      ordinary: "Versiune nouă",
    },
    when: "Se instalează automat când Boții tăi termină ce au de făcut, dar nu înainte de {{from}}. Cel mai târziu: {{latest}}.",
    postponed:
      "Instalarea este amânată până {{from}}. Apoi pornește automat. Cel mai târziu: {{latest}}.",
    hold: {
      ordinary: "Se instalează când vrei tu.",
      hermes:
        "Are nevoie de Hermes {{hermes}} sau mai nou. Actualizează întâi Hermes, mai jos. O actualizare Hermes nu poate fi anulată, așa că Novogent nu o face automat.",
      shared:
        "Alt Novogent de pe acest computer folosește același Hermes, așa că versiunea nu se instalează automat. Alege un moment potrivit și instaleaz-o de aici.",
      off: "Instalarea automată este dezactivată, așa că versiunea te așteaptă.",
      takenBack: "Cineva a revenit la versiunea dinaintea ei, așa că nu se instalează automat.",
      failed: "Instalarea nu a reușit de mai multe ori, așa că nu se mai reia automat.",
    },
    way: {
      container:
        "Acest Novogent rulează dintr-o imagine Docker. Ca să primești versiuni noi, actualizează imaginea acolo unde o găzduiești.",
      noService:
        "Acest server nu are un serviciu în fundal, așa că nu poate reporni automat. Ca să primești versiuni noi, rulează novogent update pe server.",
      development: "Aceasta este o copie de dezvoltare. Versiunile noi vin odată cu codul ei.",
      workspace:
        "Primul spațiu de lucru de pe acest server se ocupă de actualizări pentru toate. Le vezi în setările lui.",
    },
    notes: "Ce se schimbă",
    install: "Instalează acum",
    postpone: "Amână cu o zi",
    installHint:
      "În timpul instalării, Novogent nu este disponibil un minut sau două. Boții tăi își continuă munca.",
    failedAction: "Nu a funcționat. Pagina arată acum situația la zi.",
    running: {
      starting: "Se instalează Novogent {{version}}. Se pregătește…",
      downloading: "Se instalează Novogent {{version}}. Se descarcă…",
      checking: "Se instalează Novogent {{version}}. Se verifică fișierul descărcat…",
      installing:
        "Se instalează Novogent {{version}}. Novogent nu va fi disponibil un minut sau două…",
    },
    lastDone: "Novogent {{version}} s-a instalat: {{time}}.",
    lastFailed: "Novogent {{version}} nu s-a putut instala: {{time}}. {{why}}",
    why: {
      busy: "Era în curs un backup sau altă modificare. Novogent încearcă din nou.",
      download: "Descărcarea nu s-a terminat.",
      refused: "Fișierul descărcat nu era versiunea semnată, așa că nu a fost folosit.",
      hermes: "Este nevoie de un Hermes mai nou.",
      update: "Versiunea anterioară rulează în continuare.",
      interrupted: "Instalarea s-a întrerupt, iar versiunea anterioară rulează în continuare.",
    },
    automatic: "Instalează automat actualizările de securitate",
    automaticHint:
      "Primești un mesaj înainte și după fiecare. Celelalte actualizări așteaptă până le instalezi tu.",
    automaticFailed: "Nu s-a putut modifica. Încearcă din nou.",
    tell: {
      willTitle: "Novogent {{version}} rezolvă o problemă de securitate",
      willBody:
        "Se instalează automat când Boții tăi termină ce au de făcut, dar nu înainte de {{from}}. Cel mai târziu: {{latest}}. O poți amâna în Setări > Server.\n\n{{notes}}",
      newTitle: "A apărut Novogent {{version}}",
      newBody: "Instalează versiunea când îți convine, în Setări > Server.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} rezolvă o problemă de securitate și are nevoie de tine",
      needs: {
        hermes:
          "Are nevoie de Hermes {{hermes}} sau mai nou. O actualizare Hermes nu poate fi anulată. În Setări > Server, actualizează întâi Hermes, apoi instalează Novogent.",
        shared:
          "Alt Novogent de pe acest computer folosește același Hermes, așa că versiunea nu se instalează automat. Alege un moment potrivit și instaleaz-o din Setări > Server.",
        off: "Instalarea automată este dezactivată. Instalează versiunea din Setări > Server.",
        container:
          "Acest Novogent rulează dintr-o imagine Docker. Actualizează imaginea acolo unde o găzduiești.",
        noService: "Ca să instalezi versiunea nouă, rulează novogent update pe server.",
      },
      doneTitle: "Novogent {{version}} este instalat",
      doneBody: "A înlocuit versiunea {{from}}. Totul funcționează din nou.",
      failedTitle: "Novogent {{version}} nu s-a putut instala",
      failedBody:
        "Versiunea {{from}} rulează în continuare, iar Novogent nu mai încearcă automat. Vezi ce s-a întâmplat în Setări > Server.",
      failedAgain:
        "Versiunea {{from}} rulează în continuare. Novogent încearcă din nou automat. Vezi ce s-a întâmplat în Setări > Server.",
      quietTitle: "S-ar putea ca Novogent să nu primească actualizările",
      quietBody:
        "Acest server nu a mai primit de mult timp un anunț nou despre actualizări. Vezi motivul în Setări > Server.",
    },
  },
  hermesUpdate: {
    start: "Actualizează",
    startUntested: "Actualizează oricum",
    untested: "A apărut Hermes {{version}}, încă netestat cu acest Novogent",
    untestedAny: "A apărut un Hermes mai nou, încă netestat cu acest Novogent",
    untestedHint:
      "Versiunea testată va veni cu o actualizare Novogent. Dacă actualizezi Hermes acum, unele părți din Novogent s-ar putea să nu mai funcționeze, iar Novogent nu poate readuce Hermes la versiunea veche.",
    ahead: "Hermes {{version}} este mai nou decât versiunile cu care a fost testat acest Novogent",
    aheadFine:
      "Tot ce folosește Novogent există în continuare. Dacă s-a schimbat felul în care se comportă Hermes, aici nu se vede.",
    aheadUnknown: "Novogent nu a putut verifica dacă tot ce folosește există în continuare.",
    aheadAffected:
      "S-ar putea ca aceste părți să nu funcționeze până la actualizarea Novogent: {{parts}}. Hermes nu mai oferă ceva de care au nevoie.",
    part: {
      connection: "conexiunea cu Hermes",
      plugin: "pluginul Novogent din Hermes",
      chat: "conversațiile",
      bots: "Boții",
      groups: "grupurile",
      models: "modelele și conturile",
      connections: "conexiunile",
      passwords: "parolele și cheile",
      abilities: "abilitățile",
      tasks: "sarcinile",
      routines: "rutinele",
      memory: "memoria",
      files: "fișierele",
      messaging: "aplicațiile de mesagerie",
      computer: "computerul Boților",
      voice: "vocea",
      apps: "aplicațiile",
      settings: "setările serverului",
    },
    starting: "Se pornește actualizarea…",
    waiting: "Încă lucrează: {{names}}. Până termină, Hermes nu modifică nimic.",
    waitingAnyone:
      "Se așteaptă să se termine lucrul în curs. Până atunci, Hermes nu modifică nimic.",
    waitLeft_one:
      "Dacă lucrul mai durează peste {{count}} minut, actualizarea se oprește fără să modifice nimic.",
    waitLeft_few:
      "Dacă lucrul mai durează peste {{count}} minute, actualizarea se oprește fără să modifice nimic.",
    waitLeft_other:
      "Dacă lucrul mai durează peste {{count}} de minute, actualizarea se oprește fără să modifice nimic.",
    stopWork: "Oprește lucrul și actualizează acum",
    cancel: "Anulează actualizarea",
    cancelling: "Se anulează actualizarea…",
    updating: "Se actualizează Hermes…",
    fitting: "Hermes este actualizat. Novogent se pregătește să îl folosească…",
    steps: "Pașii făcuți de Hermes",
    passed: "Opțiunea nu mai este disponibilă.",
    restarting: "Noul Hermes este instalat. Novogent repornește ca să îl folosească…",
    restartingVersion: "Hermes {{version}} este instalat. Novogent repornește ca să îl folosească…",
    done: "Noul Hermes este gata, iar Boții tăi răspund din nou.",
    doneVersion: "Hermes {{version}} este gata, iar Boții tăi răspund din nou.",
    note: "Hermes ți-a lăsat un lucru de făcut:",
    notReached:
      "Hermes s-a actualizat, dar Novogent nu poate comunica încă cu el. Repară conexiunea ca să funcționeze din nou.",
    failed: "Actualizarea nu s-a încheiat. Dacă un Bot nu răspunde, repară conexiunea.",
    refused: "Hermes nu a pornit actualizarea.",
    lost: "Novogent nu mai știe în ce stadiu este actualizarea. Verifică din nou peste puțin timp și repară conexiunea dacă un Bot nu răspunde.",
    cancelled: "Actualizarea a fost anulată. Nu s-a schimbat nimic.",
    notInstalled:
      "Serverul acesta nu rulează dintr-o instalare pe care Novogent o poate actualiza, așa că Hermes se actualizează acolo unde a fost instalat.",
    elsewhere:
      "Acest Hermes se actualizează odată cu mediul în care rulează, de exemplu imaginea containerului, nu de aici.",
    hermesSays: "Mesaj de la Hermes",
  },
  whatsNew: {
    title: "Noutăți",
    heading: "Nou în Novogent {{version}}",
    intro: "Novogent s-a actualizat. Iată ce este nou.",
    row: "Noutăți",
    rowHint: "Ce aduce această versiune Novogent",
    done: "Am înțeles",
    open: "Deschide",
    notes: {
      makingBot: {
        title: "Urmărește cum se pregătește un Bot nou",
        body: "Cât timp Hermes configurează un Bot nou, pagina lui arată fiecare pas încheiat. Poți ieși din pagină: Botul se creează oricum.",
      },
      languageLook: {
        title: "Limba și aspectul tău, de la început",
        body: "O persoană nouă alege mai întâi limba și aspectul. La început apare limba dispozitivului sau, dacă aceasta nu există în Novogent, engleza.",
      },
      securityUpdates: {
        title: "Actualizările de securitate se instalează automat",
        body: "Novogent își instalează acum automat actualizările de securitate și îl anunță pe proprietar. Unde nu poate, de exemplu în Docker, proprietarul vede o notificare care îi spune ce are de făcut. Tot el poate dezactiva instalarea automată în Setări > Server.",
      },
      botsCall: {
        title: "Boții te pot suna",
        body: "Un Bot te poate suna în Novogent când i-ai cerut asta sau când apare ceva important. Tu alegi ce Boți te pot suna și când.",
      },
      setupInChat: {
        title: "Configurează Novogent vorbind cu un Bot",
        body: "Botul principal îl ghidează pe proprietar prin configurare, direct în conversație, iar după ce primește acordul se ocupă el de cea mai mare parte.",
      },
      designedCards: {
        title: "Carduri mai frumoase de la Boți",
        body: "Ce desenează un Bot într-un răspuns apare acum pe un card cu margini aerisite, cu fonturi și pictograme proprii. Boții pornesc de la cincisprezece designuri gata de folosit și află când textul a fost greu de citit sau a ieșit din card.",
      },
      cardsEverywhere: {
        title: "Cardurile desenate nu mai așteaptă nimic din afară",
        body: "Un card desenat de un Bot nu mai așteaptă fonturi sau stiluri de pe alt site și se vede și când deschizi Novogent la o adresă fără https.",
      },
      repliesStay: {
        title: "Răspunsurile rămân la locul lor",
        body: "Un răspuns sau o pagină deschisă din el pe tot ecranul nu se mai închide și nu mai dispare o clipă când următorul răspuns al Botului începe imediat după.",
      },
      onAMac: {
        title: "Testat pe un Mac",
        body: "Novogent a fost testat și pe un Mac cu cip Apple: aplicația desktop, serverul din fundal, actualizările și Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Pe telefon, trage în jos ca să reîncarci",
        body: "În aplicația adăugată pe ecranul principal al telefonului, trage în jos din partea de sus a unei pagini ca să o reîncarci cu cea mai nouă versiune.",
      },
      pagesAfterUpdate: {
        title: "Paginile se deschid și după o actualizare",
        body: "O pagină rămasă deschisă dinaintea unei actualizări încarcă automat versiunea nouă, în loc să se oprească la o eroare.",
      },
      memoryCap: {
        title: "Memoria funcționează cu mai multe modele",
        body: "Memoria îi cere acum fiecărui model răspunsul în forma pe care o așteaptă acesta, așa că și modele ca DeepSeek pot extrage ce este de învățat din conversații.",
      },
      notePlaces: {
        title: "Notificările se deschid unde trebuie",
        body: "Notificarea despre răspunsul unui Bot deschide conversația chiar la acel răspuns, inclusiv în aplicația adăugată pe ecranul principal al telefonului, iar cea prin care ți se cere să preiei controlul unui computer deschide direct cererea.",
      },
      memoryFormat: {
        title: "Memoria învață cu mai multe modele",
        body: "Un model de memorie care refuză formatul de răspuns cerut răspunde acum fără el, iar memoria păstrează ce învață din conversații.",
      },
      liveChat: {
        title: "Răspunsuri pe care le poți urmări",
        body: "Un răspuns apare pe măsură ce îl scrie Botul, și pe telefon. Un mesaj editat se vede imediat, iar textul din pașii unui Bot se poate copia.",
      },
      pauseAll: {
        title: "Pune totul pe pauză",
        body: "Un singur comutator oprește toți Boții: rutinele și răspunsurile noi așteaptă până când cineva reia lucrul, iar ce este deja în curs se termină.",
      },
      forYou: {
        title: "Pentru tine, ca listă",
        body: "Ce te așteaptă stă într-o singură listă, cu cele mai noi primele. Fiecare element se deschide alături, unde răspunzi și poți anula răspunsul.",
      },
      views: {
        title: "Vizualizări pentru datele unui Bot",
        body: "Boții pot refolosi o vizualizare salvată ca să arate rezultate în răspunsuri. Deschide Vizualizări ca să vezi sau să elimini vizualizările din spațiul de lucru.",
      },
      calls: {
        title: "Apeluri în care Botul te aude pe loc",
        body: "Într-un apel, Botul te aude în timp ce vorbești, răspunde în limba ta și începe să vorbească înainte ca sunetul să fie gata complet.",
      },
      planBudget: {
        title: "Cât a mai rămas din abonament",
        body: "Pentru un Bot care folosește un abonament, pagina Buget arată cât a mai rămas din el.",
      },
      restoreBackup: {
        title: "Restaurează un backup din aplicație",
        body: "Pe pagina Backupuri poți restaura spațiul de lucru dintr-un backup sau poți lăsa un Bot să o facă.",
      },
      usageHistory: {
        title: "Istoricul utilizării",
        body: "Cât au costat Boții și câte tokenuri au folosit, pe serviciu, model și Bot, în ultimele 7, 30 sau 90 de zile.",
      },
      pageLinks: {
        title: "Linkuri către pagina potrivită",
        body: "Când un Bot te trimite la o setare, linkul deschide pagina respectivă în aplicație. Dacă linkul este singur pe rând, apare ca un card.",
      },
      reviews: {
        title: "Verifică pe rând variantele unui Bot",
        body: "Aprobă, modifică printr-o notă sau omite fiecare variantă pe care un Bot te roagă să o verifici, apoi trimite-le pe toate odată.",
      },
      tasksLine: {
        title: "Sarcinile deschise ale Botului, deasupra conversației",
        body: "Un rând deasupra casetei de mesaj arată ce mai are de făcut Botul, iar de acolo poți deschide fiecare sarcină.",
      },
      learning: {
        title: "Alege cum învață un Bot",
        body: "Pe pagina de memorie a unui Bot, activează sau dezactivează învățarea pe cont propriu ori cere-i să întrebe înainte să păstreze ceva.",
      },
      filePanel: {
        title: "Fișierele se deschid lângă conversație",
        body: "Un fișier livrat de un Bot se deschide în panoul lateral, așa că îl citești fără să ieși din conversație.",
      },
    },
  },
  about: {
    title: "Despre",
    versionRow: "Versiune",
    hermes: "Hermes",
    connection: "Conexiune",
    connected: "Conectat",
    notConnected: "Neconectat",
    chats: "Unde se află conversațiile tale",
    chatsLine: "În Hermes, pe acest server.",
    license: "Licență",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Pentru uz comercial este nevoie de o licență comercială de la Novogent.",
    diagnostics: "Descarcă un fișier de diagnosticare",
    diagnosticsPreparing: "Se pregătește…",
    diagnosticsFooter:
      "Versiuni și setări pentru asistență. Despre chei apare doar dacă sunt setate sau nu. Fișierul nu conține mesaje, amintiri sau fișiere și nu se trimite nicăieri.",
    diagnosticsFailed: "Fișierul de diagnosticare nu s-a putut pregăti. Încearcă din nou.",
  },
};
