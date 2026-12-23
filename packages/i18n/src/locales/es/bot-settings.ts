import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Cómo trabaja {{name}}",
  rowNote: "Límites, velocidad y más",
  title: "Cómo trabaja {{name}}",
  intro:
    "Hermes elige un buen valor para cada ajuste. Cámbialos solo si algo no te convence. Los cambios se aplican en el próximo chat nuevo o cuando Hermes vuelve a abrir este.",
  loadError:
    "No se pudieron leer los ajustes. Revisa que Hermes esté en marcha e inténtalo de nuevo.",
  groups: {
    work: "Cuánto trabaja",
    summary: "Resumen de chats largos",
    helpers: "Ayudantes",
    time: "Límites de tiempo",
    speed: "Velocidad",
    channels: "En las apps de mensajería",
  },
  summaryNote: "Estos cambios se aplican desde el próximo mensaje.",
  helpersNote:
    "Los ayudantes son copias del Bot que trabajan a la vez en partes de una tarea grande.",
  known: {
    maxTurns: "Pasos por mensaje",
    maxTurnsNote:
      "Cada herramienta que usa el Bot cuenta como un paso. Al llegar al límite, se detiene.",
    runBudget: "Tiempo por mensaje",
    runBudgetNote: "Cuando el tiempo está por acabarse, se le pide al Bot que vaya terminando.",
    summarize: "Resumir los chats largos",
    summarizeNote:
      "Los mensajes antiguos se convierten en un resumen, así un chat nunca es demasiado largo para el modelo.",
    summarizeAt: "Resumir cuando la memoria del modelo esté",
    summarizeAtNote: "Los modelos con poca memoria esperan a que esté al menos al 75 %.",
    helpersAtOnce: "Ayudantes a la vez",
    helpersAtOnceNote: "Con más ayudantes se termina antes, pero cuesta más.",
    helperSteps: "Pasos por ayudante",
    helperStepsNote: "Al llegar al límite, el ayudante se detiene.",
    questionWait: "Espera de tu respuesta",
    questionWaitNote:
      "Cuando el Bot te hace una pregunta, pasado este tiempo sigue sin tu respuesta.",
    helperIdle: "Espera a un ayudante atascado",
    helperIdleNote: "Si un ayudante no avanza durante este tiempo, se detiene.",
    fast: "Respuestas rápidas",
    fastNote: "Solo algunos modelos pueden responder más rápido, y suele costar más.",
    streaming: "Mostrar las respuestas mientras se escriben",
    streamingNote:
      "Se aplica cuando se reinicia la mensajería. Solo algunas apps pueden mostrarlo.",
    interim: "Contar qué está haciendo",
    interimNote:
      "Mensajes cortos mientras el Bot trabaja, antes de su respuesta final. También en Novogent.",
    footer: "Agregar detalles bajo las respuestas",
    footerNote: "Una línea con el modelo y lo llena que está su memoria.",
  },
  fast: {
    off: "Desactivadas",
    fast: "Siempre",
    auto: "Al inicio de cada respuesta",
    cold: "En la primera respuesta de un chat",
  },
  noLimit: "Sin límite",
  steps_one: "{{count}} paso",
  steps_many: "{{count}} de pasos",
  steps_other: "{{count}} pasos",
  helpers_one: "{{count}} ayudante",
  helpers_many: "{{count}} de ayudantes",
  helpers_other: "{{count}} ayudantes",
  full: "al {{percent}}",
  standard: "Valor predeterminado de Hermes: {{value}}",
  reset: "Volver al valor predeterminado",
  resetNamed: "Volver al valor predeterminado de “{{setting}}”",
  saved: "Se guardó “{{setting}}”.",
  applies: {
    now: "Se aplica desde el próximo mensaje.",
    nextSession: "Se aplica en el próximo chat nuevo o cuando Hermes vuelve a abrir este.",
    messagingRestart: "Se aplica cuando se reinicia la mensajería.",
  },
  undo: "Deshacer",
  undone: "Cambio deshecho. El ajuste vuelve a estar como antes.",
  failed: "No se pudo guardar el ajuste. Inténtalo de nuevo.",
  refused: "Hermes no aceptó este valor.",
  changes: "Historial de cambios",
  advanced: {
    title: "Avanzado",
    note: "Todos los demás ajustes de Hermes, con sus propias palabras. Un valor incorrecto puede hacer que el Bot deje de funcionar.",
    search: "Buscar en todos los ajustes",
    none: "Ningún ajuste coincide con esas palabras.",
    more_one: "Hay {{count}} resultado. Agrega una palabra para acotar la búsqueda.",
    more_many: "Hay {{count}} de resultados. Agrega una palabra para acotar la búsqueda.",
    more_other: "Hay {{count}} resultados. Agrega una palabra para acotar la búsqueda.",
    failed: "No se pudo buscar en los ajustes. Inténtalo de nuevo.",
    elsewhere: "En otra página",
    locked: "Bloqueado",
    secret: "Secreto",
    parts: "Varios valores",
    on: "Activado",
    off: "Desactivado",
    empty: "Vacío",
    value: "Valor",
    listHint: "Uno por línea.",
    anyHint: "Un texto, un número, true o false. Déjalo vacío si no quieres ninguno.",
    notNumber: "Escribe un número.",
    save: "Guardar",
    openPage: "Abrir esa página",
    held: {
      action: "Este ajuste tiene su propio lugar en Novogent y se cambia ahí.",
      secret:
        "Contiene una contraseña o una clave, así que nunca se muestra. Las contraseñas se agregan en la página Contraseñas del Bot.",
      shape: "Este ajuste se compone de varios valores, así que no se puede cambiar aquí.",
      bot: "Un Bot no puede cambiar esto.",
    },
    guard: {
      approvals:
        "Decide qué ejecuta un Bot sin preguntar. Lo define la política operativa de tu empresa.",
      allowedCommands:
        "Los comandos de esta lista se ejecutan sin preguntar. Los agregas tú al responder a lo que pide el Bot.",
      container:
        "Con esto, los comandos del Bot podrían salir del espacio cerrado donde se ejecutan.",
      suggestions: "Novogent no muestra mensajes sugeridos, así que cada uno solo costaría dinero.",
      apiHost: "Esta parte de Hermes la usa el propio Novogent.",
      remoteAccess:
        "Esto abriría otra entrada a la computadora. Quién puede entrar se decide en Ajustes > Acceso remoto.",
      skillWords:
        "Novogent mantiene este valor lo bastante amplio para que el Bot sepa cuándo usar cada habilidad.",
    },
  },
};
