import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Salta",
  welcome: {
    title: "Ti presentiamo Novogent",
    body: "Bot che lavorano per te, sul tuo computer.",
    start: "Inizia",
  },
  look: {
    title: "Personalizzalo",
    body: "Scegli una lingua e un aspetto. Puoi cambiarli quando vuoi in Impostazioni.",
    detected: "È la lingua di questo dispositivo.",
    fallback: "Novogent non parla ancora la lingua di questo dispositivo, quindi parte in inglese.",
    continue: "Continua",
  },
  ready: {
    title: "Ci siamo quasi",
    body: "Novogent si sta collegando a Hermes.",
    slow: "Ci vuole ancora un attimo. Il primo avvio può durare un paio di minuti.",
    failedTitle: "Hermes non risponde",
    failedBody:
      "Il server di Novogent non riesce a comunicare con Hermes. Controlla che Hermes sia in esecuzione e riprova.",
    retry: "Riprova",
    later: "Salta per ora",
  },
  connect: {
    title: "Collega un modello",
    body: "Ai tuoi Bot serve un modello con cui ragionare. Puoi cambiarlo quando vuoi in Impostazioni.",
    checking: "Controllo che Hermes possa usarlo…",
    unusable:
      "{{name}} è collegato, ma Hermes non può ancora usarlo. Prova un altro modo, oppure salta e sistemalo in Impostazioni.",
    unusableUnnamed:
      "Il servizio è collegato, ma Hermes non può ancora usarlo. Prova un altro modo, oppure salta e sistemalo in Impostazioni.",
    unreachable:
      "Impossibile controllare il modello: Hermes non risponde. Controlla che sia in esecuzione e riprova.",
    localUnsupported:
      "Questo Hermes non può eseguire modelli su questo server. Scegli un altro modo.",
    localEmpty: "Hermes non ha modelli adatti a questo server. Scegli un altro modo.",
    localStarting: "Avvio del download…",
  },
  name: {
    title: "Come vuoi chiamare il tuo Bot?",
    body: "È il primo Bot con cui parlerai. Puoi cambiargli nome quando vuoi.",
  },
  purpose: {
    title: "Per cosa vuoi usare Novogent?",
    body: "La scelta cambia il menu e la prima chat con il tuo Bot. Tutte le funzioni restano disponibili.",
    personal: {
      title: "Assistente personale",
      body: "Pianificare la giornata e non dimenticare le commissioni.",
    },
    study: {
      title: "Studio e ricerca",
      body: "Organizzare le letture e tenere traccia di ciò che imparo.",
    },
    freelance: {
      title: "Freelance e progetti",
      body: "Gestire il lavoro per i clienti e le scadenze.",
    },
    company: {
      title: "Azienda e team",
      body: "Dividere il lavoro tra il mio team e i Bot.",
    },
    custom: {
      title: "Altro",
      body: "Spiegare al mio Bot cosa ho in mente.",
    },
  },
  done: {
    title: "{{name}} può iniziare",
    body: "Di’ al tuo Bot da cosa vuoi cominciare.",
    meet: "Ecco {{name}}",
    needsModel: "Collega un modello in Impostazioni, così il tuo Bot può risponderti.",
    start: "Inizia a chattare",
    lookFailed:
      "Impossibile dare nome e aspetto al Bot principale. Puoi cambiarli nella sua pagina.",
    setupFailed:
      "{{name}} non riesce ad avviare la conversazione. Riprova, oppure salta per aprire la chat.",
  },
  arrived: {
    title_one: "Il tuo Bot è qui",
    title_many: "I tuoi Bot sono qui",
    title_other: "I tuoi Bot sono qui",
    withChats: "Insieme a {{who}} sono arrivate tutte le chat.",
    ready_one: "Puoi già parlare con {{who}}.",
    ready_many: "Puoi già parlare con {{who}}.",
    ready_other: "Puoi già parlare con {{who}}.",
    more_one: "un altro",
    more_many: "altri {{count}}",
    more_other: "altri {{count}}",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_many: "{{count}} di Bot",
    bots_other: "{{count}} Bot",
    chats_one: "{{count}} chat",
    chats_many: "{{count}} di chat",
    chats_other: "{{count}} chat",
    chatsCapped: "Oltre 100 chat",
    openChat: "Inizia a chattare",
    openRoster: "Mostra i tuoi Bot",
  },
  waiting: {
    title: "Il tuo spazio di lavoro è quasi pronto",
    body: "Chi ha installato Novogent non ha ancora finito la configurazione. Appena finisce, questa pagina va avanti da sola.",
    model: "Manca ancora un modello con cui far ragionare i Bot.",
    bot: "Il Bot principale si sta ancora preparando.",
    lookAround: "Dai comunque un’occhiata",
  },
};
