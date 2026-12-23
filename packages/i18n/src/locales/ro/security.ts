import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Conectare și securitate",
  loadFailed: "Pagina nu s-a putut încărca. Încearcă din nou.",
  confirm: {
    title: "Confirmă că ești tu",
    body: "Pentru siguranța ta, conectează-te din nou înainte să continui.",
    passkey: "Confirmă cu o cheie de acces",
    password: "Parolă",
    submit: "Confirmă cu parola",
    working: "Se verifică…",
  },
  passkeys: {
    title: "Chei de acces",
    footer:
      "Cu o cheie de acces te conectezi folosind amprenta, fața sau codul PIN al dispozitivului. Funcționează la adresa principală a acestui spațiu de lucru.",
    unnamed: "Cheie de acces",
    added: "Adăugată pe {{date}}",
    empty: "Nicio cheie de acces încă",
    add: "Adaugă o cheie de acces",
    adding: "Se așteaptă cheia de acces…",
    remove: "Elimină",
    lastWayIn:
      "Adaugă o parolă sau altă cheie de acces înainte să o elimini pe singura pe care o ai.",
    notHere: "Cheile de acces nu funcționează în această fereastră sau la această adresă.",
  },
  password: {
    title: "Parolă",
    footer:
      "Folosește parola unde nu funcționează cheile de acces, de exemplu în aplicația desktop.",
    isSet: "Setată",
    none: "Fără",
    setUp: "Setează o parolă de rezervă",
    change: "Schimbă parola",
    current: "Parola actuală",
    new: "Parola nouă",
    save: "Salvează parola",
    saving: "Se salvează…",
    saved: "Parola s-a salvat.",
    changed: "Parola s-a schimbat. Celelalte dispozitive ale tale au fost deconectate.",
    cancel: "Anulează",
  },
  devices: {
    title: "Dispozitive",
    footer: "Un dispozitiv deconectat nu mai are acces la cont până la o nouă conectare.",
    thisDevice: "Acest dispozitiv",
    lastActive: "Ultima activitate: {{time}}",
    desktop: "Aplicația desktop Novogent",
    unknown: "Dispozitiv necunoscut",
    signOut: "Deconectează",
    signOutOthers: "Deconectează toate celelalte dispozitive",
  },
};
