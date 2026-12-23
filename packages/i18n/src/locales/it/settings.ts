import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Impostazioni",
  loadError: "Il server non risponde al momento. Controlla che sia in esecuzione e riprova.",
  hermesOffline: "Hermes non risponde al momento. Controlla che sia in esecuzione e riprova.",
  repair: {
    intro:
      "La riparazione ritrova Hermes, aggiorna il suo servizio gateway e controlla la connessione. I dati dello spazio di lavoro restano come sono.",
    start: "Ripara la connessione",
    running: "Riparazione…",
    reason: "Messaggio di Hermes",
    done: "Riparazione completata. Novogent comunica di nuovo con Hermes.",
    restarting: "Riparazione completata. Novogent si sta riavviando per usare la connessione…",
    notDone:
      "Novogent non riesce ancora a comunicare con Hermes. Il motivo è negli ultimi passaggi qui sopra.",
    failed: "La riparazione si è fermata prima di finire. Riprova.",
    notInstalled: "Questo server non fa parte di un’installazione che Novogent può riparare.",
  },
  readOnly: "Può modificarlo solo chi ha installato Novogent.",
  mainBot: {
    fallback: "Il tuo Bot principale",
  },
  sections: {
    label: "Sezioni delle impostazioni",
    setup: "Configurazione",
    account: "Account",
    company: "Spazio di lavoro",
    models: "Modelli",
    notifications: "Notifiche",
    security: "Sicurezza",
    remoteAccess: "Accesso remoto",
    backups: "Backup",
    memory: "Memoria",
    server: "Server",
    about: "Informazioni",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Spazio di lavoro e Bot",
    access: "Accesso e sicurezza",
    services_one: "{{count}} servizio",
    services_many: "{{count}} di servizi",
    services_other: "{{count}} servizi",
    quiet: "Non disturbare {{start}}–{{end}}",
    devices_one: "{{count}} dispositivo",
    devices_many: "{{count}} di dispositivi",
    devices_other: "{{count}} dispositivi",
    version: "Versione {{version}}",
    serverHealthy: "Funziona bene",
    serverDegraded: "Da controllare",
    serverUnreachable: "Hermes non risponde",
  },
  account: {
    title: "Account",
    intro: "Le persone di questo spazio di lavoro vedono il tuo nome e la tua foto.",
  },
  company: {
    title: "Spazio di lavoro",
    intro:
      "In questo spazio di lavoro tutti vedono lo stesso nome, lo stesso colore e lo stesso logo.",
    name: "Nome",
    nameHint:
      "Compare accanto all’icona dello spazio di lavoro, nei menu e nella pagina Spazio di lavoro.",
    nameFailed: "Nome non salvato. Riprova.",
    saveName: "Salva nome",
    timeZone: "Fuso orario",
    timeZoneNote:
      "Le nuove routine e i report settimanali seguono questo orologio. Le routine che hai già mantengono il loro.",
    timeZoneFailed: "Fuso orario non salvato. Riprova.",
    contents: "In questo spazio di lavoro",
    teams: "Team",
    budget: "Budget",
    monthlyLimit: "Limite mensile",
    noLimit: "Nessuno",
    spent: "Spesa di questo mese",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "Modelli",
    modelsNone: "Ancora nessuno",
    bots: "Bot",
    people: "Persone",
    transfer: "Sposta o affida",
    server: "Server",
    remoteAccess: "Accesso remoto",
    backups: "Backup",
    backupsOn: "Attivi",
    backupsOff: "Disattivati",
    security: "Accesso e sicurezza",
    changes: "Cronologia delle modifiche",
    about: "Informazioni",
  },
  chat: {
    title: "Chat",
    steps: "Mostra i passaggi mentre un Bot lavora",
    stepsNote: "Se è disattivato, vedi solo l’ultimo passaggio: toccalo per vederli tutti.",
    lookout: "Note a margine mentre un Bot lavora",
    lookoutNote:
      "Quando un Bot finisce un lavoro lungo per te, una rapida rilettura della chat può segnalarti una cosa che ti dispiacerebbe perdere. Usa il modello del Bot.",
  },
  appearance: {
    title: "Aspetto",
    theme: "Tema",
    system: "Di sistema",
    light: "Chiaro",
    dark: "Scuro",
    sample: "A",
    textSize: "Dimensione del testo",
    small: "Testo piccolo",
    default: "Dimensione predefinita",
    large: "Testo grande",
    larger: "Testo più grande",
    largest: "Testo grandissimo",
    note: "È legato al tuo account: ritrovi lo stesso aspetto su ogni dispositivo in cui accedi.",
    companyColour: "Colore dello spazio di lavoro",
    companyColourNote:
      "L’icona in cima al menu ha questo colore per tutti. Scegline uno che ti aiuti a distinguere i tuoi spazi di lavoro.",
    companyColourFailed: "Colore non modificato. Riprova.",
    companyLogo: "Logo dello spazio di lavoro",
    companyLogoNote:
      "Tutti vedono questo logo a sinistra sugli schermi larghi, nella scheda del browser e nell’elenco degli spazi di lavoro dell’app desktop.",
    companyLogoFailed: "Logo non modificato. Riprova.",
  },
  picture: {
    choose: "Scegli immagine",
    change: "Cambia",
    remove: "Rimuovi",
    unreadable:
      "Novogent non riesce a leggere questo file come immagine. Scegli un file PNG, JPEG, WebP o SVG.",
  },
  profile: {
    title: "Profilo",
    picture: "La tua foto",
    pictureNote: "In questo spazio di lavoro tutti la vedono accanto al tuo nome.",
    pictureFailed: "Foto non modificata. Riprova.",
    name: "Nome",
    nameHint: "Il nome che le persone vedono in questo spazio di lavoro.",
    nameEmpty: "Scrivi un nome.",
    nameFailed: "Nome non modificato. Riprova.",
    save: "Salva",
    email: "Email",
  },
  language: {
    title: "Lingua",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Fuso orario",
    note: "Gli orari si leggono e si impostano secondo questo orologio.",
    device: "Automatico ({{zone}})",
    server: "L’orologio del server",
    company: "L’orologio dello spazio di lavoro",
  },
  signOut: "Esci",
  signingOut: "Uscita…",
  signOutFailed: "Impossibile uscire. Controlla la connessione e riprova.",
  backups: {
    title: "Backup",
    intro:
      "Negli orari che scegli, Novogent esegue il backup dei dati, degli account, della cartella di lavoro e della memoria dello spazio di lavoro. Include anche i Bot, le conversazioni e le routine di ogni computer collegato.",
    unavailable:
      "Questo server funziona senza una cartella di installazione, quindi non esegue backup. Fai una copia della cartella dei dati nel sistema che lo ospita.",
    unavailableRestore:
      "Per tornare a uno stato precedente, ferma il container, ripristina il suo volume dei dati dal backup conservato dalla piattaforma che lo esegue (Docker, Coolify) e avvialo di nuovo.",
    off: {
      title: "Esegui il backup dello spazio di lavoro a orari fissi",
      body: "Ogni backup è cifrato con una chiave di recupero che conservi solo tu. Senza la chiave nessuno può aprirlo, nemmeno Novogent.",
      start: "Attiva i backup",
    },
    key: {
      title: "La tua chiave di recupero",
      body: "Conservala in un gestore di password, oppure stampala e tienila al sicuro. Apre tutti i backup eseguiti da ora in poi. Novogent non la conserva e non può mostrartela di nuovo.",
      replacing:
        "I backup precedenti si aprono solo con la vecchia chiave. Conservala finché non saranno stati tutti eliminati.",
      copy: "Copia",
      copied: "Copiata",
      save: "Salva come file",
      fileName: "novogent-chiave-di-recupero.txt",
      fileText:
        "# Chiave di recupero di Novogent\n# Apre i backup creati con questa chiave: novogent restore --key-file <questo file>, oppure age -d -i <questo file>.\n{{key}}\n",
      saved: "Ho salvato la chiave di recupero",
      turnOn: "Attiva i backup",
      useNew: "Usa la nuova chiave",
      failed: "Impossibile creare la chiave. Riprova.",
    },
    status: {
      title: "Stato",
      last: "Ultimo backup",
      never: "Ancora nessuno",
      next: "Prossimo backup",
      soon: "Tra qualche minuto",
      running: "Backup in corso",
      now: "Esegui backup ora",
      failed: "L’ultimo backup non è riuscito",
    },
    steps: {
      hermes: "Backup dei Bot",
      database: "Backup dei dati di Novogent",
      memory: "Backup della memoria",
      archive: "Cifratura del backup",
      folder: "Copia nella cartella",
      s3: "Caricamento nell’archivio S3",
    },
    problems: {
      off: "I backup non hanno ancora una chiave di recupero.",
      notInstalled: "Questo server non esegue backup.",
      busy: "È già in corso un altro backup o ripristino. Riprova quando sarà finito.",
      hermes:
        "Hermes non è riuscito a eseguire il proprio backup. Controlla che sia in esecuzione e riprova.",
      database: "Impossibile leggere i dati di Novogent.",
      archive: "Impossibile scrivere il backup. Controlla lo spazio su disco libero sul server.",
    },
    missingMachines:
      "Nell’ultimo backup mancano i dati di uno o più computer abbinati. Ricollegali ed esegui un nuovo backup prima di ripristinare lo spazio di lavoro.",
    missingMemory:
      "Nell’ultimo backup manca il database della memoria, perché il suo servizio non era in esecuzione. Controlla in Impostazioni > Memoria.",
    missingHermesFiles: "Hermes ha escluso alcuni file dall’ultimo backup. Tutto il resto c’è.",
    folderFailed: "Impossibile copiare l’ultimo backup nella cartella.",
    s3Failed: "Impossibile caricare l’ultimo backup nell’archivio S3.",
    kept: {
      title: "Sul server",
      footer_one:
        "In {{location}}, sul server. In ogni posizione resta solo il backup più recente.",
      footer_many:
        "In {{location}}, sul server. In ogni posizione restano gli ultimi {{count}} di backup.",
      footer_other:
        "In {{location}}, sul server. In ogni posizione restano gli ultimi {{count}} backup.",
      incomplete: "Backup incompleto",
      memory: "con la memoria",
      beforeRestore: "eseguito prima di un ripristino",
      download: "Scarica il backup: {{date}}",
      none: "Il primo backup comparirà qui appena finito.",
    },
    schedule: {
      title: "Quando",
      shortcuts: "Scelte rapide",
      nightly: "Ogni notte alle 04:00",
      sixHours: "Ogni 6 ore",
      hourly: "Ogni ora",
      weekly: "La domenica alle 04:00",
      label: "Espressione cron",
      hint: "Minuto, ora, giorno del mese, mese e giorno della settimana, secondo l’orologio del server ({{zone}}).",
      next: "Prossimi: {{runs}}.",
      invalid:
        "Questa programmazione non è valida. Scrivi cinque campi, per esempio 0 4 * * * per ogni notte alle 04:00.",
      save: "Salva",
      footer:
        "Se il server era spento all’ora di un backup, lo esegue appena si riaccende. Con “Esegui backup ora” puoi farne uno in qualsiasi momento.",
    },
    keep: {
      title: "Conservazione",
      label: "Backup conservati in ogni posizione",
      roomLabel: "Spazio massimo in ogni posizione, in GB",
      roomHint:
        "Lascia vuoto per non avere limiti. I più vecchi vengono eliminati per primi, e il più recente resta anche se supera il limite.",
      roomInvalid: "Inserisci un numero intero di GB o lascia vuoto.",
      hint: "Quando se ne crea uno nuovo, il più vecchio viene eliminato.",
      invalid: "Inserisci un numero intero da 1 a {{max}}.",
      save: "Salva",
    },
    folder: {
      title: "Copia in una cartella",
      footer:
        "Una cartella sul computer del server, per esempio su un altro disco o sincronizzata da un’app. Ogni backup viene copiato anche lì.",
      label: "Cartella",
      hint: "Il percorso completo di una cartella esistente, per esempio /mnt/backup/novogent",
      none: "Nessuna",
      save: "Salva",
      remove: "Interrompi le copie",
      unwritable:
        "Novogent non può scrivere in questa cartella. Controlla che esista e che il server abbia il permesso di scriverci.",
    },
    s3: {
      title: "Copia in un archivio S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 o qualsiasi archivio con API S3. Ogni backup viene caricato anche lì, cifrato.",
      endpoint: "Endpoint",
      endpointHint:
        "Per esempio https://<account>.r2.cloudflarestorage.com o https://s3.eu-central-1.amazonaws.com",
      region: "Regione",
      regionHint: "auto per Cloudflare R2",
      bucket: "Bucket",
      prefix: "Cartella del bucket",
      prefixHint: "Facoltativa, termina con /, per esempio novogent/",
      accessKeyId: "ID della chiave di accesso",
      secretAccessKey: "Chiave di accesso segreta",
      secretKept: "Lascia vuoto per mantenere quella salvata",
      save: "Controlla e salva",
      remove: "Interrompi i caricamenti",
      refused:
        "L’archivio S3 ha rifiutato le chiavi ({{code}}). Controlla il bucket e i permessi della chiave.",
      unreachable: "L’archivio S3 non risponde. Controlla l’endpoint.",
      needsSecret: "Inserisci la chiave di accesso segreta.",
    },
    recovery: {
      title: "Chiave di recupero",
      newKey: "Crea una nuova chiave di recupero",
      newKeyHint: "Se qualcun altro potrebbe aver visto quella attuale",
    },
    turnOff: "Disattiva i backup",
    restore: {
      title: "Ripristino",
      footer:
        "Prima di tutto Novogent esegue il backup di questo server, così puoi tornare indietro. Il ripristino sostituisce i dati dello spazio di lavoro e fa uscire tutti dal proprio account. Chi ha perso l’accesso a un Bot dopo il backup non lo riottiene. Su un nuovo computer, all’inizio solo i proprietari mantengono i loro Bot: con Annulla in “Ultime modifiche all’organigramma”, nella pagina Organigramma, li restituisci a tutti in una volta.",
      pairing:
        "Su ogni computer abbinato apri l’app desktop di Novogent. Usa il file di quel computer contenuto nel backup ripristinato e un nuovo codice di abbinamento dello spazio di lavoro.",
      start: "Ripristina un backup",
      startHint: "Dal server, dalla cartella, dall’archivio S3 o da un file su questo dispositivo",
      noService: {
        title: "Questo server non può riavviarsi da solo",
        body: "Per ripristinare un backup Novogent deve fermarsi, e qui nessun servizio lo riavvia. Esegui novogent restore con il file del backup sul computer del server.",
      },
      last: "Ultimo ripristino",
      stages: {
        fetching: "Download del backup dall’archivio S3",
        opening: "Apertura del backup",
        undoPoint: "Backup dei dati attuali, per poter tornare indietro",
        stopping: "Arresto di Novogent e dei suoi Bot",
        hermes: "Ripristino dei Bot",
        database: "Ripristino dei dati di Novogent",
        workspace: "Ripristino della cartella di lavoro",
        memory: "Ripristino della memoria",
        starting: "Riavvio di Novogent",
      },
      restarting:
        "Novogent è fermo durante il ripristino. Quando riparte, questa pagina va avanti da sola.",
      done: "Ripristino completato. Data del backup: {{date}}.",
      undo: "Per tornare indietro, ripristina il backup eseguito subito prima ({{backup}}) con la stessa chiave di recupero.",
      changedUndo:
        "Una parte del backup è già stata ripristinata. Per tornare indietro, ripristina il backup eseguito subito prima ({{backup}}) con la stessa chiave di recupero.",
      hermesNote: "Hermes ha escluso alcuni file.",
      hermesSays: "Messaggio di Hermes",
      workspaceAside: "La cartella di lavoro precedente ora si trova sul server in {{folder}}.",
      memoryFailed:
        "Impossibile ripristinare la memoria. Trovi cosa serve in Impostazioni > Memoria.",
      signIn:
        "Novogent è ripartito con gli account del backup. Accedi con uno di quelli, con le credenziali di allora, per vedere com’è andato il ripristino.",
      signInAction: "Accedi",
      notBack:
        "Novogent non è ancora ripartito. Ricarica questa pagina tra qualche minuto. Se non torna, avvia Novogent sul computer del server.",
      problems: {
        notInstalled: "Su questo server non c’è un’installazione da ripristinare.",
        noService:
          "Nessun servizio riavvia questo server dopo un ripristino. Esegui novogent restore sul computer del server.",
        busy: "È già in corso un backup o un altro ripristino. Riprova quando sarà finito.",
        updating: "È in corso l’aggiornamento di Hermes. Esegui il ripristino quando sarà finito.",
        noFile: "Il backup non è più dov’era. Sceglilo di nuovo.",
        fetch:
          "Impossibile scaricare il backup dall’archivio S3. Controlla “Copia in un archivio S3” e riprova.",
        wrongKey: "Questa chiave di recupero non apre il backup.",
        notABackup:
          "Novogent non è riuscito a verificare questo backup. Scegli un altro backup completo.",
        undoPoint:
          "Non è stato possibile eseguire prima il backup dei dati attuali, quindi non è stato ripristinato nulla.",
        hermesRefused:
          "Hermes ha rifiutato il backup e non ha ripristinato nulla. Novogent è rimasto com’era.",
        failed: "Il ripristino si è fermato prima della fine.",
        lost: "Il ripristino è terminato, ma non se ne conosce l’esito.",
      },
      sheet: {
        title: "Ripristina un backup",
        description:
          "Il backup che scegli sostituisce i dati dello spazio di lavoro su questo server.",
        backup: "Backup",
        choose: "Scegli un backup",
        loadFailed: "Impossibile elencare i backup al momento.",
        none: "Qui non ci sono ancora backup. Caricane uno da questo dispositivo.",
        incomplete:
          "Per ripristinare lo spazio di lavoro serve un backup completo. Scegline un altro o carica un file.",
        unverified: "Non verificato",
        checkOnOpen:
          "Questo file non è ancora stato verificato. Novogent lo controlla con la tua chiave di recupero prima di sostituire i dati.",
        places: {
          here: "Sul server",
          folder: "Nella cartella",
          s3: "Nell’archivio S3",
        },
        unread: {
          folder:
            "Impossibile leggere la cartella delle copie: i suoi backup non compaiono nell’elenco.",
          s3: "L’archivio S3 non risponde: i suoi backup non compaiono nell’elenco.",
        },
        upload: "Carica un file di backup",
        uploading: "Caricamento di {{name}}: {{percent}}",
        uploaded: "Da questo dispositivo: {{name}}",
        uploadFailed: "Il caricamento si è interrotto. Riprova.",
        uploadNoRoom:
          "Sul disco del server non c’è spazio per questo backup. Libera un po’ di spazio e riprova.",
        cancelUpload: "Annulla caricamento",
        key: "Chiave di recupero",
        keyHint:
          "La chiave che hai salvato quando hai attivato i backup. Inizia con AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent esegue il backup dei dati attuali, li sostituisce e fa uscire tutti dal proprio account. Dopo il riavvio, accedi con un account del backup.",
        run: "Ripristina",
      },
    },
    moving: {
      title: "Passare a un altro computer",
      steps:
        "Esegui un backup completo e spegni il vecchio server, così i Bot lavorano in un posto solo. Installa Novogent sul nuovo computer. In Impostazioni > Backup carica il file, oppure scegli la cartella o l’archivio S3 in cui si trova. Ripristinalo con la tua chiave di recupero.",
    },
  },
  remoteAccess: {
    title: "Accesso remoto",
    intro:
      "Come telefoni e altri computer raggiungono questo Novogent, a casa, in ufficio o altrove.",
    now: "In uso",
    alsoAt: "Raggiungibile anche su {{addresses}}.",
    choose: "Passa a",
    kinds: {
      local: "Solo questo computer",
      lan: "Rete locale",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel con un token",
      tailscale: "Tailscale",
      proxy: "Reverse proxy con il tuo dominio",
    },
    hints: {
      local: "Si apre solo su questo computer, all’indirizzo {{address}}.",
      lan: "I dispositivi sulla stessa rete aprono {{address}}. Passkey e notifiche richiedono HTTPS, quindi lì accedi con la password.",
      lanNone: "Questo computer non ha un indirizzo di rete locale.",
      cloudflare:
        "Consigliato per accedere da ovunque: un indirizzo https fisso sul tuo dominio, senza porte aperte. Serve l’account Cloudflare che gestisce il dominio.",
      cloudflareToken:
        "Per un tunnel creato da te nella dashboard di Cloudflare: incolla qui il suo token.",
      tailscaleReady:
        "I dispositivi della tua tailnet aprono https://{{name}} quando Tailscale è attivo.",
      tailscaleStopped: "Tailscale è installato su questo computer ma non è collegato.",
      tailscaleMissing: "Tailscale non è installato su questo computer.",
      proxy: "Caddy, nginx o un altro reverse proxy che gestisci davanti a questo computer.",
    },
    hostname: "Indirizzo sul tuo dominio",
    hostnameHint:
      "Per esempio novogent.example.com, senza https://. Il dominio deve essere nel tuo account Cloudflare.",
    signedIn: "Questo computer ha già l’accesso a Cloudflare.",
    signInFirst:
      "Prima Cloudflare ti chiede di accedere: qui compare un link, poi scegli il dominio e approvi.",
    tokenSteps:
      "Nella dashboard di Cloudflare apri Zero Trust > Networks > Tunnels e crea un tunnel (Cloudflared). Aggiungi un public hostname con http://127.0.0.1:{{port}} come servizio, poi copia il token dal comando di installazione che vedi lì: è il testo lungo dopo --token.",
    tokenStepsSocket:
      "Nella dashboard di Cloudflare apri Zero Trust > Networks > Tunnels e crea un tunnel (Cloudflared). Aggiungi un public hostname con unix:{{socket}} come servizio, poi copia il token dal comando di installazione che vedi lì: è il testo lungo dopo --token.",
    token: "Token del tunnel",
    tokenHint: "Resta su questo computer e può leggerlo solo Novogent.",
    proxyUrl: "L’indirizzo da aprire nel browser",
    proxyUrlHint: "Per esempio https://novogent.example.com.",
    remoteProxy: "Il proxy è su un altro computer",
    remoteProxyHint:
      "In questo caso Novogent accetta connessioni dalla rete, non solo da questo computer.",
    proxyAddress: "Indirizzo IP del computer del proxy",
    proxyAddressHint:
      "Per esempio 192.168.1.10. Novogent limita i tentativi di accesso per visitatore e riconosce chi si collega solo tramite questo indirizzo.",
    leaving:
      "Dopo la modifica l’indirizzo di questa pagina, {{address}}, non funzionerà più. Apri {{next}}; da questo computer puoi sempre usare http://localhost:{{port}}.",
    passkeys:
      "Una passkey funziona solo all’indirizzo in cui è stata creata. Al nuovo indirizzo accedi una volta con la password e aggiungi lì una passkey.",
    apply: "Applica",
    applying: "Applicazione…",
    stop: "Interrompi",
    stopped: "Interrotto. Non è cambiato nulla.",
    steps: {
      download: "Download di cloudflared",
      signIn: "In attesa dell’accesso a Cloudflare",
      tunnel: "Configurazione del tunnel",
      route: "Collegamento dell’indirizzo al tunnel",
      serve: "Attivazione dell’indirizzo nella tailnet",
    },
    starting: "Avvio",
    signInTitle: "Accedi a Cloudflare",
    signInBody:
      "Apri la pagina di accesso, scegli il dominio e approva. Poi questa pagina va avanti da sola. Il link funziona su qualsiasi dispositivo.",
    signInOpen: "Apri accesso a Cloudflare",
    restarting: "Modifica salvata. Novogent si sta riavviando con il nuovo indirizzo…",
    back: "Accesso remoto modificato. Ora Novogent è raggiungibile su {{address}}.",
    elsewhere:
      "Modifica salvata. Questo indirizzo non funziona più: apri Novogent da quello nuovo.",
    openNew: "Apri {{address}}",
    later: "Modifica salvata. Sarà attiva al prossimo avvio di Novogent.",
    timeout: "Novogent non è ancora ripartito. Aspetta un attimo, poi ricarica questa pagina.",
    proxySettings: "Inserisci queste impostazioni nel tuo proxy. Le trovi anche in {{folder}}.",
    done: "Fine",
    tryAgain: "Riprova",
    replaceRecord: "Usa questo tunnel",
    notInstalled:
      "Questo Novogent funziona senza il programma di installazione, per esempio in un container, quindi l’indirizzo si imposta dove è in esecuzione.",
    answersAt: "Raggiungibile su {{addresses}}.",
    problems: {
      busy: "È già in corso un’altra modifica. Riprova quando sarà finita.",
      notInstalled:
        "Questo Novogent funziona senza il programma di installazione, quindi l’indirizzo si imposta dove è in esecuzione.",
      hostname: "Inserisci un indirizzo come novogent.example.com, senza https://.",
      token: "Non sembra il token di un tunnel.",
      proxyUrl: "Inserisci un indirizzo completo, per esempio https://novogent.example.com.",
      proxyAddress: "Inserisci un indirizzo IP, per esempio 192.168.1.10.",
      noLanAddress: "Questo computer non ha un indirizzo di rete locale.",
      download:
        "Impossibile scaricare cloudflared. Controlla la connessione a internet di questo computer e riprova.",
      signIn: "Accesso a Cloudflare non completato. Riprova e approva nella pagina che si apre.",
      tunnel: "Cloudflare non ha configurato il tunnel. Riprova tra poco.",
      recordExists: "{{host}} punta già altrove. Vuoi farlo puntare a questo tunnel?",
      route:
        "Cloudflare non ha creato l’indirizzo. Controlla che il dominio sia nell’account Cloudflare con cui hai effettuato l’accesso.",
      tailscaleMissing:
        "Tailscale non è installato su questo computer. Installalo da tailscale.com, collegalo e riprova.",
      tailscaleStopped: "Tailscale è installato ma non è collegato. Collegalo e riprova.",
      addressUsed: "Un altro spazio di lavoro usa questo indirizzo. Scegli un altro nome host.",
      tailscaleServe:
        "Tailscale non ha aperto l’indirizzo. Forse devi attivare HTTPS per la tailnet nella console di amministrazione di Tailscale.",
      failed: "Impossibile modificare l’accesso remoto. Riprova.",
    },
  },
  keepAwake: {
    title: "Tieni attivo questo computer",
    off: "No",
    offHint:
      "Il computer va in sospensione secondo le sue impostazioni, anche mentre i Bot lavorano.",
    working: "Mentre i Bot lavorano",
    workingHint: "Il computer resta attivo finché almeno uno dei suoi Bot è al lavoro.",
    always: "Sempre",
    alwaysHint: "Il computer resta attivo finché Novogent è in esecuzione.",
    holding: "Ora Novogent tiene attivo il computer.",
    resting: "Ora il computer può andare in sospensione.",
    lid: "Se chiudi il coperchio, un portatile va comunque in sospensione.",
    notHere:
      "Qui Novogent è in esecuzione in un container, quindi non può tenere attivo il computer. Imposta la sospensione sul computer che esegue il container.",
    failed: "Modifica non salvata. Riprova.",
  },
  health: {
    title: "Diagnostica",
    logs: "Log",
    logsLine: "Cosa hanno registrato Hermes e questo server mentre lavoravano",
    hermesLogs: "Cosa ha registrato Hermes su questo computer",
    issues: "Problemi nelle impostazioni",
    issuesNone: "Su questo computer Hermes non trova problemi nelle impostazioni dei Bot.",
    issuesCount_one: "{{count}} problema",
    issuesCount_many: "{{count}} di problemi",
    issuesCount_other: "{{count}} problemi",
    issuesFailed: "Impossibile leggere i problemi nelle impostazioni.",
    codex:
      "Con i modelli OpenAI, a rispondere per questo Bot è Codex e non Hermes. Novogent non lo supporta: lì il Bot non può usare la sua memoria né gli strumenti di Novogent.",
    codexLeave: "Usa Hermes",
    codexLeaveFor: "Usa Hermes per {{name}}",
    codexLeft: "Dalla prossima risposta {{name}} userà Hermes",
    codexFailed: "Modifica non salvata. Riprova.",
    error: "Errore",
    warning: "Avviso",
    audit: "Controllo di sicurezza",
    auditRun: "Controlla ora",
    auditRunning: "Controllo dei pacchetti usati da Hermes…",
    auditNever: "Mai eseguito",
    auditClean_one: "Nessuna vulnerabilità nota in {{count}} pacchetto",
    auditClean_many: "Nessuna vulnerabilità nota in {{count}} di pacchetti",
    auditClean_other: "Nessuna vulnerabilità nota in {{count}} pacchetti",
    auditFound_one: "{{count}} vulnerabilità nota, pacchetti controllati: {{components}}",
    auditFound_many: "{{count}} di vulnerabilità note, pacchetti controllati: {{components}}",
    auditFound_other: "{{count}} vulnerabilità note, pacchetti controllati: {{components}}",
    auditAt: "Ultimo controllo: {{day}}, {{time}}",
    auditFailed: "Controllo non completato. Messaggio di Hermes:",
    auditStartFailed: "Impossibile avviare il controllo. Riprova.",
    auditPrivacy:
      "Hermes controlla i pacchetti usati su questo computer da Hermes stesso, dai suoi plugin e dalle connessioni del Bot predefinito. Invia solo nomi e versioni dei pacchetti a OSV.dev, un database pubblico delle vulnerabilità.",
    fixedIn: "Corretta in: {{versions}}",
    noFix: "Ancora nessuna versione corretta",
    severity: {
      critical: "Critica",
      high: "Alta",
      moderate: "Media",
      low: "Bassa",
      unknown: "Non classificata",
    },
  },
  logs: {
    title: "Log",
    intro:
      "Le righe più recenti, con l’ultima in fondo. Possono contenere quello che un Bot ha letto o scritto, quindi le vedi solo tu.",
    source: "Log",
    bot: "Bot",
    level: "Livello",
    search: "Cerca",
    searchHint: "Mostra solo le righe che contengono queste parole.",
    refresh: "Ricarica",
    sources: {
      errors: "Errori",
      agent: "Lavoro dei Bot",
      gateway: "Gateway",
      mcp: "Connessioni",
      update: "Aggiornamenti di Hermes",
      server: "Server Novogent",
    },
    levels: {
      all: "Tutti",
      info: "Informazioni",
      warning: "Avvisi",
      error: "Errori",
    },
    lines: "Righe del log",
    empty: "Nessuna riga corrisponde.",
    noServerLog:
      "Qui il server non è installato come servizio, quindi il suo log si trova dove è stato avviato Novogent.",
    failed: "Impossibile leggere il log.",
  },
  server: {
    title: "Server",
    intro: "Come sta funzionando Hermes su questo computer.",
    status: "Stato",
    healthy: "Funziona bene",
    degraded: "Da controllare",
    hermes: "Hermes",
    plugin: "Plugin di Novogent",
    pluginOff: "Non attivo",
    pluginStopped:
      "Le funzioni dello spazio di lavoro restano nascoste finché il plugin non è attivo. In chat, chiedi a {{name}} di attivare il plugin novogent in Hermes.",
    background: "Messaggistica e routine",
    running: "In esecuzione",
    stopped: "Non in esecuzione",
    backgroundStopped:
      "Le routine e le app di messaggistica restano ferme finché non riparte. Chiedi in chat a {{name}} di avviare il servizio.",
    storage: "Archiviazione",
    storageOk: "Tutto a posto",
    storageDegraded: "Da controllare",
    unknown: "Non disponibile",
    apps: "App di messaggistica",
    appsCount: "{{connected}} su {{configured}} collegate",
    memory: "RAM",
    disk: "Disco",
    free: "{{free}} liberi su {{total}}",
    memoryElevated: "La RAM sta per esaurirsi. I Bot potrebbero rallentare.",
    memoryCritical:
      "La RAM è quasi piena. Hermes potrebbe fermarsi finché non se ne libera un po’.",
    diskElevated: "Lo spazio su disco sta per esaurirsi.",
    diskCritical:
      "Il disco è quasi pieno. Il nuovo lavoro potrebbe non essere salvato finché non liberi spazio.",
    data: "Dove Hermes conserva i dati",
    dataLine:
      "Hermes conserva qui le chat, la memoria, le routine e la bacheca delle attività di questo computer.",
    update: "Aggiornamenti di Hermes",
    checking: "Controllo…",
    upToDate: "Aggiornato",
    updateAvailable: "È disponibile una nuova versione di Hermes",
    behind_one: "Indietro di {{count}} modifica",
    behind_many: "Indietro di {{count}} di modifiche",
    behind_other: "Indietro di {{count}} modifiche",
    updateUnknown: "Impossibile cercare aggiornamenti al momento.",
  },
  workspaces: {
    title: "Altri spazi di lavoro su questo server",
    refresh: "Ricarica spazi di lavoro",
    loadFailed: "Impossibile caricare l’elenco degli spazi di lavoro. Prova a ricaricarlo.",
    empty: "Questo è l’unico spazio di lavoro sul server.",
    name: "Nome del nuovo spazio di lavoro",
    hint: "Ogni spazio di lavoro ha i propri account, Bot e file.",
    invalid: "Inserisci un nome da 1 a 80 caratteri.",
    create: "Crea spazio di lavoro",
    making:
      "Può richiedere circa un minuto, poi si apre da solo. Se lasci questa pagina, la preparazione continua e puoi aprire lo spazio di lavoro dalle Impostazioni.",
    steps: {
      hermes: "Il suo posto in Hermes",
      plugin: "Il collegamento tra Hermes e Novogent",
      start: "Il suo database e il primo avvio",
    },
    createFailed:
      "Lo spazio di lavoro potrebbe essere già stato creato, ma manca la conferma. Controlla l’elenco prima di riprovare.",
    open: "Apri",
    openNamed: "Apri {{name}}",
    openFailed: "Impossibile aprire questo spazio di lavoro. Riprova.",
    unavailable: "Non disponibile. Ricarica l’elenco per controllare di nuovo.",
  },
  machines: {
    title: "Computer con Hermes",
    primary: "Questo server",
    unnamed: "Computer {{id}}",
    add: "Abbina un altro computer",
    empty: "Non ci sono ancora computer abbinati.",
    refresh: "Ricarica computer",
    loadFailed: "Impossibile caricare i computer collegati a questo spazio di lavoro.",
    state: {
      online: "Online",
      pending: "Controlli in sospeso",
      offline: "Offline",
      paused: "In pausa",
      unpaired: "Da abbinare",
    },
    pending:
      "Il lavoro resta in attesa finché Novogent non ha controllato le regole dello spazio di lavoro, i budget, i plugin e l’accesso ai file.",
    paused: "Ricollega questo computer per ridargli accesso allo spazio di lavoro.",
    unpaired: "Crea un nuovo codice di abbinamento per ricollegare questo computer.",
    address: "Indirizzo del computer",
    version: "Versione di Hermes",
    identity: "ID dell’installazione di Hermes",
    seen: "Ultima connessione",
    never: "Mai",
    capabilities: "Funzioni segnalate",
    pluginFailed: "Impossibile controllare il plugin di Novogent.",
    noModules: "Nessun modulo",
    roster: "Elenco dei Bot",
    busyInput: "Messaggi mentre un Bot lavora",
    none: "Nessuna funzione segnalata",
    name: "Nome del computer",
    invalid:
      "Usa da 1 a 64 caratteri. Puoi usare lettere, numeri, spazi, punti, trattini bassi, trattini e parentesi.",
    create: "Ottieni codice di abbinamento",
    pairHelp:
      "Sull’altro computer apri il programma che collega Hermes allo spazio di lavoro. Inserisci l’indirizzo HTTPS dello spazio di lavoro e questo codice, valido una sola volta.",
    expires: "Il codice scade alle {{time}} e scompare quando chiudi questa finestra.",
    expired: "Il codice è scaduto. Chiudi questa finestra e richiedine uno nuovo.",
    pairFailed:
      "Impossibile ottenere un codice. Controlla l’elenco dei computer prima di riprovare.",
    rename: "Rinomina",
    save: "Salva nome",
    test: "Prova la connessione",
    testing: "Prova della connessione…",
    testOk: "Il computer ha risposto.",
    testFailed:
      "Nessuna risposta. Controlla che su quel computer il programma di collegamento sia in esecuzione e riprova.",
    disconnect: "Metti in pausa la connessione",
    reconnect: "Ricollega",
    rotate: "Sostituisci chiave di abbinamento",
    recoveryId: "ID del computer per il ripristino da un backup",
    rotateWarning:
      "Appena crei un codice, la chiave attuale smette di funzionare. Per ricollegarsi, questo computer dovrà essere abbinato di nuovo.",
    revoke: "Revoca accesso",
    revokeWarning:
      "Il computer perde per sempre l’accesso a questo spazio di lavoro. L’operazione non si può annullare. I dati sull’altro computer restano lì.",
    saving: "Salvataggio delle modifiche…",
    failed:
      "La modifica potrebbe essere già attiva, ma manca la conferma. Ricarica l’elenco dei computer prima di riprovare.",
  },
  maintenanceRisk:
    "La manutenzione può interrompere anche il lavoro su questi computer: {{names}}. Ricollega quelli offline e coordina l’aggiornamento o la riparazione sui computer che condividono Hermes.",
  unknownMachine: "computer non identificato",
  updates: {
    title: "Aggiornamenti di Novogent",
    notSetUp:
      "In questa versione gli aggiornamenti automatici non sono configurati. Novogent non cerca nuove versioni da solo.",
    neverChecked: "Ancora nessun controllo",
    checked: "Aggiornato. Ultimo controllo: {{time}}.",
    checkedWaiting: "Ultimo controllo: {{time}}",
    check: "Controlla ora",
    checking: "Controllo…",
    checkFailed: "Impossibile cercare aggiornamenti. Riprova.",
    loadFailed: "Impossibile caricare gli aggiornamenti di Novogent.",
    problem: {
      unreachable:
        "L’ultimo controllo non ha ricevuto risposta. Novogent riprova entro un’ora circa.",
      refused:
        "L’ultimo controllo ha trovato qualcosa che non è firmato da chi sviluppa Novogent. Non è stato usato e resta in funzione questa versione.",
      tooNew:
        "C’è una nuova versione che questa non riesce a leggere. Esegui novogent update sul server oppure installa l’app desktop più recente.",
      older:
        "L’ultimo controllo ha trovato una versione meno recente di una già vista. Non è stata usata.",
    },
    quiet: {
      unreached:
        "Da due settimane Novogent non riesce a raggiungere l’indirizzo degli aggiornamenti, quindi potrebbe perdersi quelli di sicurezza. Controlla la connessione a internet del server.",
      old: "Da mesi Novogent non trova nulla di nuovo. Se sai che esiste una versione più recente, forse questo server non riesce a raggiungerla.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Aggiornamento di sicurezza urgente",
      security: "Aggiornamento di sicurezza",
      ordinary: "Nuova versione",
    },
    when: "Si installa da solo appena i tuoi Bot finiscono quello che stanno facendo. Non prima di: {{from}}. Al più tardi: {{latest}}.",
    postponed:
      "Rimandato. Si installa da solo, ma non prima di: {{from}}. Al più tardi: {{latest}}.",
    hold: {
      ordinary: "Si installa quando lo decidi tu.",
      hermes:
        "Richiede Hermes {{hermes}} o una versione più recente. Prima aggiorna Hermes qui sotto. L’aggiornamento di Hermes non si può annullare, quindi Novogent non lo fa da solo.",
      shared:
        "Un altro Novogent su questo computer usa lo stesso Hermes, quindi l’aggiornamento non si installa da solo. Scegli il momento giusto e installalo da qui.",
      off: "L’installazione automatica è disattivata, quindi l’aggiornamento aspetta che sia tu a installarlo.",
      takenBack:
        "Qualcuno è tornato alla versione precedente, quindi questa non si installa da sola.",
      failed:
        "L’installazione non è riuscita dopo vari tentativi, quindi Novogent non ci riprova da solo.",
    },
    way: {
      container:
        "Questo Novogent è in esecuzione da un’immagine Docker. Per avere le nuove versioni, aggiorna l’immagine dove lo ospiti.",
      noService:
        "Questo server non ha un servizio in background, quindi non può riavviarsi da solo. Per avere le nuove versioni, esegui novogent update sul server.",
      development:
        "Questa è una copia di sviluppo. Le nuove versioni arrivano insieme al suo codice.",
      workspace:
        "Il primo spazio di lavoro di questo server si occupa degli aggiornamenti per tutti. Per vederli, apri le sue impostazioni.",
    },
    notes: "Cosa cambia",
    install: "Installa ora",
    postpone: "Rimanda di un giorno",
    installHint:
      "Durante l’installazione Novogent non è disponibile per un minuto o due. I tuoi Bot continuano a lavorare.",
    failedAction: "Operazione non riuscita. Ora la pagina mostra la situazione aggiornata.",
    running: {
      starting: "Installazione di Novogent {{version}}. Preparazione…",
      downloading: "Installazione di Novogent {{version}}. Download…",
      checking: "Installazione di Novogent {{version}}. Controllo del download…",
      installing:
        "Installazione di Novogent {{version}}. Novogent non sarà disponibile per un minuto o due…",
    },
    lastDone: "Installazione di Novogent {{version}} completata ({{time}}).",
    lastFailed: "Installazione di Novogent {{version}} non riuscita ({{time}}). {{why}}",
    why: {
      busy: "Era in corso un backup o un’altra modifica. Novogent ci riprova da solo.",
      download: "Il download non è stato completato.",
      refused: "Il file scaricato non era la versione firmata, quindi non è stato usato.",
      hermes: "La versione di Hermes è troppo vecchia per questo aggiornamento.",
      update: "Resta in uso la versione precedente.",
      interrupted: "L’installazione si è interrotta e resta in uso la versione precedente.",
    },
    automatic: "Installa automaticamente gli aggiornamenti di sicurezza",
    automaticHint:
      "Ricevi un messaggio prima e dopo ogni installazione. Gli altri aggiornamenti aspettano che sia tu a installarli.",
    automaticFailed: "Modifica non salvata. Riprova.",
    tell: {
      willTitle: "Novogent {{version}} risolve un problema di sicurezza",
      willBody:
        "Si installa da solo appena i tuoi Bot finiscono quello che stanno facendo. Non prima di: {{from}}. Al più tardi: {{latest}}. Puoi rimandarlo in Impostazioni > Server.\n\n{{notes}}",
      newTitle: "È uscito Novogent {{version}}",
      newBody: "Installalo quando vuoi in Impostazioni > Server.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} risolve un problema di sicurezza e ha bisogno di te",
      needs: {
        hermes:
          "Richiede Hermes {{hermes}} o una versione più recente. L’aggiornamento di Hermes non si può annullare, quindi tocca a te: in Impostazioni > Server aggiorna prima Hermes, poi installa Novogent.",
        shared:
          "Un altro Novogent su questo computer usa lo stesso Hermes, quindi l’aggiornamento non si installa da solo. Scegli il momento giusto e installalo in Impostazioni > Server.",
        off: "L’installazione automatica è disattivata. Installa l’aggiornamento in Impostazioni > Server.",
        container:
          "Questo Novogent è in esecuzione da un’immagine Docker. Aggiorna l’immagine dove lo ospiti.",
        noService: "Per installarlo, esegui novogent update sul server.",
      },
      doneTitle: "Novogent {{version}} è installato",
      doneBody: "Ha sostituito la versione {{from}}. Tutto è di nuovo in funzione.",
      failedTitle: "Installazione di Novogent {{version}} non riuscita",
      failedBody:
        "Resta in uso la versione {{from}} e Novogent non ci riprova da solo. In Impostazioni > Server vedi cosa è successo.",
      failedAgain:
        "Resta in uso la versione {{from}}. Novogent ci riprova da solo. In Impostazioni > Server vedi cosa è successo.",
      quietTitle: "Novogent potrebbe perdersi degli aggiornamenti",
      quietBody:
        "Da molto tempo questo server non riceve notizie sugli aggiornamenti. In Impostazioni > Server vedi perché.",
    },
  },
  hermesUpdate: {
    start: "Aggiorna",
    startUntested: "Aggiorna comunque",
    untested: "È uscito Hermes {{version}}, non ancora provato con questa versione di Novogent",
    untestedAny:
      "È uscita una nuova versione di Hermes, non ancora provata con questa versione di Novogent",
    untestedHint:
      "La versione provata arriverà con un aggiornamento di Novogent. Se aggiorni Hermes adesso, alcune parti di Novogent potrebbero smettere di funzionare e Novogent non può riportare Hermes alla versione precedente.",
    ahead: "Hermes {{version}} è più recente delle versioni provate con questo Novogent",
    aheadFine:
      "Tutto ciò che Novogent usa di Hermes c’è ancora. Se è cambiato il modo in cui Hermes si comporta, però, qui non si vede.",
    aheadUnknown:
      "Novogent non è riuscito a controllare se tutto ciò che usa di Hermes c’è ancora.",
    aheadAffected:
      "Queste parti potrebbero non funzionare finché non aggiorni Novogent: {{parts}}. Hermes non offre più qualcosa che usano.",
    part: {
      connection: "connessione a Hermes",
      plugin: "plugin di Novogent in Hermes",
      chat: "chat",
      bots: "Bot",
      groups: "gruppi",
      models: "modelli e account",
      connections: "connessioni",
      passwords: "password e chiavi",
      abilities: "capacità",
      tasks: "attività",
      routines: "routine",
      memory: "memoria",
      files: "file",
      messaging: "app di messaggistica",
      computer: "computer dei Bot",
      voice: "voce",
      apps: "app",
      settings: "impostazioni del server",
    },
    starting: "Avvio dell’aggiornamento…",
    waiting:
      "In attesa che finisca il lavoro di: {{names}}. Fino ad allora Hermes non cambia nulla.",
    waitingAnyone:
      "In attesa che finisca il lavoro in corso. Fino ad allora Hermes non cambia nulla.",
    waitLeft_one:
      "Se il lavoro dura più di {{count}} minuto, l’aggiornamento si ferma senza cambiare nulla.",
    waitLeft_many:
      "Se il lavoro dura più di {{count}} di minuti, l’aggiornamento si ferma senza cambiare nulla.",
    waitLeft_other:
      "Se il lavoro dura più di {{count}} minuti, l’aggiornamento si ferma senza cambiare nulla.",
    stopWork: "Interrompi il lavoro e aggiorna ora",
    cancel: "Annulla aggiornamento",
    cancelling: "Annullamento dell’aggiornamento…",
    updating: "Aggiornamento di Hermes…",
    fitting: "Hermes è aggiornato. Novogent si sta preparando a usarlo…",
    steps: "Passaggi di Hermes",
    passed: "Questa scelta non è più disponibile.",
    restarting: "Il nuovo Hermes è installato. Novogent si sta riavviando per usarlo…",
    restartingVersion: "Hermes {{version}} è installato. Novogent si sta riavviando per usarlo…",
    done: "Il nuovo Hermes è pronto e i tuoi Bot rispondono di nuovo.",
    doneVersion: "Hermes {{version}} è pronto e i tuoi Bot rispondono di nuovo.",
    note: "Hermes ti lascia una cosa da fare:",
    notReached:
      "Hermes è aggiornato, ma Novogent non riesce ancora a comunicarci. Per risolvere, ripara la connessione.",
    failed: "Aggiornamento non completato. Se un Bot non risponde, ripara la connessione.",
    refused: "Hermes non ha avviato l’aggiornamento.",
    lost: "Novogent non riesce più a seguire l’aggiornamento. Ricontrolla tra poco e, se un Bot non risponde, ripara la connessione.",
    cancelled: "Aggiornamento annullato. Non è cambiato nulla.",
    notInstalled:
      "Questo server non fa parte di un’installazione che Novogent può aggiornare: Hermes si aggiorna dove è stato installato.",
    elsewhere:
      "Questo Hermes non si aggiorna da qui, ma insieme al sistema che lo esegue, per esempio l’immagine del container.",
    hermesSays: "Messaggio di Hermes",
  },
  whatsNew: {
    title: "Novità",
    heading: "Le novità di Novogent {{version}}",
    intro: "Novogent è stato aggiornato. Ecco cosa c’è di nuovo.",
    row: "Novità",
    rowHint: "Cosa c’è di nuovo in questa versione di Novogent",
    done: "Ho capito",
    open: "Apri",
    notes: {
      makingBot: {
        title: "Guarda nascere un nuovo Bot",
        body: "Mentre Hermes configura un nuovo Bot, la sua pagina mostra ogni passaggio appena finisce. Puoi anche uscire: il Bot viene creato lo stesso.",
      },
      languageLook: {
        title: "Lingua e aspetto giusti fin dall’inizio",
        body: "Chi arriva sceglie per prima cosa la lingua e l’aspetto sul proprio dispositivo. La lingua proposta è quella del dispositivo o, se manca, l’inglese.",
      },
      securityUpdates: {
        title: "Gli aggiornamenti di sicurezza si installano da soli",
        body: "Ora Novogent installa da solo i propri aggiornamenti di sicurezza e avvisa il proprietario. Dove non può farlo, per esempio con Docker, il proprietario vede un avviso che spiega cosa fare. Può disattivare l’installazione automatica in Impostazioni > Server.",
      },
      botsCall: {
        title: "I Bot possono chiamarti",
        body: "Un Bot può chiamarti in Novogent quando glielo hai chiesto o per qualcosa di importante. Scegli tu quali Bot possono chiamare e quando.",
      },
      setupInChat: {
        title: "Configura Novogent parlando con un Bot",
        body: "Il Bot principale guida il proprietario nella configurazione direttamente in chat e, una volta ricevuto l’ok, fa da solo la maggior parte del lavoro.",
      },
      designedCards: {
        title: "Schede più belle dai tuoi Bot",
        body: "Ciò che un Bot disegna in una risposta ora sta in una scheda con i margini giusti, i suoi caratteri e le sue icone. I Bot partono da quindici layout già pronti e vengono avvisati se un testo si leggeva male o usciva dalla scheda.",
      },
      cardsEverywhere: {
        title: "Le schede disegnate non dipendono da altri siti",
        body: "Una scheda disegnata da un Bot non aspetta più caratteri o stili da un altro sito e si vede anche quando apri Novogent da un indirizzo senza https.",
      },
      repliesStay: {
        title: "Le risposte restano al loro posto",
        body: "Una risposta, o una pagina che ne hai aperto a schermo intero, non si chiude e non sparisce più per un attimo quando il Bot inizia subito quella successiva.",
      },
      onAMac: {
        title: "Provato su un Mac",
        body: "Novogent ora è stato provato su un Mac con chip Apple: l’app desktop, il server in background, gli aggiornamenti e Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Trascina per ricaricare sul telefono",
        body: "Nell’app aggiunta alla schermata Home del telefono, vai in cima a una pagina e trascina verso il basso per ricaricarla con la versione più recente.",
      },
      pagesAfterUpdate: {
        title: "Le pagine si aprono anche dopo un aggiornamento",
        body: "Una pagina rimasta aperta da prima di un aggiornamento carica da sola la nuova versione, invece di bloccarsi su un errore.",
      },
      memoryCap: {
        title: "La memoria funziona con più modelli",
        body: "Ora la memoria chiede la risposta a ogni modello nel modo che quel modello si aspetta. Così anche modelli come DeepSeek possono ricavare ciò che emerge dalle conversazioni.",
      },
      notePlaces: {
        title: "Le notifiche ti portano nel posto giusto",
        body: "La notifica di una risposta apre la chat proprio in quel punto, anche nell’app aggiunta alla schermata Home del telefono. Se un Bot ti chiede di prendere il controllo di un computer, la notifica apre quella richiesta.",
      },
      memoryFormat: {
        title: "La memoria impara con più modelli",
        body: "Un modello che rifiuta il formato di risposta richiesto dalla memoria ora risponde senza usarlo. Così la memoria conserva ciò che emerge dalle conversazioni.",
      },
      liveChat: {
        title: "Risposte da seguire in diretta",
        body: "La risposta compare mentre il Bot la scrive, anche sul telefono. Un messaggio modificato si vede subito e puoi copiare i testi dei passaggi di un Bot.",
      },
      pauseAll: {
        title: "Metti tutto in pausa",
        body: "Un solo interruttore ferma tutti i Bot: routine e nuovi lavori aspettano finché qualcuno non li fa ripartire, mentre il lavoro già in corso va a termine.",
      },
      forYou: {
        title: "La pagina Per te diventa un elenco",
        body: "Ciò che ti aspetta sta in un solo elenco, dal più recente. Ogni voce si apre lì accanto: rispondi subito e, se cambi idea, annulli.",
      },
      views: {
        title: "Viste per i dati di un Bot",
        body: "I Bot possono riutilizzare una vista salvata per mostrare i risultati nelle risposte. Apri Viste per vedere o rimuovere quelle del tuo spazio di lavoro.",
      },
      calls: {
        title: "Chiamate che ti ascoltano in diretta",
        body: "Durante una chiamata il Bot ti ascolta mentre parli, risponde nella tua lingua e inizia a parlare mentre l’audio è ancora in preparazione.",
      },
      planBudget: {
        title: "Quanto resta di un piano",
        body: "Per un Bot che usa un piano, la pagina Budget mostra quanto ne resta.",
      },
      restoreBackup: {
        title: "Ripristina un backup dall’app",
        body: "Tu o un Bot potete ripristinare lo spazio di lavoro da un backup nella pagina Backup.",
      },
      usageHistory: {
        title: "Cronologia di utilizzo",
        body: "Quanto sono costati i Bot e quanti token hanno usato, per servizio, modello e Bot, negli ultimi 7, 30 o 90 giorni.",
      },
      pageLinks: {
        title: "Link alla pagina giusta",
        body: "Quando un Bot ti indica un’impostazione, il suo link apre quella pagina nell’app. Se il link è da solo, compare come scheda.",
      },
      reviews: {
        title: "Rivedi le proposte di un Bot una alla volta",
        body: "Approva, modifica con una nota o salta ogni proposta che un Bot ti chiede di rivedere, poi invia tutto insieme.",
      },
      tasksLine: {
        title: "Le attività aperte di un Bot sopra la chat",
        body: "Una riga sopra il campo del messaggio elenca ciò che il Bot deve ancora fare. Da lì apri ogni attività.",
      },
      learning: {
        title: "Scegli come impara un Bot",
        body: "Nella pagina della memoria di un Bot decidi se può imparare in autonomia oppure no, o se deve chiedere prima di ricordare qualcosa.",
      },
      filePanel: {
        title: "I file si aprono accanto alla chat",
        body: "Un file consegnato da un Bot si apre nel pannello laterale: lo leggi senza lasciare la conversazione.",
      },
    },
  },
  about: {
    title: "Informazioni",
    versionRow: "Versione",
    hermes: "Hermes",
    connection: "Connessione",
    connected: "Attiva",
    notConnected: "Non attiva",
    chats: "Dove si trovano le tue chat",
    chatsLine: "In Hermes, su questo server.",
    license: "Licenza",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Per l’uso commerciale serve una licenza commerciale di Novogent.",
    diagnostics: "Scarica un file di diagnostica",
    diagnosticsPreparing: "Preparazione…",
    diagnosticsFooter:
      "Versioni e impostazioni per l’assistenza. Delle chiavi si vede solo se sono impostate o no. Non contiene messaggi, memoria o file e non viene inviato da nessuna parte.",
    diagnosticsFailed: "Impossibile preparare il file di diagnostica. Riprova.",
  },
};
