import type { Translated } from "../../translation";

export const voice: Translated = {
  title: "Voce",
  linkWord: "linkul",
  language: {
    title: "Limba în care vorbesc",
    note: "Boții ascultă înregistrările și apelurile tale în această limbă și răspund în limba în care vorbești. În timpul unui apel o poți schimba oricând sau îi poți cere Botului să o schimbe.",
    app: "La fel ca aplicația ({{language}})",
    auto: "Detectează de fiecare dată",
    autoShort: "Automat",
    call: "Limba în care vorbești: {{language}}",
  },
  dictate: "Vorbește în loc să scrii",
  dictation: {
    listening: "Te ascultă…",
    working: "Se transformă în text…",
    done: "Gata, transformă în text",
    cancel: "Anulează",
    level: "Nivelul microfonului",
    sendNote: "Trimite ca mesaj vocal",
    sending: "Se trimite mesajul vocal…",
  },
  note: {
    label: "Mesaj vocal",
    play: "Redă mesajul vocal",
    pause: "Pune mesajul vocal pe pauză",
    failed: "Mesajul vocal nu s-a putut reda. Încearcă din nou.",
  },
  readAloud: "Citește cu voce tare",
  stopReading: "Oprește citirea",
  listen: "Ascultă",
  listenTo: "Ascultă: {{name}}",
  problems: {
    micDenied:
      "Novogent nu poate folosi microfonul. Permite-l pentru acest site din setările browserului, apoi încearcă din nou.",
    micMissing: "Nu s-a găsit niciun microfon. Conectează unul, apoi încearcă din nou.",
    micBusy: "Altă aplicație folosește microfonul. Închide-o, apoi încearcă din nou.",
    micInsecure:
      "Browserele permit microfonul doar pe pagini securizate. Deschide Novogent prin https, apoi încearcă din nou.",
    micFailed: "Microfonul nu s-a putut porni. Încearcă din nou.",
    notSetUp: "Dictarea nu este configurată încă. Poți scrie în continuare.",
    nothingHeard: "Nu s-a auzit nimic. Încearcă din nou, puțin mai aproape de microfon.",
    tooLong: "Înregistrarea a fost prea lungă. Încearcă una mai scurtă.",
    notHeard: "Înregistrarea nu s-a putut transforma în text. Încearcă din nou.",
    noteNotSent: "Mesajul vocal nu s-a trimis. Încearcă din nou.",
    cantSpeak: "{{name}} nu poate vorbi încă. Alege o voce în Setări.",
    notSpoken: "Textul nu s-a putut citi cu voce tare. Îl găsești scris în conversație.",
  },
  calls: {
    title: "Apeluri",
    saved: "Modul de apel s-a salvat pentru {{name}} · {{mode}}",
    savedAll: "Modul de apel s-a salvat pentru toți Boții · {{mode}}",
    now: "Următorul apel cu {{name}} · {{mode}}",
    failed: "Modul de apel nu s-a putut salva. Încearcă din nou.",
    partial:
      "Modul de apel nu s-a putut seta pentru toți Boții. Este posibil ca la unii să se fi schimbat.",
    modes: {
      chained: "Pe rând",
      auto: "Voce live, când este una pregătită",
      "gpt-live": "GPT-Live",
      "grok-live": "Grok Voice",
      "gemini-live": "Gemini Live",
      "elevenlabs-live": "ElevenLabs Realtime",
    },
    notes: {
      chained: "Botul te ascultă de fiecare dată până la capăt și răspunde cu vocea lui.",
      auto: "O voce live care are cheia configurată sau, dacă nu există niciuna, pe rând.",
      "gpt-live":
        "Vocea live de la OpenAI vorbește cu tine și îi transmite Botului fiecare cerere.",
      "grok-live": "Vocea live de la xAI vorbește cu tine și îi transmite Botului fiecare cerere.",
      "gemini-live":
        "Vocea live de la Google vorbește cu tine și îi transmite Botului fiecare cerere.",
      "elevenlabs-live":
        "Vocea live de la ElevenLabs vorbește cu tine și îi transmite Botului fiecare cerere.",
    },
    needs: {
      "gpt-live": "Are nevoie de o cheie OpenAI sau de conectarea la ChatGPT, din Modele.",
      "grok-live": "Are nevoie de o cheie xAI sau de conectarea la xAI, din Modele.",
      "gemini-live": "Are nevoie de o cheie Google Gemini, din Modele.",
      "elevenlabs-live": "Are nevoie de o cheie ElevenLabs: alege mai sus vocea ElevenLabs.",
    },
  },
  sheet: {
    description:
      "Cum te aude și cum vorbește {{name}} în apeluri, la dictare și la citirea cu voce tare.",
    everyBot: "Aplică la toți Boții",
    only: "Alegerile pentru voce și apeluri se aplică doar pentru {{name}}.",
    all: "Alegerile se aplică Boților de pe toate computerele. Bifele arată ce folosește {{name}}.",
    options: {
      hermes: "Vocea Hermes",
      openai: "OpenAI API",
      elevenlabs: "ElevenLabs API",
    },
    notes: {
      hermes: "Gratuită, fără cont",
      openai: "Taxată de OpenAI pentru fiecare minut ascultat și vorbit",
      elevenlabs: "Cea mai naturală, taxată de ElevenLabs",
    },
    other: "Configurată în Hermes",
    otherNote: "O voce aleasă de cineva direct în Hermes",
    inUse: "În uz",
    addKey: "Adaugă cheia",
    setUp: "Configurează",
    settingUp: "Se configurează…",
    settingUpNote:
      "Se instalează recunoașterea vocală pe computerul pe care rulează {{name}}. Poate dura câteva minute și continuă și dacă ieși de aici.",
    needsSetupNote:
      "Ca să te audă, {{name}} are nevoie de o configurare pe computerul său, o singură dată.",
    cantHear: "Nu aude încă",
    cantSpeak: "Nu vorbește încă",
    details: "{{name}} · aude cu: {{hearing}} · vorbește cu: {{speaking}}",
    nothing: "încă nimic",
    keyLabel: "Cheie {{name}}",
    keyPlaceholder: "Lipește cheia",
    showKey: "Afișează cheia",
    hideKey: "Ascunde cheia",
    useKey: "Folosește această cheie",
    useKeyAll: "Folosește pentru toți Boții",
    checking: "Se verifică…",
    keyPrivacy: "Hermes salvează cheia doar pentru {{name}}. Novogent nu o mai afișează.",
    keyPrivacyAll:
      "Hermes salvează cheia pentru toți Boții de pe toate computerele. Novogent nu o mai afișează.",
    keyRejected: "Cheia nu a funcționat. Verific-o și lipește-o din nou.",
    keyNeeded: "Lipește întâi o cheie pentru această voce.",
    failed: "Vocea nu s-a putut schimba. Încearcă din nou.",
    partial:
      "Vocea nu s-a putut seta pentru toți Boții. Este posibil ca la unii să se fi schimbat.",
    partialKey:
      "Vocea nu s-a putut seta pentru toți Boții. Este posibil ca unii să fi primit cheia.",
    saved: "Vocea s-a salvat pentru {{name}} · {{voice}}",
    savedAll: "Vocea s-a salvat pentru toți Boții · {{voice}}",
    hello: "Bună, sunt {{name}}. Așa sună vocea mea.",
    member: "Vocea o alege persoana care a instalat Novogent.",
    loadError:
      "Setările de voce nu se pot citi. Verifică dacă Hermes rulează, apoi încearcă din nou.",
  },
};
