import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "sì",
    no: "no",
    cancelled:
      "Operazione interrotta. I passaggi già completati restano validi: esegui di nuovo il comando per continuare.",
    needsAnswer:
      "Manca la risposta a “{{question}}”. Esegui il comando in un terminale oppure passa la risposta come opzione (novogent help).",
  },
  companion: {
    title: "Collega Hermes a uno spazio di lavoro esistente",
    origin:
      "Inserisci l’indirizzo HTTPS dello spazio di lavoro. Sul server stesso puoi usare http://127.0.0.1 con la porta del server.",
    name: "Dai un nome all’installazione di Hermes su questo computer. Per ricollegarla in futuro, usa lo stesso nome.",
    invalidName:
      "Usa da 1 a 32 caratteri tra lettere minuscole dalla a alla z, cifre e trattini. Inizia con una lettera o una cifra.",
    invalidOrigin:
      "Inserisci solo l’indirizzo dello spazio di lavoro. Per una connessione remota serve HTTPS.",
    secret:
      "Inserisci il codice di abbinamento monouso che trovi nel tuo spazio di lavoro in Impostazioni > Server.",
    code: "Inserisci il codice di abbinamento completo.",
    restore:
      "Vuoi ripristinare su questo computer un’installazione di Hermes perduta, partendo da un backup dello spazio di lavoro?",
    renewCode:
      "In Impostazioni > Server rinnova il codice dell’installazione perduta e inseriscilo qui. Il codice identifica lo spazio di lavoro.",
    backupFile:
      "Inserisci il percorso completo del backup .age del proprietario su questo computer.",
    invalidFile: "Inserisci il percorso completo di un file .age esistente.",
    installation:
      "Copia l’ID dell’installazione perduta da Impostazioni > Server e inseriscilo qui.",
    invalidInstallation: "Inserisci l’ID completo dell’installazione, trattini compresi.",
    restoring: "Ripristino dell’installazione di Hermes scelta",
    restoreFailed:
      "Impossibile ripristinare questa installazione. Controlla il backup, lo spazio di lavoro e l’ID dell’installazione. Per ripristinarne un’altra, usa un nome nuovo.",
    incomplete:
      "Questa cartella contiene già dei dati. Per ripristinare il backup, ricomincia con un nome mai usato.",
    retry:
      "Questa installazione aspetta l’abbinamento. Apri il programma di installazione, usa lo stesso nome e lo stesso indirizzo dello spazio di lavoro e rinnova il codice di questa installazione in Impostazioni > Server.",
    foreign: "Questo nome appartiene a un altro spazio di lavoro. Scegline uno nuovo.",
    busy: "È già in corso l’abbinamento o la manutenzione di questa installazione di Hermes. Aspetta che finisca.",
    protected:
      "Questa cartella contiene altre installazioni di Hermes. Rimuovi Novogent senza eliminarne i dati.",
    options:
      "La manutenzione di questa connessione non richiede di aggiornare Hermes né di eliminarne i dati. Togli --hermes e --purge.",
    missing:
      "Nessuna installazione abbinata con questo nome. Controlla il nome o abbina di nuovo Hermes.",
    incompatible:
      "Questa installazione richiede Hermes {{min}} o successivo e il suo client per il gateway. Controlla la versione installata su questo computer.",
    working:
      "Impossibile confermare che i Bot siano fermi. Controlla Hermes e aspetta che finisca il lavoro in corso.",
    older:
      "Questo pacchetto è meno recente della versione installata. Usa rollback con lo stesso nome dell’installazione.",
    affected: "Bot interessati da questa modifica su {{name}}: {{bots}}.",
    maintained:
      "Connessione di {{name}} allo spazio di lavoro ripristinata, con Novogent {{version}}.",
    removed:
      "Servizio di connessione e versioni installate rimossi. La cartella di Hermes, l’abbinamento e lo spazio di lavoro sono intatti.",
    maintenanceFailed:
      "Manutenzione non riuscita. Prima di riprovare, controlla i file di questa installazione e la connessione allo spazio di lavoro.",
    recovered:
      "Versione precedente ripristinata. Per ritentare la modifica, esegui di nuovo il comando.",
    recoveryFailed:
      "Recupero non completato. Controlla Hermes e la connessione allo spazio di lavoro, poi esegui repair con lo stesso nome.",
    unavailable: "Questo computer non può eseguire servizi in background.",
    pairing: "Controllo dello spazio di lavoro e dell’installazione di Hermes",
    failed:
      "Impossibile verificare la connessione. Controlla l’indirizzo e chiedi un nuovo codice al proprietario dello spazio di lavoro.",
    done: "Hermes è abbinato. In Impostazioni > Server trovi lo stato dei controlli di accesso.",
  },
  help: {
    companion: "Collega un’installazione separata di Hermes a uno spazio di lavoro esistente",
    usage: "Uso: novogent <command> [opzioni]",
    onboard: "Installa Novogent su questo computer o ripete l’installazione",
    doctor: "Controlla il computer, Hermes e l’installazione senza cambiare nulla",
    repair: "Ritrova Hermes e risolve ciò che impedisce a Novogent di raggiungerlo",
    status: "Mostra l’installazione e se risponde",
    control: "Avvia, arresta o riavvia il server (e il suo tunnel)",
    logs: "Mostra l’output del server; -f continua a seguirlo, --tunnel mostra quello del tunnel",
    update:
      "Installa questa versione e riavvia; aggiorna prima Hermes se questa versione lo richiede o con --hermes",
    updateCheck:
      "Prova l’aggiornamento su una copia dei dati e dice cosa farebbe; la versione in esecuzione resta com’è",
    rollback: "Torna alla versione installata prima di questa",
    connect: "Cambia il modo in cui le persone raggiungono Novogent",
    quick: "Apre un indirizzo pubblico temporaneo senza account Cloudflare, fino a Ctrl+C",
    serve: "Esegue il server in questo terminale (è il comando usato dal servizio)",
    uninstall: "Rimuove i servizi e le versioni installate; --purge elimina anche i dati",
    backup: "Esegue subito il backup dell’intera installazione, come quello programmato",
    restore:
      "Sostituisce i dati di questa installazione con un backup; chiede la chiave di recupero",
    options: "Opzioni:",
    home: "La cartella dell’installazione (predefinita: ~/.novogent)",
    lang: "La lingua di questi messaggi",
    yes: "Non chiede nulla e usa le risposte predefinite",
    access: "Come si raggiunge Novogent, senza chiederlo",
    memory: "Prepara o meno Honcho in Docker per la memoria, senza chiederlo",
  },
  system: {
    title: "Questo computer",
    checking: "Controllo di questo computer",
    checked: "Computer controllato",
    lowMemory: "Questo computer ha meno di 2 GB di RAM. I Bot potrebbero essere lenti o fermarsi.",
    lowDisk: "Restano meno di 5 GB liberi su disco.",
    inContainer:
      "Questo sembra un container. In tal caso è più semplice usare l’immagine di Novogent (deploy/docker).",
  },
  node: {
    looking: "Ricerca del Node che eseguirà il server di Novogent",
    hermes: "Node {{version}} di Hermes",
    system: "Node {{version}} di questo computer ({{path}})",
    installing: "Installazione di Node tramite Hermes",
    installFailed: "Hermes non è riuscito a installare il suo Node (codice di uscita {{code}}).",
    missing:
      "Né Hermes né questo computer hanno Node {{min}} o successivo, e Hermes non è riuscito a installarlo.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "RAM: {{free}} GB liberi su {{total}} GB",
    disk: "Disco: {{free}} GB liberi",
    service: "Servizi in background: {{manager}}",
    serviceNone:
      "Nessun gestore di servizi in background: Novogent resta attivo solo finché un terminale lo tiene aperto",
    linger:
      "I servizi dell’account {{user}} si fermano alla chiusura della sessione. Per tenere attivo Novogent, esegui una volta: sudo loginctl enable-linger {{user}}",
    container: "In esecuzione dentro un container",
    root: "In esecuzione come root. Per i Bot è più sicuro un normale account utente.",
    tools: "Trovati: {{tools}}",
    hermesNone: "Hermes non è presente su questo computer",
    hermesBroken: "non si avvia: {{error}}",
    hermesMethod: "installato con {{method}} in {{dir}}",
    hermesOld: "meno recente della {{min}}, la prima versione di Hermes compatibile con Novogent",
    hermesNoClient: "questo Hermes non ha il client per il gateway in Node: aggiornalo",
    hermesDesktop: "L’app desktop di Hermes è installata: {{path}}",
    hermesContainer: "C’è un container di Hermes in esecuzione: {{name}}",
    homeMissing: "{{path}} non esiste ancora",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agente: {{names}}",
    homeProfiles_many: "{{count}} di agenti: {{names}}",
    homeProfiles_other: "{{count}} agenti: {{names}}",
    homeModel: "Modello: {{model}} ({{provider}})",
    homeNoModel: "Nessun modello ancora scelto",
    homeGatewayUp: "Gateway in esecuzione (v{{version}})",
    homeGatewayDown: "Gateway non in esecuzione",
    homePluginOn: "Il plugin di Novogent è attivo ({{target}})",
    homePluginOff: "Il plugin di Novogent è collegato ma non attivo ({{target}})",
    homeBotMode: "Contiene già i Bot di Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Ricerca di Hermes",
    shared:
      "Operazione interrotta: modificare Hermes potrebbe fermare il lavoro in corso su {{names}}. Prima di aggiornarlo o ripararlo, controlla quali installazioni condividono Hermes.",
    unknown: "un’installazione locale non identificata",
    found_one: "Trovata {{count}} installazione di Hermes",
    found_many: "Trovate {{count}} di installazioni di Hermes",
    found_other: "Trovate {{count}} installazioni di Hermes",
    oldQuestion: "Hermes {{version}} è meno recente della versione {{min}}. Cosa vuoi fare?",
    update: "Aggiorna questo Hermes",
    install: "Installa un nuovo Hermes con il suo programma di installazione ufficiale",
    stop: "Fermati qui",
    stopHint: "Installa Hermes per conto tuo, poi esegui di nuovo questo comando",
    missingQuestion:
      "Su questo computer non c’è un Hermes che Novogent possa usare. Vuoi installarlo ora?",
    namedBroken:
      "L’Hermes scelto per Novogent non si avvia ({{bin}}: {{problem}}). Non è cambiato nulla. Riparalo o scegline un altro, poi riprova.",
    namedNoClient:
      "L’Hermes scelto per Novogent ({{bin}}) non ha il client per il gateway che serve a Novogent. Non è cambiato nulla. Aggiornalo o scegline un altro, poi riprova.",
    stopped:
      "Installazione interrotta. Installa Hermes ({{url}}), poi esegui di nuovo novogent onboard.",
    stopped_app:
      "Installazione interrotta. Installa Hermes ({{url}}), poi installa di nuovo Novogent su questo computer.",
    updating: "Aggiornamento di Hermes con il suo programma di aggiornamento",
    updateFailed: "L’aggiornamento di Hermes è terminato con il codice {{code}}.",
    installing: "Esecuzione del programma di installazione di Hermes ({{url}})",
    installFailed: "Il programma di installazione di Hermes è terminato con il codice {{code}}.",
    installed: "Hermes installato",
    notSettled:
      "Anche dopo l’installazione e l’aggiornamento non c’è un Hermes che Novogent possa usare. Prova novogent doctor.",
    notSettled_app:
      "Anche dopo l’installazione e l’aggiornamento non c’è un Hermes che Novogent possa usare. Nel menu scegli Novogent su questo computer > Controlla questo computer.",
    preparing: "Preparazione di Hermes per lo spazio di lavoro",
    prepared: "Hermes pronto",
  },
  home: {
    title: "Cartelle di Hermes",
    question: "Dove vuoi tenere i Bot dello spazio di lavoro?",
    separate: "In una cartella di Hermes tutta loro (consigliato)",
    separateHint: "{{path}}; il tuo Hermes resta com’è",
    existing: "Nel tuo Hermes",
    existingHint_one: "{{path}}; il suo agente diventa un Bot",
    existingHint_many: "{{path}}; i suoi {{count}} di agenti diventano Bot",
    existingHint_other: "{{path}}; i suoi {{count}} agenti diventano Bot",
    existingNew: "{{path}}, da creare ora",
    sharedGateway: "Il gateway del tuo Hermes è in esecuzione: lo userà anche Novogent.",
  },
  workspace: {
    question: "Cartella per i file e i progetti dei Bot",
    absolute:
      "Indica un percorso completo, che inizi con / o, su Windows, con la lettera di un’unità.",
    inRepository:
      "{{repository}} è un repository git. I Bot che ci lavorano dentro lo prenderebbero per il loro progetto.",
  },
  port: {
    invalid: "{{port}} non è un numero di porta (da 1 a 65535).",
    moved: "La porta {{from}} è occupata: Novogent usa la {{to}}.",
    busy: "Un altro programma sta usando la porta {{port}}.",
  },
  access: {
    question: "Come si raggiungerà Novogent?",
    addressUsed: "Un altro spazio di lavoro usa questo indirizzo. Scegli un altro nome host.",
    invalidHostname: "Indica un nome host come novogent.example.com, senza https://.",
    local: {
      label: "Solo da questo computer",
      hint: "http://localhost; per l’accesso da fuori c’è sempre Impostazioni > Accesso remoto, oppure novogent connect",
      hint_app:
        "http://localhost; puoi aggiungere l’accesso da fuori quando vuoi, nel menu Novogent su questo computer",
    },
    lan: {
      label: "Rete locale",
      hint: "I telefoni sulla stessa rete aprono {{address}}",
      none: "Questo computer non ha un indirizzo di rete locale.",
      passkeys:
        "I browser consentono passkey e notifiche solo con HTTPS o su localhost. Con un indirizzo di rete locale si accede con la password.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (consigliato per l’accesso da fuori)",
      hint: "Un indirizzo https fisso sul tuo dominio, senza porte aperte; serve un account Cloudflare che gestisca il dominio",
      hostname: "Indirizzo sul tuo dominio",
      downloading: "Download di cloudflared",
      downloaded: "cloudflared scaricato",
      needsLogin:
        "Per accedere a Cloudflare serve un browser. Esegui novogent connect in un terminale oppure scegli l’opzione con il token (cloudflare-token).",
      loginNote:
        "Nel browser si apre una pagina di Cloudflare: accedi, scegli il dominio e approva. Se non si apre nulla, usa il link mostrato da cloudflared.",
      loginFailed: "Accesso a Cloudflare non completato.",
      downloadFailed: "Impossibile scaricare cloudflared.",
      creating: "Configurazione del tunnel",
      tunnelFailed: "Impossibile configurare il tunnel.",
      routing: "Collegamento dell’indirizzo al tunnel",
      recordExists: "{{host}} punta già altrove. Vuoi farlo puntare a questo tunnel?",
      routeFailed: "Impossibile creare il record DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel con un token",
      hint: "Crea il tunnel nella dashboard di Cloudflare e incolla il token; qui non serve un browser",
      steps:
        "1. Nella dashboard di Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Aggiungi un public hostname e imposta come servizio {{service}}\n3. Copia il token dal comando di installazione mostrato lì (il testo lungo dopo --token).",
      token: "Token del tunnel",
      invalid: "Non sembra il token di un tunnel.",
    },
    tailscale: {
      label: "Tailscale (rete privata)",
      ready: "I dispositivi della tua tailnet aprono https://{{name}}",
      stopped: "Tailscale è installato ma non è collegato. Esegui prima tailscale up.",
      missing: "Tailscale non è installato (tailscale.com/download).",
      serving: "Attivazione dell’indirizzo nella tailnet",
      serveFailed:
        "tailscale serve non è riuscito. Forse devi attivare HTTPS per la tailnet nella console di amministrazione di Tailscale. Per usarlo senza sudo, esegui una volta: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "L’indirizzo IP del computer che fa da proxy (Novogent si fida solo di questo indirizzo per sapere chi si collega)",
      invalidAddress: "Inserisci un indirizzo IP, per esempio 192.168.1.10.",
      label: "Il mio dominio con un reverse proxy",
      hint: "Caddy, nginx, Traefik o un altro proxy davanti a questo computer",
      url: "L’indirizzo da aprire nel browser",
      invalid: "Inserisci un indirizzo completo, per esempio https://novogent.example.com.",
      remote:
        "Il proxy è su un altro computer? In quel caso Novogent accetta connessioni dalla rete, non solo da questo computer.",
      snippet: "Impostazioni del proxy (salvate anche in {{folder}})",
    },
  },
  app: {
    installing: "Installazione di Novogent",
    installed: "Novogent {{folder}} installato",
  },
  plugin: {
    enabling: "Attivazione del plugin di Novogent per Hermes",
    enabled: "Plugin attivo",
    keptFolder: "Cartella del plugin lasciata com’è",
    keptFolderNote:
      "Hermes ha già una sua cartella plugins/novogent, che è rimasta com’era. Per usare il plugin di questa versione, rimuovila e riprova.",
    reloading: "Caricamento del nuovo plugin in Hermes",
    reloaded_one: "Hermes usa il nuovo plugin per {{count}} Bot",
    reloaded_many: "Hermes usa il nuovo plugin per {{count}} di Bot",
    reloaded_other: "Hermes usa il nuovo plugin per {{count}} Bot",
    noGateway: "Il gateway di Hermes non è in esecuzione: caricherà il nuovo plugin all’avvio",
    notReloaded: "Hermes usa ancora il plugin precedente",
    reloadFailed:
      "Hermes continua a usare il plugin precedente fino al riavvio del gateway (hermes gateway restart). Bot interessati: {{bots}}.",
    reloadFailed_app:
      "Hermes continua a usare il plugin precedente fino al riavvio del gateway, per esempio quando riavvii il computer. Bot interessati: {{bots}}.",
  },
  gateway: {
    installing: "Configurazione del gateway di Hermes come servizio",
    installed: "Servizio del gateway di Hermes pronto",
    failed:
      "Impossibile configurare il servizio del gateway di Hermes: se serve, lo avvia il server di Novogent",
    stopping: "Arresto del gateway di Hermes per i Bot di Novogent",
    stopped: "Gateway di Hermes arrestato",
    notStopped:
      "Il gateway di Hermes non si è arrestato: i suoi Bot continuano a lavorare finché resta attivo",
    checking: "Controllo della connessione tra Novogent e Hermes",
    reachable: "Novogent raggiunge Hermes",
    unreachable: "Novogent non riesce a raggiungere Hermes",
    reasonTitle: "Messaggio di Hermes",
    repairLater:
      "I Bot non possono rispondere finché Novogent non raggiunge Hermes. Una volta risolta la causa indicata sopra, novogent repair controlla e ripara la connessione.",
    repairLater_app:
      "I Bot non possono rispondere finché Novogent non raggiunge Hermes. Una volta risolta la causa indicata sopra, nel menu scegli Novogent su questo computer > Ripara la connessione a Hermes.",
  },
  service: {
    installing: "Configurazione del servizio in background",
    installed: "Servizio pronto ({{manager}})",
    starting: "Avvio di Novogent",
    started: "Novogent avviato",
    unavailable:
      "Questo computer non ha un gestore di servizi in background: dovrai avviare Novogent a mano.",
    linger:
      "I servizi dell’account {{user}} si fermano alla chiusura della sessione. Per tenere attivo Novogent, esegui una volta: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent resta attivo anche dopo la chiusura della sessione",
    runYourself: "Avvia Novogent con",
  },
  health: {
    waiting: "In attesa di una risposta dal server",
    up: "Il server risponde (v{{version}})",
    timeout: "Il server non ha risposto entro 90 secondi",
    failed: "Novogent non si è avviato.",
    logsTitle: "Per capire perché, esegui",
  },
  done: {
    title: "Novogent è pronto",
    open: "Apri {{url}}",
    addresses: "Risponde anche a questi indirizzi:",
    ownerLink:
      "Crea l’account proprietario dello spazio di lavoro da questo link, che contiene già il codice di configurazione:",
    ownerCode: "Codice di configurazione, se scrivi l’indirizzo a mano: {{code}}",
    model: "Poi l’app ti chiede un account per i modelli e il primo Bot ti aspetta nella sua chat.",
    connectLater: "Per raggiungerlo dal telefono o da fuori: novogent connect",
    outro: "Fatto.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} è già installato in {{home}}. I dati dello spazio di lavoro non si toccano: cambia solo quello che scegli tu.",
    applying: "Installazione",
    stopped: "Installazione interrotta.",
  },
  doctor: {
    title: "Controllo di Novogent",
    noInstall: "Novogent non è ancora installato in {{home}} (novogent onboard).",
    noInstall_app: "Novogent non è ancora installato in {{home}}.",
    done: "Controllo completato: non è cambiato nulla.",
  },
  status: {
    title: "Installazione",
    version: "Versione {{version}} ({{root}})",
    address: "Indirizzo: {{url}}",
    access: "Si raggiunge tramite: {{kind}}",
    workspace: "Cartella di lavoro: {{path}}",
    hermes: "Hermes: {{bin}}, cartella {{home}}",
    server: "Servizio del server: {{state}}",
    tunnel: "Servizio del tunnel: {{state}}",
    noService: "Nessun servizio in background: si avvia a mano",
    up: "Risponde (v{{version}})",
    down: "Non risponde",
    ownerLink: "Creazione dell’account proprietario (fino al primo account): {{link}}",
    memory: "Memoria (Honcho): {{url}}, {{state}}",
    memoryUp: "in esecuzione",
    memoryDown: "non in esecuzione",
    memoryUnknown: "Docker non risponde",
    kinds: {
      local: "solo questo computer",
      lan: "rete locale",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel con un token",
      tailscale: "Tailscale",
      proxy: "dominio proprio con reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent non è installato in {{home}} (novogent onboard).",
    notInstalled_app: "Novogent non è installato in {{home}}.",
    noService: "Questa installazione non ha un servizio in background: avviala con novogent serve.",
    noService_app:
      "Questa installazione funziona senza un servizio in background, quindi l’app non può avviarla né arrestarla.",
    started: "Avviato",
    stopped: "Arrestato",
    restarted: "Riavviato",
    restartYourself:
      "Per usare la nuova versione, riavvia il comando novogent serve in esecuzione.",
    restartYourself_app: "Per usare la nuova versione, riavvia Novogent dove è in esecuzione.",
  },
  memory: {
    ask: "Vuoi configurare la memoria su questo computer? Novogent scarica subito Honcho, il servizio di memoria, in Docker e lo avvia quando scegli i modelli per la memoria nell’app.",
    preparing: "Download di Honcho per la memoria (la prima volta richiede qualche minuto)",
    prepared: "Honcho per la memoria scaricato",
    turnOn:
      "Per attivare la memoria, apri nell’app Impostazioni > Memoria, scegli i modelli e poi Configura memoria.",
    elsewhere:
      "La memoria funziona con Honcho. Novogent lo configura da solo su Linux e macOS; qui, collega un Honcho gestito da te in Impostazioni > Memoria nell’app.",
    docker: {
      missing:
        "La memoria funziona con Honcho in Docker, che su questo computer non c’è. Installa Docker con Compose, poi configura la memoria in Impostazioni > Memoria nell’app.",
      stopped:
        "La memoria funziona con Honcho in Docker, che non è in esecuzione. Avvia Docker, poi configura la memoria in Impostazioni > Memoria nell’app.",
      denied:
        "La memoria funziona con Honcho in Docker, che non accetta questo utente. Aggiungi l’utente al gruppo docker, poi configura la memoria in Impostazioni > Memoria nell’app.",
    },
    problems: {
      unsupported: "Novogent configura da solo Honcho per la memoria soltanto su Linux e macOS.",
      noDocker: "Manca Docker con Compose.",
      dockerStopped: "Docker non è in esecuzione.",
      dockerDenied: "Docker non accetta questo utente.",
      portsBusy:
        "Le porte che servono a Honcho per la memoria sono occupate da un altro programma.",
      download:
        "Impossibile scaricare Honcho per la memoria. Riprova nell’app da Impostazioni > Memoria.",
      start: "Honcho, il servizio di memoria, non si è avviato.",
      timeout: "Honcho, il servizio di memoria, non ha risposto in tempo.",
      database: "Impossibile leggere o scrivere il database della memoria.",
    },
    failed:
      "Impossibile preparare Honcho per la memoria. Riprova nell’app da Impostazioni > Memoria.",
    updating: "Aggiornamento di Honcho per la memoria",
    updated: "Honcho per la memoria è aggiornato",
    updateFailed: "Honcho per la memoria non aggiornato",
    updateFailedNote:
      "Honcho continua a gestire la memoria con la versione precedente. Controlla che Docker sia in esecuzione, poi ripeti l’aggiornamento.",
  },
  update: {
    title: "Aggiornamento di Novogent",
    done: "Aggiornamento completato.",
    same: "Novogent {{version}} usa già questa build.",
    older:
      "Questo pacchetto contiene la versione {{version}}, meno recente della {{installed}} installata. Per tornare a una versione precedente usa novogent rollback.",
    older_app:
      "Questa app contiene la versione {{version}}, meno recente della {{installed}} installata. Per tornare indietro, nel menu scegli Novogent su questo computer > Torna alla versione precedente.",
    busy: "È in corso un backup o un ripristino. Aggiorna quando finisce.",
    checkTitle: "Prova dell’aggiornamento a Novogent {{version}}",
    checkInstalled: "I pacchetti della nuova versione si installano",
    checkBefore: "Prima di aggiornare",
    checkOneWay:
      "Questo aggiornamento dà ai Bot nuove identità e, una volta riuscito, novogent rollback non può annullarlo. Prima fai una copia del disco di questo computer.",
    checkHermes:
      "L’aggiornamento porta anche Hermes alla versione più recente, e da lì non si può tornare indietro.",
    checkUntried:
      "La prova non può controllare l’avvio della nuova versione. Se non si avvia, l’aggiornamento ripristina quella attuale.",
    checkDone:
      "L’aggiornamento funziona su una copia dei tuoi dati. Non è cambiato nulla: Novogent {{version}} è rimasto in esecuzione. Per installarlo esegui novogent update.",
    checkFailed:
      "L’aggiornamento si fermerebbe qui. Non è cambiato nulla: Novogent {{version}} è rimasto in esecuzione.",
    diskFilled:
      "Il disco si è riempito durante il salvataggio del database della memoria. Libera un po’ di spazio, poi ripeti l’aggiornamento.",
    noRoom: "L’aggiornamento richiede {{needed}} liberi su questo disco, ma ce ne sono {{free}}.",
    hermesNeeded:
      "Questa versione richiede Hermes {{min}} o successivo, ma è installata la {{version}}. Hermes si aggiorna dopo che la nuova versione è stata provata su una copia dei tuoi dati.",
    hermesOld:
      "Hermes è ancora alla versione {{version}}, ma questa versione di Novogent richiede la {{min}} o successiva. Novogent non è stato modificato. Aggiorna Hermes, poi di nuovo Novogent.",
    hermesUntested:
      "Questa versione di Novogent non è ancora stata provata con Hermes {{version}}; la più recente provata è la {{tested}}. In Impostazioni > Server vedi se qualche parte di Novogent ne risente.",
    stopping: "Arresto del server",
    stopped: "Server arrestato",
    saving: "Salvataggio del database così com’è",
    saved: "Database salvato in {{file}}",
    savingMemory: "Salvataggio del database della memoria",
    memorySaved: "Database della memoria salvato in {{file}}",
    memoryNotSaved:
      "Impossibile salvare il database della memoria: per questa volta la memoria resta alla versione attuale.",
    memoryKept:
      "La memoria resta alla versione attuale, perché non è stato possibile salvarne prima il database.",
    trying: "Prova su una copia delle modifiche al database della nuova versione",
    tried_one: "{{count}} modifica al database si applica senza problemi",
    tried_many: "{{count}} di modifiche al database si applicano senza problemi",
    tried_other: "{{count}} modifiche al database si applicano senza problemi",
    noChanges: "Questa versione non cambia nulla nel database",
    transferring: "Verifica delle identità dei Bot e dei dati dello spazio di lavoro",
    transferred: "Dati dello spazio di lavoro e associazioni dei Bot verificati",
    incompatible:
      "Questa build non riesce ad aprire tutti gli spazi di lavoro. Scegli una build che li supporti.",
    protected:
      "Questa installazione contiene altri spazi di lavoro. Disinstalla senza eliminarne i dati.",
    savedTransfer:
      "Esiste già un database precedente per questa build. I suoi file di recupero sono stati conservati.",
    uncertain:
      "Impossibile verificare alcuni dati. Usa l’installazione di Hermes, la cronologia dei Bot e la cartella di lavoro originali.",
    unverified: {
      home: "{{subject}} non corrisponde alla configurazione iniziale di questa installazione. Rimetti al loro posto la cartella di Hermes, il collegamento al plugin e la cartella di lavoro originali, poi ripeti l’aggiornamento.",
      renamed:
        "Il Bot {{subject}} prima aveva un altro nome, quindi i suoi dati precedenti non si possono distinguere da quelli di un altro Bot.",
      older:
        "{{subject}} è meno recente del Bot con quel nome, quindi potrebbe appartenere a uno precedente. Anche una cartella di Hermes copiata o ripristinata risulta più recente dei suoi dati.",
      history:
        "Le azioni registrate per il Bot {{subject}} si trovano nella cronologia di un altro Bot, quindi potrebbero appartenere a quello.",
      folder:
        "{{subject}} è un collegamento. Sostituiscilo con la cartella vera e propria, poi ripeti l’aggiornamento.",
      database: "Il database non è stato scritto da una versione pubblicata ({{subject}}).",
      record: "Impossibile leggere questo record: {{subject}}.",
      changed: "{{subject}} è cambiato durante l’aggiornamento. Ripeti l’aggiornamento.",
    },
    deletedBots:
      "I dati e i file dei Bot eliminati sono stati conservati con la loro identità: {{names}}.",
    severalPeople:
      "Ora ogni persona ha le proprie chat. Quelle create finora restano al primo proprietario, e tutti gli altri account possono parlare con ogni Bot e affidargli lavoro. Puoi cambiarlo in Impostazioni > Persone.",
    unclaimed_one:
      "Non risulta chi ha creato {{count}} routine o scheda, quindi per ora può solo leggere. Aprila e salvala perché agisca per te.",
    unclaimed_many:
      "Non risulta chi ha creato {{count}} di routine e schede, quindi per ora possono solo leggere. Apri e salva ognuna perché agisca per te.",
    unclaimed_other:
      "Non risulta chi ha creato {{count}} routine e schede, quindi per ora possono solo leggere. Apri e salva ognuna perché agisca per te.",
    trialFailed: "Le modifiche al database della nuova versione non sono riuscite sulla copia",
    stoppedBy: "Cosa ha fermato l’aggiornamento",
    unchanged:
      "Non è cambiato nulla: Novogent {{version}} è di nuovo in esecuzione, con i dati di prima.",
    stillDown:
      "Non è cambiato nulla, ma Novogent {{version}} non ha risposto al riavvio. Per capire perché usa novogent logs.",
    stillDown_app:
      "Non è cambiato nulla, ma Novogent {{version}} non ha risposto al riavvio. Per capire perché, nel menu scegli Novogent su questo computer > Output del server.",
    waiting: "In attesa di una risposta da Novogent {{version}}",
    noAnswer: "Novogent {{version}} non ha risposto",
    didNotStart: "Novogent {{version}} non si è avviato.",
    serverOutput: "Ultimo output del server:",
    reverting: "Ritorno alla versione {{version}}, con il database di prima dell’aggiornamento",
    reverted:
      "Novogent {{version}} è di nuovo in esecuzione, con i dati di prima dell’aggiornamento. L’aggiornamento non è stato applicato.",
    revertFailed:
      "Neanche Novogent {{version}} si è avviato. Il database di prima dell’aggiornamento è in {{file}}. Per capire perché usa novogent logs.",
    revertFailed_app:
      "Neanche Novogent {{version}} si è avviato. Il database di prima dell’aggiornamento è in {{file}}. Per capire perché, nel menu scegli Novogent su questo computer > Output del server.",
    cannotRevert:
      "Non c’è una versione precedente a cui tornare. Per capire perché usa novogent logs.",
    cannotRevert_app:
      "Non c’è una versione precedente a cui tornare. Per capire perché, nel menu scegli Novogent su questo computer > Output del server.",
  },
  connect: {
    title: "Come si raggiunge Novogent",
    address: "Il nuovo indirizzo",
    done: "Ora Novogent si raggiunge all’indirizzo {{url}}.",
  },
  quick: {
    starting: "Apertura di un indirizzo temporaneo",
    ready: "Indirizzo temporaneo (fino a Ctrl+C)",
    temporary:
      "Chiunque abbia questo indirizzo arriva alla pagina di accesso. Cambia a ogni esecuzione: per averne uno fisso usa novogent connect.",
    closed: "L’indirizzo temporaneo è chiuso.",
  },
  backup: {
    title: "Backup di Novogent",
    off: "I backup non hanno ancora una chiave di recupero. Attivali nell’app da Impostazioni > Backup: la chiave compare una volta sola.",
    steps: {
      hermes:
        "Backup di Hermes: tutti i Bot con conversazioni, memoria, competenze, routine e accessi",
      database: "Backup del database e delle chiavi segrete di Novogent",
      memory: "Backup del database della memoria",
      archive: "Cifratura del backup con la chiave di recupero, cartella di lavoro compresa",
      folder: "Copia nella cartella dei backup",
      s3: "Caricamento nell’archivio S3",
    },
    problems: {
      off: "I backup non hanno ancora una chiave di recupero.",
      notInstalled: "Qui Novogent non è installato.",
      busy: "È in corso un altro backup o ripristino.",
      hermes: "Hermes non è riuscito a eseguire il proprio backup.",
      database: "Impossibile leggere il database di Novogent.",
      archive: "Impossibile scrivere il file di backup. Controlla lo spazio libero su disco.",
    },
    done: "Backup completato: {{file}} ({{size}})",
    missingMachines:
      "In questo backup mancano i dati di una o più installazioni di Hermes. Controlla le connessioni in Impostazioni > Server e ripeti il backup.",
    missingMemory:
      "In questo backup manca il database della memoria: Honcho non era in esecuzione.",
    missingHermesFiles: "Hermes ha escluso alcuni file dalla sua parte; il resto è nel backup.",
    folderFailed: "Copia nella cartella dei backup non riuscita.",
    s3Failed: "Caricamento nell’archivio S3 non riuscito.",
  },
  restore: {
    title: "Ripristino di un backup",
    noFile: "Non c’è nessun file in {{file}}.",
    askKey: "La chiave di recupero del backup",
    notAKey: "Una chiave di recupero inizia con AGE-SECRET-KEY-PQ-1.",
    fetching: "Download del backup dall’archivio S3",
    opening: "Apertura del backup",
    opened: "Backup aperto, data di creazione: {{date}}",
    wrongKey: "Questa chiave di recupero non apre il backup.",
    notABackup: "Questo file non è un backup di Novogent oppure è danneggiato.",
    summaryTitle: "Nel backup",
    summary: "Creato con Novogent {{novogent}} e Hermes {{hermes}}. Data: {{date}}.",
    summaryMemory: "Contiene il database della memoria.",
    summaryNoMemory: "Non contiene il database della memoria.",
    undoPoint: "Backup di questa installazione, per poter annullare il ripristino",
    undoPointMade: "Il backup di questa installazione è in {{file}}",
    stopping: "Arresto di Novogent e dei suoi Bot",
    steps: {
      hermes: "Ripristino di Hermes: tutti i Bot con conversazioni, memoria e accessi",
      database: "Ripristino del database e della chiave segreta di Novogent",
      workspace: "Ripristino della cartella di lavoro",
      memory: "Ripristino del database della memoria e avvio di Honcho",
    },
    hermesNote: "Hermes ha escluso alcuni file:",
    hermesRefused:
      "Hermes ha rifiutato il backup e non ha ripristinato nulla. Questa installazione è rimasta com’era.",
    unchanged: "Novogent è di nuovo in esecuzione come prima.",
    startYourself:
      "Riavvia Novogent a mano: questa installazione non ha un servizio che lo faccia.",
    workspaceAside: "La cartella di lavoro che si trovava qui ora è {{folder}}.",
    memoryFailed:
      "Impossibile ripristinare Honcho per la memoria: {{problem}} I Bot non possono usare la memoria finché non torna in esecuzione.",
    done: "Ripristino completato. Per annullarlo, ripristina {{file}} con la stessa chiave di recupero.",
    failed: "Il ripristino si è fermato prima della fine.",
    undo: "Una parte del backup è già stata ripristinata. Per tornare indietro, ripristina {{file}} con la stessa chiave di recupero.",
  },
  rollback: {
    incompatible:
      "Questa versione non riesce a leggere gli ID dei Bot dello spazio di lavoro. Ripristina la versione precedente insieme al suo database e alle sue cartelle di lavoro.",
    none: "Non c’è una versione precedente a cui tornare.",
    done: "Versione {{folder}} di nuovo in uso.",
  },
  repair: {
    title: "Riparazione della connessione tra Novogent e Hermes",
    noVersion:
      "In questa installazione non c’è una versione da riparare: esegui novogent onboard per reinstallarla.",
    noVersion_app:
      "In questa installazione non c’è una versione da riparare. Per reinstallarla, nel menu scegli Novogent su questo computer > Ripeti l’installazione.",
    moved: "Ora Novogent esegue Hermes da {{to}} (prima era {{from}})",
    gateway: "Aggiornamento del servizio del gateway di Hermes",
    gatewayStarted: "Il servizio del gateway di Hermes è aggiornato e in esecuzione",
    gatewayFailed: "Il servizio del gateway di Hermes non si è avviato",
    noGatewayService:
      "In questa cartella di Hermes non c’è un servizio del gateway: lo avvia il server di Novogent",
    done: "Riparazione completata: Novogent raggiunge Hermes.",
    notDone:
      "Novogent non riesce ancora a raggiungere Hermes: la causa è nel messaggio di Hermes qui sopra.",
    stopped: "Riparazione interrotta.",
  },
  uninstall: {
    purgeQuestion:
      "Eliminare {{home}} con il database dello spazio di lavoro, la sua chiave segreta e la cartella di Hermes usata da Novogent? L’operazione non si può annullare.",
    keptData:
      "Novogent rimosso. I dati dello spazio di lavoro restano in {{home}}: novogent onboard li ritroverà.",
    keptData_app:
      "Novogent rimosso. I dati dello spazio di lavoro restano in {{home}}: se reinstalli Novogent su questo computer, li ritroverà.",
    purged: "Novogent rimosso con tutti i dati.",
  },
};
