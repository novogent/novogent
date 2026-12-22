import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Viste",
  intro:
    "Pagine che i tuoi Bot hanno registrato per mostrare un certo tipo di risultato sempre allo stesso modo. Ogni risposta conserva i propri dati, quindi resta com’era anche se la vista cambia.",
  rowDetail: "Come i Bot mostrano i risultati che si ripetono",
  count_one: "{{count}} vista",
  count_many: "{{count}} di viste",
  count_other: "{{count}} viste",
  empty:
    "Non ci sono ancora viste. Chiedi a un Bot di mostrare un risultato sempre allo stesso modo, per esempio i risultati degli annunci per campagna, e la registrerà qui.",
  loadError: "Impossibile caricare le viste.",
  sample: "Con i dati di esempio",
  name: "Nome nelle risposte",
  fields: "Dati che legge",
  by: "Registrata da {{name}}",
  changed: "Ultima modifica: {{when}}",
  someone: "qualcuno",
  remove: "Rimuovi",
  removed: "Hai rimosso {{view}}. Le risposte che la usano già la conservano.",
  removeFailed: "Impossibile rimuovere la vista.",
  recentChanges: "Ultime modifiche alle viste",
  ready: {
    title: "Viste già pronte",
    note: "Aggiungine una e tutti i Bot potranno usarla per i loro risultati.",
    add: "Aggiungi",
    added: "Hai aggiunto {{view}}. Ora possono usarla tutti i Bot.",
    addFailed: "Impossibile aggiungere la vista {{view}}. Riprova.",
  },
};
