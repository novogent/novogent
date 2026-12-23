import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Mutare și predare",
  intro: "Mută acest spațiu de lucru în altă instalare Novogent sau predă-l altcuiva.",
  settings: {
    title: "Setările spațiului de lucru",
    explain:
      "Politica operațională, obiectivele și proiectele, cui raportează fiecare Bot și de ce se ocupă, plus bugetele, toate într-un singur fișier. Alt Novogent le importă ca modificări făcute de proprietar, fiecare în istoricul modificărilor și cu posibilitatea de anulare. Persoanele, funcțiile și istoricul rămân aici.",
    export: "Exportă setările",
    exporting: "Se exportă…",
    exportFailed: "Nu s-au putut exporta setările. Încearcă din nou.",
    import: "Importă setări",
    importing: "Se importă…",
    ownerOnly: "Doar proprietarul poate importa setări.",
    notSettings: "Acesta nu este un fișier de setări Novogent.",
    tooLong: "Politica operațională din fișier este prea lungă pentru instrucțiunile Boților.",
    unreachable:
      "Datele Boților nu pot fi citite momentan, așa că nu s-a importat nimic. Încearcă din nou peste puțin timp.",
    importFailed: "Nu s-au putut importa setările. Încearcă din nou.",
    done: "Setări importate.",
    broughtIn: "S-au importat: {{list}}.",
    nothing: "Spațiul de lucru are deja aceste setări.",
    match:
      "Încă nu s-a modificat nimic. Alege aici câte un Bot diferit pentru fiecare Bot din fișier. Boții cu același ID primesc direct setările din fișier.",
    choose: "Alege un Bot",
    notEnough:
      "Nu sunt destui Boți disponibili. Conectează computerele lor sau importă fișierele Boților care lipsesc, apoi alege din nou fișierul de setări.",
    cycle: "Așa, Boții ar ajunge să raporteze în cerc. Verifică Boții aleși și organigrama.",
    summary: {
      policy: "politica operațională",
      goals_one: "un obiectiv",
      goals_few: "{{count}} obiective",
      goals_other: "{{count}} de obiective",
      projects_one: "un proiect",
      projects_few: "{{count}} proiecte",
      projects_other: "{{count}} de proiecte",
      bots_one: "locul în organigramă al unui Bot",
      bots_few: "locul în organigramă pentru {{count}} Boți",
      bots_other: "locul în organigramă pentru {{count}} de Boți",
      budgets_one: "un buget",
      budgets_few: "{{count}} bugete",
      budgets_other: "{{count}} de bugete",
    },
  },
  bots: {
    title: "Boți",
    explain:
      "Fiecare Bot se mută în propriul fișier, cu instrucțiunile, memoria, competențele și rutinele lui. Cheile și conturile conectate rămân aici.",
    export: "Exportă",
    exportFailed: "Nu s-a putut exporta Botul {{name}}. Încearcă din nou.",
    import: "Importă un Bot din fișier",
  },
  owner: {
    title: "Proprietari",
    you: "Ai rolul de proprietar în această instalare: inviți persoane, modifici politica și bugetele și răspunzi la întrebările Boților pentru proprietari.",
    member:
      "Proprietarii invită persoane, modifică politica și bugetele și răspund la întrebările pe care Boții le au pentru ei.",
    unknown: "Lista proprietarilor nu poate fi citită momentan.",
    nobody: "Întâi invită pe cineva: doar o persoană cu cont poate deveni proprietar.",
    switch: "{{name}} are rolul de proprietar",
    last: "Instalarea are nevoie de cel puțin un proprietar.",
    made: "{{name}} are acum rolul de proprietar.",
    removed: "{{name}} are acum rolul de membru.",
    failed: "Nu s-a putut schimba rolul. Încearcă din nou.",
  },
  webhooks: {
    title: "Webhookuri de reînnoit",
    explain:
      "Cineva care nu mai este proprietar cunoaște secretele acestor webhookuri și încă poate porni rutinele. Deschide-le pe rând, creează un secret nou și lipește-l în serviciul care apelează webhookul.",
    unknown: "Momentan nu se poate verifica ce webhookuri au nevoie de un secret nou.",
  },
};
