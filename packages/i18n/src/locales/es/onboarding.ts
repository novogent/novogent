import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Omitir",
  welcome: {
    title: "Conoce Novogent",
    body: "Bots que trabajan para ti, en tu propia computadora.",
    start: "Empezar",
  },
  look: {
    title: "Ponlo a tu gusto",
    body: "Elige un idioma y una apariencia. Cámbialos cuando quieras en Ajustes.",
    detected: "Es el idioma de este dispositivo.",
    fallback: "Novogent aún no habla el idioma de este dispositivo, así que empieza en inglés.",
    continue: "Continuar",
  },
  ready: {
    title: "Preparando todo",
    body: "Novogent se está conectando con Hermes.",
    slow: "Sigue en proceso. El primer inicio puede tardar un par de minutos.",
    failedTitle: "No hay conexión con Hermes",
    failedBody:
      "El servidor de Novogent no logra conectarse con Hermes. Revisa que Hermes esté en marcha e inténtalo de nuevo.",
    retry: "Reintentar",
    later: "Omitir por ahora",
  },
  connect: {
    title: "Conecta un modelo",
    body: "Tus Bots necesitan un modelo para pensar. Cámbialo cuando quieras en Ajustes.",
    checking: "Revisando que Hermes pueda usarlo…",
    unusable:
      "{{name}} se conectó, pero Hermes aún no puede usarlo. Prueba de otra forma, u omite este paso y resuélvelo en Ajustes.",
    unusableUnnamed:
      "El servicio se conectó, pero Hermes aún no puede usarlo. Prueba de otra forma, u omite este paso y resuélvelo en Ajustes.",
    unreachable:
      "No hay conexión con Hermes para revisar el modelo. Revisa que esté en marcha e inténtalo de nuevo.",
    localUnsupported: "Este Hermes no puede ejecutar modelos en este servidor. Elige otra forma.",
    localEmpty: "Hermes no tiene modelos que quepan en este servidor. Elige otra forma.",
    localStarting: "Iniciando la descarga…",
  },
  name: {
    title: "¿Cómo se va a llamar tu Bot?",
    body: "Es el primer Bot con el que vas a hablar. Cámbiale el nombre cuando quieras.",
  },
  purpose: {
    title: "¿Para qué quieres usar Novogent?",
    body: "Tu elección define el menú y el primer chat con tu Bot. En cualquier caso, tendrás todas las funciones.",
    personal: {
      title: "Asistente personal",
      body: "Planificar mi día y no olvidar mis pendientes.",
    },
    study: {
      title: "Estudio e investigación",
      body: "Organizar mis lecturas y seguir lo que aprendo.",
    },
    freelance: {
      title: "Trabajo independiente y proyectos",
      body: "Llevar los proyectos de mis clientes y sus fechas de entrega.",
    },
    company: {
      title: "Empresa y equipo",
      body: "Repartir el trabajo entre mi equipo y los Bots.",
    },
    custom: {
      title: "Otra cosa",
      body: "Contarle a mi Bot lo que tengo en mente.",
    },
  },
  done: {
    title: "{{name}} ya puede empezar",
    body: "Cuéntale a tu Bot con qué quieres que te ayude primero.",
    meet: "Conocer a {{name}}",
    needsModel: "Conecta un modelo en Ajustes para que tu Bot pueda responder.",
    start: "Empezar a chatear",
    lookFailed: "No se pudo dar su nombre y su aspecto al Bot principal. Cámbialos en su página.",
    setupFailed:
      "{{name}} no pudo iniciar la conversación. Inténtalo de nuevo u omite este paso para abrir el chat.",
  },
  arrived: {
    title_one: "Tu Bot ya está aquí",
    title_many: "Tus Bots ya están aquí",
    title_other: "Tus Bots ya están aquí",
    withChats: "{{who}}, con todos sus chats.",
    ready_one: "{{who}} ya puede chatear contigo.",
    ready_many: "{{who}} ya pueden chatear contigo.",
    ready_other: "{{who}} ya pueden chatear contigo.",
    more_one: "{{count}} más",
    more_many: "{{count}} más",
    more_other: "{{count}} más",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_many: "{{count}} de Bots",
    bots_other: "{{count}} Bots",
    chats_one: "{{count}} chat",
    chats_many: "{{count}} de chats",
    chats_other: "{{count}} chats",
    chatsCapped: "Más de 100 chats",
    openChat: "Empezar a chatear",
    openRoster: "Ver tus Bots",
  },
  waiting: {
    title: "Tu espacio de trabajo aún se está configurando",
    body: "La persona que instaló Novogent aún no ha terminado. Cuando lo haga, esta página avanza sola.",
    model: "Falta un modelo con el que piensen los Bots.",
    bot: "El Bot principal aún se está preparando.",
    lookAround: "Echar un vistazo mientras tanto",
  },
};
