import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Sposta o affida",
  intro:
    "Sposta questo spazio di lavoro su un’altra installazione di Novogent o affidalo a un’altra persona.",
  settings: {
    title: "Impostazioni dello spazio di lavoro",
    explain:
      "In un unico file: la policy operativa, gli obiettivi e i progetti, i budget e, per ogni Bot, a chi fa capo e di cosa si occupa. In un altro Novogent diventano modifiche del suo proprietario, ognuna annullabile dalla cronologia delle modifiche. Persone, ruoli e cronologia restano qui.",
    export: "Esporta impostazioni",
    exporting: "Esportazione…",
    exportFailed: "Impossibile esportare le impostazioni. Riprova.",
    import: "Importa impostazioni",
    importing: "Importazione…",
    ownerOnly: "Solo il proprietario può importare le impostazioni.",
    notSettings: "Questo non è un file di impostazioni di Novogent.",
    tooLong: "La policy operativa di questo file è troppo lunga per le istruzioni dei Bot.",
    unreachable:
      "Al momento i Bot non sono raggiungibili, quindi non è stato importato nulla. Riprova tra poco.",
    importFailed: "Impossibile importare le impostazioni. Riprova.",
    done: "Impostazioni importate.",
    broughtIn: "Importati: {{list}}.",
    nothing: "Questo spazio di lavoro ha già queste impostazioni.",
    match:
      "Non è ancora cambiato nulla. Per ogni Bot del file scegli qui un Bot diverso. Quelli con lo stesso ID mantengono le impostazioni del file.",
    choose: "Scegli un Bot",
    notEnough:
      "Non ci sono abbastanza Bot disponibili. Collega i loro computer o importa i file dei Bot mancanti, poi scegli di nuovo il file delle impostazioni.",
    cycle:
      "Con queste scelte si crea un circolo: un Bot farebbe capo a se stesso tramite altri. Controlla i Bot scelti e l’organigramma.",
    summary: {
      policy: "la policy operativa",
      goals_one: "{{count}} obiettivo",
      goals_many: "{{count}} di obiettivi",
      goals_other: "{{count}} obiettivi",
      projects_one: "{{count}} progetto",
      projects_many: "{{count}} di progetti",
      projects_other: "{{count}} progetti",
      bots_one: "linea gerarchica e ruolo di {{count}} Bot",
      bots_many: "linea gerarchica e ruolo di {{count}} di Bot",
      bots_other: "linea gerarchica e ruolo di {{count}} Bot",
      budgets_one: "{{count}} budget",
      budgets_many: "{{count}} di budget",
      budgets_other: "{{count}} budget",
    },
  },
  bots: {
    title: "Bot",
    explain:
      "Ogni Bot si sposta con un file tutto suo, che contiene istruzioni, memoria, competenze e routine. Chiavi e accessi restano qui.",
    export: "Esporta",
    exportFailed: "Impossibile esportare {{name}}. Riprova.",
    import: "Importa file di un Bot",
  },
  owner: {
    title: "Proprietari",
    you: "Sei tra i proprietari di questa installazione: inviti le persone, modifichi la policy e i budget e rispondi a ciò che i Bot chiedono ai proprietari.",
    member:
      "I proprietari invitano le persone, modificano la policy e i budget e rispondono a ciò che i Bot chiedono loro.",
    unknown: "Al momento non è possibile leggere l’elenco dei proprietari.",
    nobody: "Prima invita qualcuno: solo chi ha un account può diventare proprietario.",
    switch: "{{name}} ha il ruolo di proprietario",
    last: "All’installazione serve almeno un proprietario.",
    made: "Ora {{name}} ha il ruolo di proprietario.",
    removed: "Ora {{name}} ha il ruolo di membro.",
    failed: "Impossibile cambiare il ruolo. Riprova.",
  },
  webhooks: {
    title: "Webhook da rinnovare",
    explain:
      "Una persona che non è più tra i proprietari conosce i segreti di questi webhook e può ancora avviare le routine. Apri ogni webhook, crea un nuovo segreto e incollalo nel servizio che lo chiama.",
    unknown: "Impossibile controllare al momento quali webhook hanno bisogno di un nuovo segreto.",
  },
};
