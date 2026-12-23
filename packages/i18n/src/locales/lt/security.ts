import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Prisijungimas ir sauga",
  loadFailed: "Nepavyko įkelti. Bandykite dar kartą.",
  confirm: {
    title: "Patvirtinkite, kad tai jūs",
    body: "Saugumo sumetimais prieš tęsdami prisijunkite iš naujo.",
    passkey: "Patvirtinti su prieigos raktu",
    password: "Slaptažodis",
    submit: "Patvirtinti su slaptažodžiu",
    working: "Tikrinama…",
  },
  passkeys: {
    title: "Prieigos raktai",
    footer:
      "Su prieigos raktu prisijungiate piršto atspaudu, veidu arba įrenginio PIN kodu. Jis veikia pagrindiniu šios darbo erdvės adresu.",
    unnamed: "Prieigos raktas",
    added: "Pridėta: {{date}}",
    empty: "Prieigos raktų dar nėra",
    add: "Pridėti prieigos raktą",
    adding: "Laukiama prieigos rakto…",
    remove: "Pašalinti",
    lastWayIn:
      "Prieš pašalindami vienintelį prieigos raktą, pridėkite slaptažodį arba kitą prieigos raktą.",
    notHere: "Šiame lange arba šiuo adresu prieigos raktai neveikia.",
  },
  password: {
    title: "Slaptažodis",
    footer:
      "Slaptažodį naudokite ten, kur neveikia prieigos raktai, pavyzdžiui, darbalaukio programoje.",
    isSet: "Nustatyta",
    none: "Nėra",
    setUp: "Nustatyti atsarginį slaptažodį",
    change: "Pakeisti slaptažodį",
    current: "Dabartinis slaptažodis",
    new: "Naujas slaptažodis",
    save: "Išsaugoti slaptažodį",
    saving: "Išsaugoma…",
    saved: "Slaptažodis išsaugotas.",
    changed: "Slaptažodis pakeistas. Kiti jūsų įrenginiai atjungti.",
    cancel: "Atšaukti",
  },
  devices: {
    title: "Įrenginiai",
    footer:
      "Atjungus įrenginį, jame nebebūsite prisijungę. Vėliau jame galėsite prisijungti iš naujo.",
    thisDevice: "Šis įrenginys",
    lastActive: "Paskutinį kartą naudota: {{time}}",
    desktop: "„Novogent“ darbalaukio programa",
    unknown: "Nežinomas įrenginys",
    signOut: "Atjungti",
    signOutOthers: "Atjungti visus kitus įrenginius",
  },
};
