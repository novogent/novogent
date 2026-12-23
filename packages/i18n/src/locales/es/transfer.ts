import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Mover y traspasar",
  intro:
    "Mueve este espacio de trabajo a otra instalación de Novogent o traspásalo a otra persona.",
  settings: {
    title: "Ajustes del espacio de trabajo",
    explain:
      "La política operativa, los objetivos y proyectos, de quién depende cada Bot y de qué se encarga, y los presupuestos, todo en un archivo. Otro Novogent lo importa como cambios de su propietario: cada uno queda en el historial de cambios y se puede deshacer. Las personas, sus funciones y el historial se quedan aquí.",
    export: "Exportar ajustes",
    exporting: "Exportando…",
    exportFailed: "No se pudieron exportar los ajustes. Inténtalo de nuevo.",
    import: "Importar ajustes",
    importing: "Importando…",
    ownerOnly: "Solo un propietario puede importar ajustes.",
    notSettings: "Ese no es un archivo de ajustes de Novogent.",
    tooLong:
      "La política operativa de ese archivo es demasiado larga para las instrucciones de los Bots.",
    unreachable:
      "Ahora no se pueden leer los Bots, así que no se importó nada. Inténtalo de nuevo en un momento.",
    importFailed: "No se pudieron importar los ajustes. Inténtalo de nuevo.",
    done: "Ajustes importados.",
    broughtIn: "Se importó: {{list}}.",
    nothing: "Este espacio de trabajo ya tiene estos ajustes.",
    match:
      "Aún no ha cambiado nada. Elige aquí un Bot distinto para cada Bot del archivo. Los Bots cuyo ID coincide reciben sus ajustes del archivo.",
    choose: "Elige un Bot",
    notEnough:
      "No hay suficientes Bots disponibles. Conecta sus computadoras o importa los archivos de los Bots que faltan, y vuelve a elegir el archivo de ajustes.",
    cycle:
      "Con estas dependencias se formaría un círculo. Revisa los Bots elegidos y el organigrama.",
    summary: {
      policy: "la política operativa",
      goals_one: "{{count}} objetivo",
      goals_many: "{{count}} de objetivos",
      goals_other: "{{count}} objetivos",
      projects_one: "{{count}} proyecto",
      projects_many: "{{count}} de proyectos",
      projects_other: "{{count}} proyectos",
      bots_one: "de quién depende y de qué se encarga {{count}} Bot",
      bots_many: "de quién dependen y de qué se encargan {{count}} de Bots",
      bots_other: "de quién dependen y de qué se encargan {{count}} Bots",
      budgets_one: "{{count}} presupuesto",
      budgets_many: "{{count}} de presupuestos",
      budgets_other: "{{count}} presupuestos",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Cada Bot se mueve en su propio archivo, con sus instrucciones, memoria, habilidades y rutinas. Las claves y los inicios de sesión se quedan aquí.",
    export: "Exportar",
    exportFailed: "No se pudo exportar el Bot {{name}}. Inténtalo de nuevo.",
    import: "Importar un archivo de Bot",
  },
  owner: {
    title: "Propietarios",
    you: "Tienes el rol de propietario en esta instalación: invitas a personas, cambias la política y los presupuestos, y respondes lo que los Bots preguntan a los propietarios.",
    member:
      "Los propietarios invitan a personas, cambian la política y los presupuestos, y responden lo que les preguntan los Bots.",
    unknown: "Ahora no se pueden leer los propietarios.",
    nobody: "Primero invita a alguien: solo una persona con cuenta puede ser propietaria.",
    switch: "{{name}} tiene el rol de propietario",
    last: "La instalación necesita al menos un propietario.",
    made: "{{name}} ahora tiene el rol de propietario.",
    removed: "{{name}} ahora tiene el rol de miembro.",
    failed: "No se pudo cambiar. Inténtalo de nuevo.",
  },
  webhooks: {
    title: "Webhooks por renovar",
    explain:
      "Alguien que ya no tiene el rol de propietario conoce los secretos de estos webhooks y aún puede iniciar las rutinas. Abre cada uno, crea un secreto nuevo y pégalo en el servicio que lo llama.",
    unknown: "Ahora no se puede revisar qué webhooks necesitan un secreto nuevo.",
  },
};
