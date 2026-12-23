import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Come lavora {{name}}",
  rowNote: "Limiti, velocità e altro",
  title: "Come lavora {{name}}",
  intro:
    "Per ognuna di queste impostazioni Hermes sceglie un buon valore. Cambiane una solo se qualcosa non ti soddisfa. Le modifiche valgono dalla prossima nuova chat o da quando Hermes riapre questa.",
  loadError:
    "Impossibile leggere le impostazioni. Controlla che Hermes sia in esecuzione e riprova.",
  groups: {
    work: "Quanto a lungo lavora",
    summary: "Riassunto delle chat lunghe",
    helpers: "Aiutanti",
    time: "Limiti di tempo",
    speed: "Velocità",
    channels: "Nelle app di messaggistica",
  },
  summaryNote: "Queste modifiche valgono dal prossimo messaggio.",
  helpersNote:
    "Gli aiutanti sono copie del Bot che lavorano insieme a parti diverse di un’attività impegnativa.",
  known: {
    maxTurns: "Passaggi per messaggio",
    maxTurnsNote:
      "Ogni strumento usato dal Bot conta come un passaggio. Raggiunto il limite, il Bot si ferma.",
    runBudget: "Tempo per messaggio",
    runBudgetNote: "Quando il tempo sta per finire, il Bot riceve l’indicazione di concludere.",
    summarize: "Riassumi le chat lunghe",
    summarizeNote:
      "I messaggi più vecchi diventano un riassunto, così la chat non è mai troppo lunga per il modello.",
    summarizeAt: "Riassumi quando il contesto del modello è",
    summarizeAtNote: "I modelli con un contesto piccolo aspettano che sia pieno almeno al 75%.",
    helpersAtOnce: "Aiutanti al lavoro insieme",
    helpersAtOnceNote: "Con più aiutanti il Bot finisce prima, ma costa di più.",
    helperSteps: "Passaggi per aiutante",
    helperStepsNote: "Raggiunto il limite, l’aiutante si ferma.",
    questionWait: "Attesa della tua risposta",
    questionWaitNote:
      "Quando il Bot ti fa una domanda, passato questo tempo va avanti senza di te.",
    helperIdle: "Attesa di un aiutante bloccato",
    helperIdleNote: "Un aiutante che non fa progressi per tutto questo tempo viene fermato.",
    fast: "Risposte veloci",
    fastNote: "Solo alcuni modelli possono rispondere più in fretta, e di solito costa di più.",
    streaming: "Mostra le risposte mentre vengono scritte",
    streamingNote:
      "Vale dal prossimo riavvio della messaggistica. Solo alcune app possono mostrarle così.",
    interim: "Racconta cosa sta facendo",
    interimNote:
      "Brevi messaggi mentre il Bot lavora, prima della risposta finale. Anche in Novogent.",
    footer: "Aggiungi dettagli sotto le risposte",
    footerNote: "Una riga con il modello e quanto è pieno il suo contesto.",
  },
  fast: {
    off: "Disattivate",
    fast: "Sempre",
    auto: "All’inizio di ogni risposta",
    cold: "Prima risposta di una chat",
  },
  noLimit: "Nessun limite",
  steps_one: "{{count}} passaggio",
  steps_many: "{{count}} di passaggi",
  steps_other: "{{count}} passaggi",
  helpers_one: "{{count}} aiutante",
  helpers_many: "{{count}} di aiutanti",
  helpers_other: "{{count}} aiutanti",
  full: "pieno al {{percent}}",
  standard: "Valore predefinito di Hermes: {{value}}",
  reset: "Ripristina valore predefinito",
  resetNamed: "Ripristina il valore predefinito di “{{setting}}”",
  saved: "Impostazione “{{setting}}” salvata.",
  applies: {
    now: "Vale dal prossimo messaggio.",
    nextSession: "Vale dalla prossima nuova chat o da quando Hermes riapre questa.",
    messagingRestart: "Vale dal prossimo riavvio della messaggistica.",
  },
  undo: "Annulla",
  undone: "Modifica annullata. L’impostazione è tornata com’era.",
  failed: "Impostazione non salvata. Riprova.",
  refused: "Hermes non ha accettato questo valore.",
  changes: "Cronologia delle modifiche",
  advanced: {
    title: "Avanzate",
    note: "Tutte le altre impostazioni di Hermes, con le parole di Hermes. Un valore sbagliato può impedire al Bot di funzionare.",
    search: "Cerca in tutte le impostazioni",
    none: "Nessuna impostazione corrisponde a queste parole.",
    more_one: "C’è {{count}} risultato. Aggiungi una parola per restringere la ricerca.",
    more_many: "Ci sono {{count}} di risultati. Aggiungi una parola per restringere la ricerca.",
    more_other: "Ci sono {{count}} risultati. Aggiungi una parola per restringere la ricerca.",
    failed: "Impossibile cercare nelle impostazioni. Riprova.",
    elsewhere: "In un’altra pagina",
    locked: "Bloccata",
    secret: "Riservata",
    parts: "Più valori",
    on: "Attiva",
    off: "Disattivata",
    empty: "Vuota",
    value: "Valore",
    listHint: "Uno per riga.",
    anyHint: "Testo, un numero, true o false. Lascia vuoto per non impostare nulla.",
    notNumber: "Inserisci un numero.",
    save: "Salva",
    openPage: "Apri quella pagina",
    held: {
      action: "Questa impostazione ha un posto tutto suo in Novogent e si cambia lì.",
      secret:
        "Contiene una password o una chiave, quindi non viene mai mostrata. Le password si aggiungono nella pagina Password del Bot.",
      shape: "Questa impostazione è composta da più valori, quindi non si può modificare qui.",
      bot: "Un Bot non può modificarla.",
    },
    guard: {
      approvals:
        "Stabilisce cosa può eseguire un Bot senza chiedere. Si imposta nella policy operativa.",
      allowedCommands:
        "I comandi elencati qui vengono eseguiti senza chiedere. Ne aggiungi uno quando rispondi alla richiesta del Bot.",
      container:
        "Permetterebbe ai comandi del Bot di uscire dallo spazio chiuso in cui vengono eseguiti.",
      suggestions: "Novogent non mostra messaggi suggeriti, quindi ognuno sarebbe solo un costo.",
      apiHost: "Questa parte di Hermes la usa direttamente Novogent.",
      remoteAccess:
        "Aprirebbe un altro accesso al computer. Chi può entrare si decide in Impostazioni, alla voce Accesso remoto.",
      skillWords:
        "Novogent tiene questo valore abbastanza alto perché il Bot sappia quando usare ogni competenza.",
    },
  },
};
