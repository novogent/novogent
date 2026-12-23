import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "da",
    no: "nu",
    cancelled: "Oprit. Pașii încheiați rămân așa cum sunt. Rulează din nou comanda ca să continui.",
    needsAnswer:
      "Lipsește răspunsul la „{{question}}”. Rulează comanda într-un terminal sau dă răspunsul ca opțiune (novogent help).",
  },
  companion: {
    title: "Conectează Hermes la un spațiu de lucru existent",
    origin:
      "Scrie adresa HTTPS a spațiului de lucru. Chiar pe server poți folosi http://127.0.0.1 cu portul serverului.",
    name: "Dă un nume instalării Hermes de pe acest computer. Folosește același nume când o reconectezi.",
    invalidName:
      "Folosește între 1 și 32 de caractere: litere mici de la a la z, cifre sau cratime. Începe cu o literă sau o cifră.",
    invalidOrigin:
      "Scrie doar adresa spațiului de lucru. O conexiune la distanță are nevoie de HTTPS.",
    secret:
      "Scrie codul de asociere de unică folosință din Setări > Server, din spațiul tău de lucru.",
    code: "Scrie codul de asociere complet.",
    restore:
      "Restaurezi pe acest computer o instalare Hermes pierdută, dintr-un backup al spațiului de lucru?",
    renewCode:
      "În Setări > Server, reînnoiește codul instalării pierdute și scrie-l aici. Codul arată despre ce spațiu de lucru este vorba.",
    backupFile: "Scrie calea completă către backupul .age al proprietarului, de pe acest computer.",
    invalidFile: "Scrie calea completă către un fișier .age existent.",
    installation: "Copiază ID-ul instalării pierdute din Setări > Server și scrie-l aici.",
    invalidInstallation: "Scrie ID-ul complet al instalării, cu tot cu cratime.",
    restoring: "Se restaurează instalarea Hermes aleasă",
    restoreFailed:
      "Nu s-a putut restaura instalarea. Verifică backupul, spațiul de lucru și ID-ul instalării. Folosește un nume nou ca să schimbi destinația.",
    incomplete:
      "Folderul conține deja date. Ca să restaurezi backupul, ia-o de la capăt cu un nume nefolosit.",
    retry:
      "Instalarea așteaptă asocierea. Deschide programul de instalare, folosește același nume și aceeași adresă a spațiului de lucru și reînnoiește codul acestei instalări în Setări > Server.",
    foreign: "Numele aparține altui spațiu de lucru. Alege unul nou.",
    busy: "Această instalare Hermes este deja în curs de asociere sau de întreținere. Așteaptă să se termine.",
    protected:
      "Folderul conține instalări Hermes separate. Elimină Novogent fără să îi ștergi datele.",
    options:
      "Conexiunea se poate întreține fără să actualizezi Hermes sau să îi ștergi datele. Renunță la --hermes și --purge.",
    missing:
      "Nu există nicio instalare asociată cu acest nume. Verifică numele sau asociază din nou Hermes.",
    incompatible:
      "Instalarea are nevoie de Hermes {{min}} sau mai nou și de clientul lui de gateway. Verifică versiunea instalată pe acest computer.",
    working:
      "Nu s-a putut confirma că Boții sunt liberi. Verifică Hermes și așteaptă să se termine munca în curs.",
    older:
      "Pachetul este mai vechi decât versiunea instalată. Folosește rollback cu același nume de instalare.",
    affected: "Modificarea afectează Boții de pe {{name}}: {{bots}}.",
    maintained: "{{name}} s-a reconectat la spațiul de lucru, cu Novogent {{version}}.",
    removed:
      "Serviciul de conectare și versiunile instalate au fost eliminate. Folderul Hermes, asocierea și spațiul de lucru au rămas neatinse.",
    maintenanceFailed:
      "Întreținerea nu a reușit. Verifică fișierele acestei instalări și conexiunea cu spațiul de lucru înainte să încerci din nou.",
    recovered:
      "S-a revenit la versiunea anterioară. Rulează din nou comanda ca să reiei modificarea.",
    recoveryFailed:
      "Recuperarea nu s-a încheiat. Verifică Hermes și conexiunea cu spațiul de lucru, apoi rulează repair cu același nume.",
    unavailable: "Acest computer nu poate rula un serviciu în fundal.",
    pairing: "Se verifică spațiul de lucru și instalarea Hermes",
    failed:
      "Nu s-a putut verifica conexiunea. Verifică adresa și cere un cod nou de la proprietarul spațiului de lucru.",
    done: "Hermes este asociat. Vezi starea verificărilor de acces în Setări > Server.",
  },
  help: {
    companion: "Conectează o instalare Hermes separată la un spațiu de lucru existent",
    usage: "Utilizare: novogent <command> [opțiuni]",
    onboard: "Instalează Novogent pe acest computer sau reia instalarea",
    doctor: "Verifică acest computer, Hermes și instalarea, fără să modifice nimic",
    repair: "Găsește din nou Hermes și repară ce împiedică Novogent să ajungă la el",
    status: "Arată instalarea și dacă răspunde",
    control: "Pornește, oprește sau repornește serverul (și tunelul lui)",
    logs: "Arată jurnalul serverului; -f îl urmărește în continuare, --tunnel îl arată pe cel al tunelului",
    update:
      "Instalează această versiune și repornește; actualizează întâi Hermes când versiunea o cere sau cu --hermes",
    updateCheck:
      "Încearcă actualizarea pe o copie a datelor și spune ce ar face; versiunea care rulează rămâne așa cum este",
    rollback: "Revine la versiunea instalată înainte de aceasta",
    connect: "Schimbă modul în care se ajunge la Novogent",
    quick: "Deschide o adresă publică temporară, fără cont Cloudflare, până la Ctrl+C",
    serve: "Rulează serverul în acest terminal (comanda folosită de serviciu)",
    uninstall: "Elimină serviciile și versiunile instalate; --purge șterge și datele",
    backup: "Face acum backup întregii instalări, la fel ca un backup programat",
    restore: "Pune un backup în locul datelor acestei instalări și cere cheia lui de recuperare",
    options: "Opțiuni:",
    home: "Folderul instalării (implicit ~/.novogent)",
    lang: "Limba acestor mesaje",
    yes: "Nu întreabă nimic și ia răspunsul implicit la fiecare întrebare",
    access: "Cum se ajunge la Novogent, fără să întrebe",
    memory: "Pregătește sau nu Honcho pentru memorie în Docker, fără să întrebe",
  },
  system: {
    title: "Acest computer",
    checking: "Se verifică acest computer",
    checked: "Computer verificat",
    lowMemory:
      "Computerul are mai puțin de 2 GB de memorie RAM. Boții pot merge încet sau se pot opri.",
    lowDisk: "Pe disc sunt liberi mai puțin de 5 GB.",
    inContainer:
      "Pare să fie un container. Într-un container, imaginea Novogent (deploy/docker) este calea mai simplă.",
  },
  node: {
    looking: "Se caută versiunea Node care rulează serverul Novogent",
    hermes: "Node {{version}} de la Hermes",
    system: "Node {{version}} de pe acest computer ({{path}})",
    installing: "Hermes își instalează Node",
    installFailed: "Hermes nu și-a putut instala Node (cod de ieșire {{code}}).",
    missing:
      "Nici Hermes, nici acest computer nu are Node {{min}} sau mai nou, iar Hermes nu l-a putut instala.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Memorie RAM: {{free}} GB liberi din {{total}} GB",
    disk: "Disc: {{free}} GB liberi",
    service: "Servicii în fundal: {{manager}}",
    serviceNone:
      "Fără manager de servicii în fundal; Novogent rulează doar cât timp este deschis un terminal",
    linger:
      "Serviciile contului {{user}} se opresc la deconectare. Ca Novogent să rămână pornit, rulează o dată: sudo loginctl enable-linger {{user}}",
    container: "Comanda rulează într-un container",
    root: "Comanda rulează ca root. Pentru Boți este mai sigur un cont obișnuit.",
    tools: "Găsite: {{tools}}",
    hermesNone: "Hermes nu există pe acest computer",
    hermesBroken: "nu rulează: {{error}}",
    hermesMethod: "instalat cu {{method}} în {{dir}}",
    hermesOld:
      "mai vechi decât {{min}}, cea mai veche versiune Hermes cu care funcționează Novogent",
    hermesNoClient: "acest Hermes nu are client de gateway pentru Node; actualizează-l",
    hermesDesktop: "Aplicația desktop Hermes este instalată: {{path}}",
    hermesContainer: "Un container Hermes rulează: {{name}}",
    homeMissing: "{{path}} nu există încă",
    home: "{{path}}",
    homeProfiles_one: "Un agent: {{names}}",
    homeProfiles_few: "{{count}} agenți: {{names}}",
    homeProfiles_other: "{{count}} de agenți: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Încă nu este ales niciun model",
    homeGatewayUp: "Gateway-ul rulează (v{{version}})",
    homeGatewayDown: "Gateway-ul nu rulează",
    homePluginOn: "Pluginul Novogent este activat ({{target}})",
    homePluginOff: "Pluginul Novogent este legat, dar dezactivat ({{target}})",
    homeBotMode: "Conține deja Boții Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Se caută Hermes",
    shared:
      "Oprit, pentru că o modificare la Hermes ar putea întrerupe munca din: {{names}}. Verifică ce instalări folosesc același Hermes înainte să îl actualizezi sau să îl repari.",
    unknown: "o instalare locală neidentificată",
    found_one: "S-a găsit o instalare Hermes",
    found_few: "S-au găsit {{count}} instalări Hermes",
    found_other: "S-au găsit {{count}} de instalări Hermes",
    oldQuestion: "Hermes {{version}} este mai vechi decât {{min}}. Cum continui?",
    update: "Actualizează acest Hermes",
    install: "Instalează un Hermes nou cu programul lui oficial de instalare",
    stop: "Oprește-te aici",
    stopHint: "Instalează tu Hermes, apoi rulează din nou",
    missingQuestion:
      "Pe acest computer nu există o instalare Hermes pe care Novogent să o poată folosi. Instalezi Hermes acum?",
    namedBroken:
      "Instalarea Hermes aleasă pentru Novogent nu rulează ({{bin}}: {{problem}}). Nu s-a modificat nimic. Repar-o sau alege alta, apoi rulează din nou.",
    namedNoClient:
      "Instalarea Hermes aleasă pentru Novogent ({{bin}}) nu are client de gateway pentru Novogent. Nu s-a modificat nimic. Actualizeaz-o sau alege alta, apoi rulează din nou.",
    stopped: "Oprit. Instalează Hermes ({{url}}), apoi rulează din nou novogent onboard.",
    stopped_app:
      "Oprit. Instalează Hermes ({{url}}), apoi instalează din nou Novogent pe acest computer.",
    updating: "Hermes se actualizează cu propriul program de actualizare",
    updateFailed: "Actualizarea Hermes s-a încheiat cu codul {{code}}.",
    installing: "Se rulează programul de instalare Hermes ({{url}})",
    installFailed: "Programul de instalare Hermes s-a încheiat cu codul {{code}}.",
    installed: "Hermes este instalat",
    notSettled:
      "Nici după instalare și actualizare nu există o instalare Hermes pe care Novogent să o poată folosi. Vezi novogent doctor.",
    notSettled_app:
      "Nici după instalare și actualizare nu există o instalare Hermes pe care Novogent să o poată folosi. Vezi în meniu Novogent de pe acest computer > Verifică acest computer.",
    preparing: "Se pregătește Hermes pentru spațiul de lucru",
    prepared: "Hermes este gata",
  },
  home: {
    title: "Foldere Hermes",
    question: "Unde vrei să stea Boții spațiului de lucru?",
    separate: "Într-un folder Hermes doar al lor (recomandat)",
    separateHint: "{{path}}; propriul tău Hermes rămâne așa cum este",
    existing: "În propriul tău Hermes",
    existingHint_one: "{{path}}; agentul de acolo devine Bot",
    existingHint_few: "{{path}}; cei {{count}} agenți de acolo devin Boți",
    existingHint_other: "{{path}}; cei {{count}} de agenți de acolo devin Boți",
    existingNew: "{{path}}, se creează acum",
    sharedGateway: "Gateway-ul propriului tău Hermes rulează; îl folosește și Novogent.",
  },
  workspace: {
    question: "Folder pentru fișierele și proiectele Boților",
    absolute:
      "Scrie o cale completă, care începe cu / sau, pe Windows, cu litera unității de disc.",
    inRepository:
      "{{repository}} este un repository git. Boții care lucrează în el l-ar trata ca pe proiectul lor.",
  },
  port: {
    invalid: "{{port}} nu este un număr de port (de la 1 la 65535).",
    moved: "Portul {{from}} este ocupat; Novogent folosește {{to}}.",
    busy: "Alt program folosește portul {{port}}.",
  },
  access: {
    question: "Cum vrei să se ajungă la Novogent?",
    addressUsed: "Alt spațiu de lucru folosește această adresă. Alege altă adresă.",
    invalidHostname: "Scrie o adresă, de exemplu novogent.example.com, fără https://.",
    local: {
      label: "Doar acest computer",
      hint: "http://localhost; accesul din altă parte îl adaugi oricând din Setări > Acces la distanță sau cu novogent connect",
      hint_app:
        "http://localhost; accesul din altă parte îl adaugi oricând din meniu, la Novogent de pe acest computer",
    },
    lan: {
      label: "Rețea locală",
      hint: "Telefoanele din aceeași rețea deschid {{address}}",
      none: "Acest computer nu are o adresă în rețeaua locală.",
      passkeys:
        "Browserele permit cheile de acces și notificările doar prin HTTPS sau pe localhost. La o adresă din rețeaua locală, conectează-te cu parola.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (recomandat pentru accesul din altă parte)",
      hint: "O adresă https fixă pe domeniul tău, fără niciun port deschis; ai nevoie de un cont Cloudflare care conține domeniul",
      hostname: "Adresa de pe domeniul tău",
      downloading: "Se descarcă cloudflared",
      downloaded: "cloudflared s-a descărcat",
      needsLogin:
        "Conectarea la Cloudflare are nevoie de un browser. Rulează novogent connect într-un terminal sau alege varianta cu token (cloudflare-token).",
      loginNote:
        "În browser se deschide o pagină Cloudflare: conectează-te, alege domeniul și aprobă. Dacă nu se deschide niciun browser, folosește linkul afișat de cloudflared.",
      loginFailed: "Conectarea la Cloudflare nu s-a încheiat.",
      downloadFailed: "Nu s-a putut descărca cloudflared.",
      creating: "Se configurează tunelul",
      tunnelFailed: "Nu s-a putut configura tunelul.",
      routing: "Se direcționează adresa către tunel",
      recordExists: "{{host}} duce deja în altă parte. Îndrepți adresa către acest tunel?",
      routeFailed: "Nu s-a putut crea înregistrarea DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel cu token",
      hint: "Creezi tunelul în tabloul de bord Cloudflare și lipești tokenul; aici nu este nevoie de browser",
      steps:
        "1. În tabloul de bord Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Adaugă un public hostname și setează-i serviciul la {{service}}\n3. Copiază tokenul din comanda de instalare afișată acolo (textul lung de după --token).",
      token: "Tokenul tunelului",
      invalid: "Nu arată ca un token de tunel.",
    },
    tailscale: {
      label: "Tailscale (rețea privată)",
      ready: "Dispozitivele tale din tailnet deschid https://{{name}}",
      stopped: "Tailscale este instalat, dar nu este conectat. Rulează întâi tailscale up.",
      missing: "Tailscale nu este instalat (tailscale.com/download).",
      serving: "Se activează adresa din tailnet",
      serveFailed:
        "tailscale serve nu a reușit. Poate fi nevoie să activezi HTTPS pentru tailnet în consola de administrare Tailscale, iar fără sudo Tailscale cere o singură dată: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Adresa IP a computerului cu proxy-ul (doar de la el acceptă Novogent informația despre cine se conectează)",
      invalidAddress: "Scrie o adresă IP, de exemplu 192.168.1.10.",
      label: "Domeniul meu și un reverse proxy",
      hint: "Caddy, nginx, Traefik sau alt proxy în fața acestui computer",
      url: "Adresa pe care o deschid oamenii",
      invalid: "Scrie o adresă completă, de exemplu https://novogent.example.com.",
      remote:
        "Proxy-ul rulează pe alt computer? Atunci Novogent ascultă în rețea, nu doar pe acest computer.",
      snippet: "Setări pentru proxy (salvate și în {{folder}})",
    },
  },
  app: {
    installing: "Se instalează Novogent",
    installed: "Novogent {{folder}} este instalat",
  },
  plugin: {
    enabling: "Se activează pluginul Novogent pentru Hermes",
    enabled: "Plugin activat",
    keptFolder: "Folderul pluginului a rămas neschimbat",
    keptFolderNote:
      "Hermes are deja propriul folder plugins/novogent, așa că a rămas neschimbat. Elimină-l și rulează din nou ca să folosești pluginul acestei versiuni.",
    reloading: "Se încarcă noul plugin în Hermes",
    reloaded_one: "Hermes rulează noul plugin pentru un Bot",
    reloaded_few: "Hermes rulează noul plugin pentru {{count}} Boți",
    reloaded_other: "Hermes rulează noul plugin pentru {{count}} de Boți",
    noGateway: "Gateway-ul Hermes nu rulează; încarcă noul plugin când pornește",
    notReloaded: "Hermes a păstrat pluginul anterior",
    reloadFailed:
      "Hermes păstrează pluginul anterior pentru {{bots}} până la repornirea gateway-ului (hermes gateway restart).",
    reloadFailed_app:
      "Hermes păstrează pluginul anterior pentru {{bots}} până la repornirea gateway-ului, de exemplu când repornești computerul.",
  },
  gateway: {
    installing: "Se configurează gateway-ul Hermes ca serviciu",
    installed: "Serviciul gateway-ului Hermes este gata",
    failed:
      "Nu s-a putut configura serviciul gateway-ului Hermes; serverul Novogent pornește gateway-ul când are nevoie de el",
    stopping: "Se oprește gateway-ul Hermes pentru Boții Novogent",
    stopped: "Gateway-ul Hermes s-a oprit",
    notStopped: "Gateway-ul Hermes nu s-a oprit; Boții lui lucrează în continuare până se închide",
    checking: "Se verifică dacă Novogent ajunge la Hermes",
    reachable: "Novogent ajunge la Hermes",
    unreachable: "Novogent nu ajunge la Hermes",
    reasonTitle: "Mesaj de la Hermes",
    repairLater:
      "Boții nu pot răspunde până când Novogent nu ajunge la Hermes. După ce rezolvi cauza de mai sus, novogent repair verifică și repară conexiunea.",
    repairLater_app:
      "Boții nu pot răspunde până când Novogent nu ajunge la Hermes. După ce rezolvi cauza de mai sus, alege în meniu Novogent de pe acest computer > Repară conexiunea cu Hermes.",
  },
  service: {
    installing: "Se configurează serviciul în fundal",
    installed: "Serviciul este gata ({{manager}})",
    starting: "Se pornește Novogent",
    started: "Novogent a pornit",
    unavailable:
      "Acest computer nu are un manager de servicii în fundal; pornește Novogent manual.",
    linger:
      "Serviciile contului {{user}} se opresc la deconectare. Ca Novogent să rămână pornit, rulează o dată: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent rulează și după ce te deconectezi",
    runYourself: "Pornește Novogent cu",
  },
  health: {
    waiting: "Se așteaptă răspunsul serverului",
    up: "Serverul răspunde (v{{version}})",
    timeout: "Serverul nu a răspuns în 90 de secunde",
    failed: "Novogent nu a pornit.",
    logsTitle: "Vezi cauza cu",
  },
  done: {
    title: "Novogent este gata",
    open: "Deschide {{url}}",
    addresses: "Răspunde și la:",
    ownerLink:
      "Creează contul de proprietar al spațiului de lucru la acest link, care conține codul de configurare:",
    ownerCode: "Codul de configurare, dacă scrii tu adresa: {{code}}",
    model:
      "Apoi aplicația cere un cont pentru model, iar primul Bot te așteaptă în conversația lui.",
    connectLater: "Ca să îl deschizi de pe telefon sau din altă parte: novogent connect",
    outro: "Gata.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} este deja instalat în {{home}}. Rularea aceasta păstrează datele spațiului de lucru și modifică doar ce alegi.",
    applying: "Se instalează",
    stopped: "Instalarea s-a oprit.",
  },
  doctor: {
    title: "Verificare Novogent",
    noInstall: "Novogent nu este încă instalat în {{home}} (novogent onboard).",
    noInstall_app: "Novogent nu este încă instalat în {{home}}.",
    done: "Verificarea s-a încheiat; nu s-a modificat nimic.",
  },
  status: {
    title: "Instalare",
    version: "Versiunea {{version}} ({{root}})",
    address: "Adresă: {{url}}",
    access: "Acces prin: {{kind}}",
    workspace: "Folder de lucru: {{path}}",
    hermes: "Hermes: {{bin}}, folder {{home}}",
    server: "Serviciul serverului: {{state}}",
    tunnel: "Serviciul tunelului: {{state}}",
    noService: "Fără serviciu în fundal; pornit manual",
    up: "Răspunde (v{{version}})",
    down: "Nu răspunde",
    ownerLink: "Crearea contului de proprietar (până la primul cont): {{link}}",
    memory: "Memorie (Honcho): {{url}}, {{state}}",
    memoryUp: "rulează",
    memoryDown: "oprit",
    memoryUnknown: "Docker nu răspunde",
    kinds: {
      local: "doar acest computer",
      lan: "rețea locală",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel cu token",
      tailscale: "Tailscale",
      proxy: "domeniu propriu și reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent nu este instalat în {{home}} (novogent onboard).",
    notInstalled_app: "Novogent nu este instalat în {{home}}.",
    noService: "Această instalare nu are serviciu în fundal; pornește-o cu novogent serve.",
    noService_app:
      "Această instalare rulează fără serviciu în fundal, așa că aplicația nu o poate porni sau opri.",
    started: "Pornit",
    stopped: "Oprit",
    restarted: "Repornit",
    restartYourself:
      "Repornește comanda novogent serve care rulează, ca să folosești versiunea nouă.",
    restartYourself_app: "Repornește Novogent acolo unde rulează, ca să folosești versiunea nouă.",
  },
  memory: {
    ask: "Configurezi memoria pe acest computer? Novogent descarcă acum Honcho, serviciul de memorie, în Docker și îl pornește după ce alegi în aplicație modelele pentru memorie.",
    preparing: "Se descarcă Honcho pentru memorie (prima dată durează câteva minute)",
    prepared: "Honcho pentru memorie s-a descărcat",
    turnOn:
      "Ca să activezi memoria, alege modelele ei în aplicație, în Setări > Memorie, apoi apasă Configurează memoria.",
    elsewhere:
      "Memoria funcționează cu Honcho. Pe Linux și macOS, Novogent îl configurează automat. Aici, conectează în aplicație un Honcho pe care îl rulezi tu, în Setări > Memorie.",
    docker: {
      missing:
        "Memoria funcționează cu Honcho în Docker, care nu există pe acest computer. Instalează Docker cu Compose, apoi configurează memoria în aplicație, în Setări > Memorie.",
      stopped:
        "Memoria funcționează cu Honcho în Docker, care nu rulează. Pornește Docker, apoi configurează memoria în aplicație, în Setări > Memorie.",
      denied:
        "Memoria funcționează cu Honcho în Docker, care refuză acest cont. Adaugă contul în grupul docker, apoi configurează memoria în aplicație, în Setări > Memorie.",
    },
    problems: {
      unsupported: "Novogent configurează automat Honcho pentru memorie doar pe Linux și macOS.",
      noDocker: "Lipsește Docker cu Compose.",
      dockerStopped: "Docker nu rulează.",
      dockerDenied: "Docker refuză acest cont.",
      portsBusy: "Alt program ocupă porturile de care are nevoie Honcho pentru memorie.",
      download:
        "Nu s-a putut descărca Honcho pentru memorie. Încearcă din nou din aplicație, în Setări > Memorie.",
      start: "Honcho pentru memorie nu a pornit.",
      timeout: "Honcho pentru memorie nu a răspuns la timp.",
      database: "Baza de date a memoriei nu s-a putut citi sau scrie.",
    },
    failed:
      "Nu s-a putut pregăti Honcho pentru memorie. Încearcă din nou din aplicație, în Setări > Memorie.",
    updating: "Se actualizează Honcho pentru memorie",
    updated: "Honcho pentru memorie este actualizat",
    updateFailed: "Honcho pentru memorie nu s-a actualizat",
    updateFailedNote:
      "Honcho pentru memorie rulează în continuare cu versiunea anterioară. Verifică dacă Docker rulează, apoi actualizează din nou.",
  },
  update: {
    title: "Se actualizează Novogent",
    done: "Actualizat.",
    same: "Novogent {{version}} rulează deja acest build.",
    older:
      "Pachetul conține versiunea {{version}}, mai veche decât cea instalată, {{installed}}. Revino la o versiune anterioară cu novogent rollback.",
    older_app:
      "Aplicația conține versiunea {{version}}, mai veche decât cea instalată, {{installed}}. Ca să revii la o versiune anterioară, alege în meniu Novogent de pe acest computer > Revino la versiunea anterioară.",
    busy: "Un backup sau o restaurare este în curs. Actualizează după ce se termină.",
    checkTitle: "Se verifică actualizarea la Novogent {{version}}",
    checkInstalled: "Pachetele versiunii noi se pot instala",
    checkBefore: "Înainte să actualizezi",
    checkOneWay:
      "Actualizarea dă Boților identități noi, iar după ce se încheie cu bine, novogent rollback nu o mai poate anula. Fă întâi o copie a discului acestui computer.",
    checkHermes:
      "Actualizarea aduce și Hermes la cea mai nouă versiune, iar acest pas nu poate fi anulat.",
    checkUntried:
      "Verificarea nu poate încerca și pornirea versiunii noi. Dacă aceasta nu pornește, actualizarea revine la versiunea de acum.",
    checkDone:
      "Actualizarea merge fără probleme pe o copie a datelor tale. Nu s-a modificat nimic: Novogent {{version}} a rulat în continuare. Ca să o instalezi, rulează novogent update.",
    checkFailed:
      "Actualizarea s-ar opri aici. Nu s-a modificat nimic: Novogent {{version}} a rulat în continuare.",
    diskFilled:
      "Discul s-a umplut în timp ce se salva baza de date a memoriei. Eliberează spațiu, apoi actualizează din nou.",
    noRoom: "Actualizarea are nevoie de {{needed}} liberi pe acest disc, iar acum sunt {{free}}.",
    hermesNeeded:
      "Această versiune are nevoie de Hermes {{min}} sau mai nou, iar acum este instalat {{version}}. Hermes se actualizează după ce versiunea nouă este încercată pe o copie a datelor tale.",
    hermesOld:
      "Hermes este tot la {{version}}, iar această versiune Novogent are nevoie de {{min}} sau mai nou. Novogent nu s-a modificat. Actualizează Hermes, apoi din nou Novogent.",
    hermesUntested:
      "Această versiune Novogent nu a fost încă testată cu Hermes {{version}}; cea mai nouă versiune testată este {{tested}}. În Setări > Server vezi dacă este afectată vreo parte din Novogent.",
    stopping: "Se oprește serverul",
    stopped: "Serverul s-a oprit",
    saving: "Se salvează baza de date așa cum este",
    saved: "Baza de date s-a salvat în {{file}}",
    savingMemory: "Se salvează baza de date a memoriei",
    memorySaved: "Baza de date a memoriei s-a salvat în {{file}}",
    memoryNotSaved:
      "Nu s-a putut salva baza de date a memoriei, așa că de data aceasta memoria rămâne la versiunea actuală.",
    memoryKept:
      "Memoria rămâne la versiunea actuală, pentru că baza ei de date nu s-a putut salva înainte.",
    trying: "Se încearcă pe o copie modificările aduse bazei de date de versiunea nouă",
    tried_one: "O modificare a bazei de date se aplică fără probleme",
    tried_few: "{{count}} modificări ale bazei de date se aplică fără probleme",
    tried_other: "{{count}} de modificări ale bazei de date se aplică fără probleme",
    noChanges: "Această versiune nu modifică nimic în baza de date",
    transferring: "Se verifică identitatea Boților și datele spațiului de lucru",
    transferred: "Datele spațiului de lucru și legăturile Boților sunt verificate",
    incompatible:
      "Acest build nu poate deschide toate spațiile de lucru. Alege unul care le acceptă.",
    protected:
      "Instalarea conține și alte spații de lucru. Dezinstalează fără să le ștergi datele.",
    savedTransfer:
      "Există deja o bază de date anterioară pentru acest build. Fișierele ei de recuperare s-au păstrat.",
    uncertain:
      "Unele înregistrări nu s-au putut verifica. Folosește instalarea Hermes, istoricul Boților și folderul de lucru originale.",
    unverified: {
      home: "{{subject}} nu este ce avea instalarea la configurare. Pune la loc folderul Hermes, linkul pluginului și folderul de lucru originale, apoi actualizează din nou.",
      renamed:
        "Botul {{subject}} a avut înainte alt nume, așa că înregistrările lui mai vechi nu se pot deosebi de ale altui Bot.",
      older:
        "{{subject}} este mai vechi decât Botul cu acest nume, așa că poate aparține unuia anterior. Și un folder Hermes copiat sau restaurat pare mai nou decât înregistrările lui.",
      history:
        "Acțiunile înregistrate pentru Botul {{subject}} sunt în istoricul altui Bot, așa că pot fi ale aceluia.",
      folder:
        "{{subject}} este un link. Pune acolo folderul propriu-zis, apoi actualizează din nou.",
      database: "Baza de date nu a fost scrisă de o versiune publicată ({{subject}}).",
      record: "Nu s-a putut citi această înregistrare: {{subject}}.",
      changed: "{{subject}} s-a modificat în timpul actualizării. Actualizează din nou.",
    },
    deletedBots: "Datele și fișierele Boților șterși s-au păstrat sub identitatea lor: {{names}}.",
    severalPeople:
      "Fiecare persoană are acum propriile conversații. Primul proprietar păstrează conversațiile de până acum, iar toate celelalte conturi pot vorbi cu orice Bot și îi pot da de lucru. Poți schimba asta în Setări > Persoane.",
    unclaimed_one:
      "Nu se știe cine a creat o rutină sau un card, așa că deocamdată doar citește. Deschide rutina sau cardul și salvează ca să lucreze în numele tău.",
    unclaimed_few:
      "Nu se știe cine a creat {{count}} rutine și carduri, așa că deocamdată doar citesc. Deschide-le și salvează-le pe rând ca să lucreze în numele tău.",
    unclaimed_other:
      "Nu se știe cine a creat {{count}} de rutine și carduri, așa că deocamdată doar citesc. Deschide-le și salvează-le pe rând ca să lucreze în numele tău.",
    trialFailed: "Modificările bazei de date din versiunea nouă nu au reușit pe copie",
    stoppedBy: "Ce a oprit actualizarea",
    unchanged:
      "Nu s-a modificat nimic: Novogent {{version}} rulează din nou, cu datele neschimbate.",
    stillDown:
      "Nu s-a modificat nimic, dar Novogent {{version}} nu a răspuns după repornire. Vezi cauza cu novogent logs.",
    stillDown_app:
      "Nu s-a modificat nimic, dar Novogent {{version}} nu a răspuns după repornire. Vezi cauza în meniu, la Novogent de pe acest computer > Jurnalul serverului.",
    waiting: "Se așteaptă răspunsul de la Novogent {{version}}",
    noAnswer: "Novogent {{version}} nu a răspuns",
    didNotStart: "Novogent {{version}} nu a pornit.",
    serverOutput: "Ultimele mesaje ale serverului:",
    reverting: "Se revine la {{version}}, cu baza de date dinainte de actualizare",
    reverted:
      "Novogent {{version}} rulează din nou, cu datele dinainte de actualizare. Actualizarea nu s-a aplicat.",
    revertFailed:
      "Nici Novogent {{version}} nu a pornit. Baza de date dinainte de actualizare este în {{file}}. Vezi cauza cu novogent logs.",
    revertFailed_app:
      "Nici Novogent {{version}} nu a pornit. Baza de date dinainte de actualizare este în {{file}}. Vezi cauza în meniu, la Novogent de pe acest computer > Jurnalul serverului.",
    cannotRevert: "Nu există o versiune anterioară la care să revii. Vezi cauza cu novogent logs.",
    cannotRevert_app:
      "Nu există o versiune anterioară la care să revii. Vezi cauza în meniu, la Novogent de pe acest computer > Jurnalul serverului.",
  },
  connect: {
    title: "Cum se ajunge la Novogent",
    address: "Adresa nouă",
    done: "Novogent se deschide acum la {{url}}.",
  },
  quick: {
    starting: "Se deschide o adresă temporară",
    ready: "Adresă temporară (până la Ctrl+C)",
    temporary:
      "Oricine are această adresă ajunge la pagina de conectare. Se schimbă la fiecare rulare; pentru una fixă, folosește novogent connect.",
    closed: "Adresa temporară s-a închis.",
  },
  backup: {
    title: "Se face backup pentru Novogent",
    off: "Backupurile nu au încă o cheie de recuperare. Activează-le în aplicație, în Setări > Backupuri; cheia se afișează o singură dată.",
    steps: {
      hermes:
        "Se face backup pentru Hermes: toți Boții, cu conversațiile, memoria, competențele, rutinele și conturile conectate",
      database: "Se face backup pentru baza de date și secretele Novogent",
      memory: "Se face backup pentru baza de date a memoriei",
      archive: "Se criptează backupul cu cheia de recuperare, inclusiv folderul de lucru",
      folder: "Se copiază în folderul de backup",
      s3: "Se încarcă în spațiul de stocare",
    },
    problems: {
      off: "Backupurile nu au încă o cheie de recuperare.",
      notInstalled: "Novogent nu este instalat aici.",
      busy: "Alt backup sau o restaurare este deja în curs.",
      hermes: "Hermes nu și-a putut face backup.",
      database: "Nu s-a putut citi baza de date Novogent.",
      archive: "Nu s-a putut scrie fișierul de backup. Verifică spațiul liber pe disc.",
    },
    done: "Backup făcut: {{file}} ({{size}})",
    missingMachines:
      "Din acest backup lipsesc datele uneia sau mai multor instalări Hermes. Verifică-le conexiunile în Setări > Server și fă backup din nou.",
    missingMemory: "Baza de date a memoriei nu este în acest backup: Honcho nu rula.",
    missingHermesFiles:
      "Hermes a lăsat pe dinafară câteva fișiere din partea lui; restul este în backup.",
    folderFailed: "Copierea în folderul de backup nu a reușit.",
    s3Failed: "Încărcarea în spațiul de stocare nu a reușit.",
  },
  restore: {
    title: "Se restaurează un backup",
    noFile: "Nu există niciun fișier la {{file}}.",
    askKey: "Cheia de recuperare a backupului",
    notAKey: "O cheie de recuperare începe cu AGE-SECRET-KEY-PQ-1.",
    fetching: "Se descarcă backupul din spațiul de stocare",
    opening: "Se deschide backupul",
    opened: "S-a deschis backupul. Data lui: {{date}}",
    wrongKey: "Această cheie de recuperare nu deschide backupul.",
    notABackup: "Fișierul nu este un backup Novogent sau este deteriorat.",
    summaryTitle: "În backup",
    summary: "Data: {{date}}. Făcut de Novogent {{novogent}}, cu Hermes {{hermes}}.",
    summaryMemory: "Conține baza de date a memoriei.",
    summaryNoMemory: "Nu conține baza de date a memoriei.",
    undoPoint: "Se face întâi backup acestei instalări, ca restaurarea să poată fi anulată",
    undoPointMade: "Backupul acestei instalări este în {{file}}",
    stopping: "Se opresc Novogent și Boții",
    steps: {
      hermes: "Se restaurează Hermes: toți Boții, cu conversațiile, memoria și conturile conectate",
      database: "Se restaurează baza de date și secretul Novogent",
      workspace: "Se restaurează folderul de lucru",
      memory: "Se restaurează baza de date a memoriei și se pornește Honcho",
    },
    hermesNote: "Hermes a lăsat pe dinafară câteva fișiere:",
    hermesRefused:
      "Hermes a refuzat backupul și nu a restaurat nimic. Instalarea a rămas neschimbată.",
    unchanged: "Novogent rulează din nou, ca înainte.",
    startYourself: "Pornește din nou Novogent: instalarea nu are un serviciu care să îl pornească.",
    workspaceAside: "Folderul de lucru care era aici este acum {{folder}}.",
    memoryFailed:
      "Nu s-a putut restaura Honcho pentru memorie: {{problem}} Boții nu ajung la memorie până când nu rulează din nou.",
    done: "Restaurat. Ca să anulezi, restaurează {{file}} cu aceeași cheie de recuperare.",
    failed: "Restaurarea s-a oprit înainte să se termine.",
    undo: "O parte din backup este deja pusă la loc. Ca să revii, restaurează {{file}} cu aceeași cheie de recuperare.",
  },
  rollback: {
    incompatible:
      "Această versiune nu poate citi ID-urile Boților din spațiul de lucru. Restaurează versiunea anterioară împreună cu baza ei de date și folderele ei de lucru.",
    none: "Nu există o versiune anterioară la care să revii.",
    done: "Ai revenit la {{folder}}.",
  },
  repair: {
    title: "Se repară conexiunea dintre Novogent și Hermes",
    noVersion:
      "Instalarea nu are nicio versiune care să poată fi reparată; rulează novogent onboard ca să o instalezi din nou.",
    noVersion_app:
      "Instalarea nu are nicio versiune care să poată fi reparată. Instaleaz-o din nou din meniu, cu Novogent de pe acest computer > Reia instalarea.",
    moved: "Novogent rulează acum Hermes din {{to}} (înainte din {{from}})",
    gateway: "Se actualizează serviciul gateway-ului Hermes",
    gatewayStarted: "Serviciul gateway-ului Hermes este actualizat și rulează",
    gatewayFailed: "Serviciul gateway-ului Hermes nu a pornit",
    noGatewayService:
      "Acest folder Hermes nu are serviciu pentru gateway; gateway-ul este pornit de serverul Novogent",
    done: "Reparat: Novogent ajunge la Hermes.",
    notDone: "Novogent tot nu ajunge la Hermes; mesajul de la Hermes de mai sus arată cauza.",
    stopped: "Repararea s-a oprit.",
  },
  uninstall: {
    purgeQuestion:
      "Ștergi {{home}}, cu baza de date a spațiului de lucru, secretul lui și folderul Hermes folosit de Novogent? Acțiunea nu poate fi anulată.",
    keptData:
      "Eliminat. Datele spațiului de lucru rămân în {{home}}; novogent onboard le găsește din nou.",
    keptData_app:
      "Eliminat. Datele spațiului de lucru rămân în {{home}}; le regăsești dacă instalezi din nou Novogent pe acest computer.",
    purged: "Eliminat, împreună cu toate datele.",
  },
};
