import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "sí",
    no: "no",
    cancelled:
      "Detenido. Los pasos terminados se quedan como están; vuelve a ejecutar el comando para continuar.",
    needsAnswer:
      "Falta la respuesta a “{{question}}”. Ejecuta el comando en una terminal o da la respuesta como opción (novogent help).",
  },
  companion: {
    title: "Conectar Hermes a un espacio de trabajo existente",
    origin:
      "Escribe la dirección HTTPS del espacio de trabajo. En el propio servidor puedes usar http://127.0.0.1 con el puerto del servidor.",
    name: "Ponle un nombre a la instalación de Hermes de esta computadora. Usa el mismo nombre para volver a conectarla.",
    invalidName:
      "Usa de 1 a 32 letras minúsculas de la “a” a la “z”, dígitos o guiones. Empieza con una letra o un dígito.",
    invalidOrigin:
      "Escribe solo la dirección del espacio de trabajo. Una conexión remota requiere HTTPS.",
    secret:
      "Escribe el código de vinculación de un solo uso que aparece en Ajustes > Servidor, en tu espacio de trabajo.",
    code: "Escribe el código de vinculación completo.",
    restore:
      "¿Restaurar en esta computadora una instalación de Hermes perdida a partir de una copia de seguridad del espacio de trabajo?",
    renewCode:
      "En Ajustes > Servidor, renueva el código de la instalación perdida y escríbelo aquí. El código identifica el espacio de trabajo.",
    backupFile: "Escribe la ruta completa de la copia .age del propietario en esta computadora.",
    invalidFile: "Escribe la ruta completa de un archivo .age que exista.",
    installation:
      "Copia el ID de la instalación perdida desde Ajustes > Servidor y escríbelo aquí.",
    invalidInstallation: "Escribe el ID completo de la instalación, con sus guiones.",
    restoring: "Restaurando la instalación de Hermes elegida",
    restoreFailed:
      "No se pudo restaurar esta instalación. Revisa la copia, el espacio de trabajo y el ID de la instalación. Para cambiar el destino, usa un nombre nuevo.",
    incomplete:
      "Esta carpeta ya contiene datos. Para restaurar la copia, empieza de nuevo con un nombre sin usar.",
    retry:
      "Esta instalación espera la vinculación. Abre el instalador, usa el mismo nombre y la misma dirección del espacio de trabajo, y renueva el código de esta instalación en Ajustes > Servidor.",
    foreign: "Este nombre pertenece a otro espacio de trabajo. Elige uno nuevo.",
    busy: "Esta instalación de Hermes ya se está vinculando o está en mantenimiento. Espera a que termine.",
    protected:
      "Esta carpeta contiene otras instalaciones de Hermes. Quita Novogent sin eliminar sus datos.",
    options:
      "El mantenimiento de esta conexión no requiere actualizar Hermes ni eliminar sus datos. Quita --hermes y --purge.",
    missing:
      "No hay ninguna instalación vinculada con ese nombre. Revisa el nombre o vuelve a vincular Hermes.",
    incompatible:
      "Esta instalación necesita Hermes {{min}} o posterior y su cliente del gateway. Revisa la versión instalada en esta computadora.",
    working:
      "No se pudo confirmar que los Bots estén libres. Revisa Hermes y espera a que termine el trabajo en curso.",
    older:
      "Este paquete es anterior a la versión instalada. Usa rollback con el mismo nombre de instalación.",
    affected: "Este cambio afecta a {{bots}} en {{name}}.",
    maintained: "{{name}} volvió a conectarse al espacio de trabajo con Novogent {{version}}.",
    removed:
      "Se quitaron el servicio de conexión y las versiones instaladas. La carpeta de Hermes, la vinculación y el espacio de trabajo siguen intactos.",
    maintenanceFailed:
      "El mantenimiento falló. Revisa los archivos de esta instalación y la conexión con el espacio de trabajo antes de volver a intentarlo.",
    recovered:
      "Se restauró la versión anterior. Vuelve a ejecutar el comando para reintentar el cambio.",
    recoveryFailed:
      "No se pudo completar la recuperación. Revisa Hermes y la conexión con el espacio de trabajo, y luego ejecuta repair con el mismo nombre.",
    unavailable: "Esta computadora no puede ejecutar un servicio en segundo plano.",
    pairing: "Revisando el espacio de trabajo y la instalación de Hermes",
    failed:
      "No se pudo verificar la conexión. Revisa la dirección y pide un código nuevo a un propietario del espacio de trabajo.",
    done: "Hermes quedó vinculado. Consulta en Ajustes > Servidor el estado de las comprobaciones de acceso.",
  },
  help: {
    companion: "Conecta otra instalación de Hermes a un espacio de trabajo existente",
    usage: "Uso: novogent <command> [opciones]",
    onboard: "Instala Novogent en esta computadora o repite la instalación",
    doctor: "Revisa esta computadora, su Hermes y la instalación sin cambiar nada",
    repair: "Vuelve a buscar Hermes y corrige lo que impide que Novogent se conecte con él",
    status: "Muestra la instalación y si responde",
    control: "Inicia, detiene o reinicia el servidor (y su túnel)",
    logs: "Muestra la salida del servidor; -f la sigue en vivo, --tunnel muestra la del túnel",
    update:
      "Instala esta versión y reinicia; actualiza antes Hermes si esta versión lo necesita o con --hermes",
    updateCheck:
      "Prueba la actualización en una copia de los datos y dice qué haría; la versión en marcha se queda como está",
    rollback: "Vuelve a la versión instalada antes de esta",
    connect: "Cambia cómo se accede a Novogent",
    quick:
      "Abre una dirección pública temporal, sin cuenta de Cloudflare, hasta que presiones Ctrl+C",
    serve: "Ejecuta el servidor en esta terminal (es lo que ejecuta el servicio)",
    uninstall: "Quita los servicios y las versiones instaladas; --purge elimina también los datos",
    backup: "Hace ahora una copia de toda la instalación, igual que una copia programada",
    restore:
      "Reemplaza los datos de esta instalación por los de una copia de seguridad; pide su clave de recuperación",
    options: "Opciones:",
    home: "La carpeta de la instalación (de forma predeterminada, ~/.novogent)",
    lang: "El idioma de estos mensajes",
    yes: "No pregunta nada y usa la respuesta predeterminada de cada pregunta",
    access: "Cómo se accede a Novogent, sin preguntar",
    memory: "Prepara o no Honcho, el servicio de memoria, en Docker, sin preguntar",
  },
  system: {
    title: "Esta computadora",
    checking: "Revisando esta computadora",
    checked: "Computadora revisada",
    lowMemory:
      "Esta computadora tiene menos de 2 GB de memoria RAM. Los Bots pueden ir lentos o detenerse.",
    lowDisk: "Quedan menos de 5 GB libres en el disco.",
    inContainer:
      "Esto parece un contenedor. En un contenedor es más sencillo usar la imagen de Novogent (deploy/docker).",
  },
  node: {
    looking: "Buscando el Node que ejecuta el servidor de Novogent",
    hermes: "Node {{version}} de Hermes",
    system: "Node {{version}} de esta computadora ({{path}})",
    installing: "Pidiendo a Hermes que instale su Node",
    installFailed: "Hermes no pudo instalar su Node (código de salida {{code}}).",
    missing:
      "Ni Hermes ni esta computadora tienen Node {{min}} o posterior, y Hermes no pudo instalarlo.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Memoria RAM: {{free}} GB libres de {{total}} GB",
    disk: "Disco: {{free}} GB libres",
    service: "Servicios en segundo plano: {{manager}}",
    serviceNone:
      "No hay gestor de servicios en segundo plano; Novogent solo funciona mientras una terminal lo mantenga abierto",
    linger:
      "Los servicios de {{user}} se detienen al cerrar sesión. Para que Novogent siga en marcha, ejecuta una vez: sudo loginctl enable-linger {{user}}",
    container: "En marcha dentro de un contenedor",
    root: "En marcha como root. Una cuenta normal es más segura para los Bots.",
    tools: "Encontrado: {{tools}}",
    hermesNone: "Hermes no está en esta computadora",
    hermesBroken: "no funciona: {{error}}",
    hermesMethod: "instalado con {{method}} en {{dir}}",
    hermesOld: "anterior a {{min}}, la versión más antigua de Hermes que admite Novogent",
    hermesNoClient: "este Hermes no tiene cliente del gateway para Node; actualízalo",
    hermesDesktop: "La app de escritorio de Hermes está instalada: {{path}}",
    hermesContainer: "Hay un contenedor de Hermes en marcha: {{name}}",
    homeMissing: "{{path}} aún no existe",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agente: {{names}}",
    homeProfiles_many: "{{count}} de agentes: {{names}}",
    homeProfiles_other: "{{count}} agentes: {{names}}",
    homeModel: "Modelo: {{model}} ({{provider}})",
    homeNoModel: "Aún no hay un modelo elegido",
    homeGatewayUp: "Gateway en marcha (v{{version}})",
    homeGatewayDown: "El gateway no está en marcha",
    homePluginOn: "El plugin de Novogent está activado ({{target}})",
    homePluginOff: "El plugin de Novogent está enlazado, pero desactivado ({{target}})",
    homeBotMode: "Ya contiene los Bots de Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Buscando Hermes",
    shared:
      "Se detuvo porque cambiar Hermes podría interrumpir el trabajo en {{names}}. Revisa qué instalaciones comparten Hermes antes de actualizarlo o repararlo.",
    unknown: "una instalación local sin identificar",
    found_one: "Se encontró {{count}} instalación de Hermes",
    found_many: "Se encontraron {{count}} de instalaciones de Hermes",
    found_other: "Se encontraron {{count}} instalaciones de Hermes",
    oldQuestion: "Hermes {{version}} es anterior a {{min}}. ¿Qué quieres hacer?",
    update: "Actualizar este Hermes",
    install: "Instalar un Hermes nuevo con su instalador oficial",
    stop: "Detener aquí",
    stopHint: "Instala Hermes por tu cuenta y vuelve a ejecutar esto",
    missingQuestion:
      "En esta computadora no hay un Hermes que Novogent pueda usar. ¿Instalarlo ahora?",
    namedBroken:
      "El Hermes elegido para Novogent no funciona ({{bin}}: {{problem}}). No se cambió nada. Repara ese Hermes o elige otro, y vuelve a ejecutar esto.",
    namedNoClient:
      "El Hermes elegido para Novogent ({{bin}}) no tiene un cliente del gateway que Novogent pueda usar. No se cambió nada. Actualiza ese Hermes o elige otro, y vuelve a ejecutar esto.",
    stopped: "Detenido. Instala Hermes ({{url}}) y vuelve a ejecutar novogent onboard.",
    stopped_app:
      "Detenido. Instala Hermes ({{url}}) y vuelve a instalar Novogent en esta computadora.",
    updating: "Actualizando Hermes con su propio actualizador",
    updateFailed: "La actualización de Hermes terminó con el código {{code}}.",
    installing: "Ejecutando el instalador de Hermes ({{url}})",
    installFailed: "El instalador de Hermes terminó con el código {{code}}.",
    installed: "Hermes instalado",
    notSettled:
      "Después de instalar y actualizar, sigue sin haber un Hermes que Novogent pueda usar. Consulta novogent doctor.",
    notSettled_app:
      "Después de instalar y actualizar, sigue sin haber un Hermes que Novogent pueda usar. En el menú, abre Novogent en esta computadora > Revisar esta computadora.",
    preparing: "Preparando el Hermes del espacio de trabajo",
    prepared: "Hermes listo",
  },
  home: {
    title: "Carpetas de Hermes",
    question: "¿Dónde quieres alojar los Bots del espacio de trabajo?",
    separate: "En una carpeta de Hermes propia (recomendado)",
    separateHint: "{{path}}; tu Hermes se queda como está",
    existing: "En tu Hermes",
    existingHint_one: "{{path}}; su {{count}} agente se convierte en Bot",
    existingHint_many: "{{path}}; sus {{count}} de agentes se convierten en Bots",
    existingHint_other: "{{path}}; sus {{count}} agentes se convierten en Bots",
    existingNew: "{{path}}, que se crea ahora",
    sharedGateway: "El gateway de tu Hermes está en marcha; Novogent también lo usa.",
  },
  workspace: {
    question: "Carpeta para los archivos y proyectos de los Bots",
    absolute:
      "Escribe una ruta completa: que empiece con / o, en Windows, con la letra de una unidad.",
    inRepository:
      "{{repository}} es un repositorio de git. Los Bots que trabajen dentro lo tomarían por su proyecto.",
  },
  port: {
    invalid: "{{port}} no es un número de puerto (de 1 a 65535).",
    moved: "El puerto {{from}} está ocupado; Novogent usa el {{to}}.",
    busy: "Otro programa está usando el puerto {{port}}.",
  },
  access: {
    question: "¿Cómo se va a acceder a Novogent?",
    addressUsed: "Otro espacio de trabajo usa esta dirección. Elige otra.",
    invalidHostname: "Escribe un nombre de host, como novogent.example.com, sin https://.",
    local: {
      label: "Solo esta computadora",
      hint: "http://localhost; cuando quieras, agrega otra forma de acceso en Ajustes > Acceso remoto o con novogent connect",
      hint_app:
        "http://localhost; cuando quieras, agrega otra forma de acceso en el menú, en Novogent en esta computadora",
    },
    lan: {
      label: "Red local",
      hint: "Desde un teléfono en la misma red, abre {{address}}",
      none: "Esta computadora no tiene dirección de red local.",
      passkeys:
        "Los navegadores solo permiten llaves de acceso y notificaciones con HTTPS o en localhost. En una dirección de red local, inicia sesión con contraseña.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (recomendado para entrar desde fuera)",
      hint: "Una dirección https fija en tu dominio, sin abrir puertos; necesita una cuenta de Cloudflare con el dominio",
      hostname: "Dirección en tu dominio",
      downloading: "Descargando cloudflared",
      downloaded: "cloudflared descargado",
      needsLogin:
        "Para iniciar sesión en Cloudflare hace falta un navegador. Ejecuta novogent connect en una terminal o elige la opción con token (cloudflare-token).",
      loginNote:
        "Se abre una página de Cloudflare en el navegador: inicia sesión, elige el dominio y aprueba. Si no se abre, usa el enlace que muestra cloudflared.",
      loginFailed: "No se completó el inicio de sesión en Cloudflare.",
      downloadFailed: "No se pudo descargar cloudflared.",
      creating: "Configurando el túnel",
      tunnelFailed: "No se pudo configurar el túnel.",
      routing: "Apuntando la dirección al túnel",
      recordExists: "{{host}} ya apunta a otro lugar. ¿Quieres que apunte a este túnel?",
      routeFailed: "No se pudo crear el registro DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel con un token",
      hint: "Crea el túnel en el panel de Cloudflare y pega su token; aquí no hace falta navegador",
      steps:
        "1. En el panel de Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Agrega un public hostname y pon como servicio {{service}}\n3. Copia el token del comando de instalación que aparece ahí (el texto largo después de --token).",
      token: "Token del túnel",
      invalid: "Eso no parece el token de un túnel.",
    },
    tailscale: {
      label: "Tailscale (red privada)",
      ready: "Desde tus dispositivos de la tailnet, abre https://{{name}}",
      stopped: "Tailscale está instalado, pero sin conexión. Ejecuta primero tailscale up.",
      missing: "Tailscale no está instalado (tailscale.com/download).",
      serving: "Activando la dirección de la tailnet",
      serveFailed:
        "Falló tailscale serve. Puede que haga falta activar HTTPS para la tailnet en la consola de administración de Tailscale. Para funcionar sin sudo, Tailscale necesita que ejecutes una vez: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "La dirección IP de la computadora del proxy (Novogent solo confía en ella para saber quién se conecta)",
      invalidAddress: "Escribe una dirección IP, como 192.168.1.10.",
      label: "Mi propio dominio y proxy inverso",
      hint: "Caddy, nginx, Traefik u otro proxy delante de esta computadora",
      url: "La dirección que abren las personas",
      invalid: "Escribe una dirección completa, como https://novogent.example.com.",
      remote:
        "¿El proxy está en otra computadora? En ese caso, Novogent escucha en la red y no solo en esta computadora.",
      snippet: "Configuración del proxy (también guardada en {{folder}})",
    },
  },
  app: {
    installing: "Instalando Novogent",
    installed: "Novogent {{folder}} instalado",
  },
  plugin: {
    enabling: "Activando el plugin de Novogent para Hermes",
    enabled: "Plugin activado",
    keptFolder: "La carpeta del plugin se dejó como estaba",
    keptFolderNote:
      "Hermes ya tiene su propia carpeta plugins/novogent, así que se dejó como estaba. Para usar el plugin de esta versión, quítala y vuelve a ejecutar esto.",
    reloading: "Cargando el nuevo plugin en Hermes",
    reloaded_one: "Hermes usa el nuevo plugin con {{count}} Bot",
    reloaded_many: "Hermes usa el nuevo plugin con {{count}} de Bots",
    reloaded_other: "Hermes usa el nuevo plugin con {{count}} Bots",
    noGateway: "El gateway de Hermes no está en marcha; cargará el nuevo plugin al iniciarse",
    notReloaded: "Hermes siguió con el plugin anterior",
    reloadFailed:
      "Hermes mantiene el plugin anterior para {{bots}} hasta que se reinicie su gateway (hermes gateway restart).",
    reloadFailed_app:
      "Hermes mantiene el plugin anterior para {{bots}} hasta que se reinicie su gateway, por ejemplo, al reiniciar esta computadora.",
  },
  gateway: {
    installing: "Configurando el gateway de Hermes como servicio",
    installed: "Servicio del gateway de Hermes listo",
    failed:
      "No se pudo configurar el servicio del gateway de Hermes; el servidor de Novogent inicia el gateway cuando lo necesita",
    stopping: "Deteniendo el gateway de Hermes de los Bots de Novogent",
    stopped: "Gateway de Hermes detenido",
    notStopped: "El gateway de Hermes no se detuvo; sus Bots siguen trabajando hasta que termine",
    checking: "Revisando la conexión de Novogent con Hermes",
    reachable: "Novogent tiene conexión con Hermes",
    unreachable: "Novogent no tiene conexión con Hermes",
    reasonTitle: "Lo que dice Hermes",
    repairLater:
      "Los Bots no pueden responder hasta que Novogent se conecte con Hermes. Cuando resuelvas la causa indicada arriba, novogent repair revisa y repara la conexión.",
    repairLater_app:
      "Los Bots no pueden responder hasta que Novogent se conecte con Hermes. Cuando resuelvas la causa indicada arriba, abre en el menú Novogent en esta computadora > Reparar la conexión con Hermes.",
  },
  service: {
    installing: "Configurando el servicio en segundo plano",
    installed: "Servicio listo ({{manager}})",
    starting: "Iniciando Novogent",
    started: "Novogent iniciado",
    unavailable:
      "Esta computadora no tiene gestor de servicios en segundo plano; inicia Novogent por tu cuenta.",
    linger:
      "Los servicios de {{user}} se detienen al cerrar sesión. Para que Novogent siga en marcha, ejecuta una vez: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent sigue en marcha después de cerrar sesión",
    runYourself: "Inicia Novogent con",
  },
  health: {
    waiting: "Esperando la respuesta del servidor",
    up: "El servidor responde (v{{version}})",
    timeout: "El servidor no respondió en 90 segundos",
    failed: "Novogent no se inició.",
    logsTitle: "Para saber por qué, ejecuta",
  },
  done: {
    title: "Novogent está listo",
    open: "Abre {{url}}",
    addresses: "También responde en:",
    ownerLink:
      "Crea la cuenta de propietario del espacio de trabajo en este enlace, que ya incluye el código de configuración:",
    ownerCode: "Código de configuración, si escribes la dirección a mano: {{code}}",
    model: "Después, la app te pide una cuenta de modelos y el primer Bot te espera en su chat.",
    connectLater: "Para entrar desde un teléfono o desde otro lugar: novogent connect",
    outro: "Listo.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} ya está instalado en {{home}}. Esta vez se conservan los datos del espacio de trabajo y solo cambia lo que elijas.",
    applying: "Instalando",
    stopped: "Instalación detenida.",
  },
  doctor: {
    title: "Revisión de Novogent",
    noInstall: "Novogent aún no está instalado en {{home}} (novogent onboard).",
    noInstall_app: "Novogent aún no está instalado en {{home}}.",
    done: "Revisión terminada; no se cambió nada.",
  },
  status: {
    title: "Instalación",
    version: "Versión {{version}} ({{root}})",
    address: "Dirección: {{url}}",
    access: "Acceso: {{kind}}",
    workspace: "Carpeta de trabajo: {{path}}",
    hermes: "Hermes: {{bin}}, carpeta {{home}}",
    server: "Servicio del servidor: {{state}}",
    tunnel: "Servicio del túnel: {{state}}",
    noService: "Sin servicio en segundo plano; se inicia a mano",
    up: "Responde (v{{version}})",
    down: "No responde",
    ownerLink: "Registro del propietario (hasta que exista la primera cuenta): {{link}}",
    memory: "Memoria (Honcho): {{url}}, {{state}}",
    memoryUp: "en marcha",
    memoryDown: "detenido",
    memoryUnknown: "Docker no responde",
    kinds: {
      local: "solo esta computadora",
      lan: "red local",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel con un token",
      tailscale: "Tailscale",
      proxy: "dominio propio y proxy inverso",
    },
  },
  manage: {
    notInstalled: "Novogent no está instalado en {{home}} (novogent onboard).",
    notInstalled_app: "Novogent no está instalado en {{home}}.",
    noService: "Esta instalación no tiene servicio en segundo plano; ejecútala con novogent serve.",
    noService_app:
      "Esta instalación funciona sin servicio en segundo plano, así que la app no puede iniciarla ni detenerla.",
    started: "Iniciado",
    stopped: "Detenido",
    restarted: "Reiniciado",
    restartYourself: "Para usar la nueva versión, reinicia el novogent serve que está en marcha.",
    restartYourself_app: "Para usar la nueva versión, reinicia Novogent donde esté en marcha.",
  },
  memory: {
    ask: "¿Configurar la memoria en esta computadora? Novogent descarga ahora Honcho, el servicio de memoria, en Docker y lo inicia cuando elijas sus modelos en la app.",
    preparing: "Descargando Honcho, el servicio de memoria (la primera vez tarda unos minutos)",
    prepared: "Honcho, el servicio de memoria, está descargado",
    turnOn:
      "Para activar la memoria, elige sus modelos en la app, en Ajustes > Memoria, y luego toca “Configurar la memoria”.",
    elsewhere:
      "La memoria funciona con Honcho. Novogent lo configura por su cuenta en Linux y macOS; aquí, conecta en la app un Honcho que tengas en marcha, en Ajustes > Memoria.",
    docker: {
      missing:
        "La memoria funciona con Honcho en Docker, y esta computadora no tiene Docker. Instala Docker con Compose y luego configura la memoria en la app, en Ajustes > Memoria.",
      stopped:
        "La memoria funciona con Honcho en Docker, y Docker no está en marcha. Inicia Docker y luego configura la memoria en la app, en Ajustes > Memoria.",
      denied:
        "La memoria funciona con Honcho en Docker, y Docker rechaza la cuenta con la que ejecutas esto. Agrégala al grupo docker y luego configura la memoria en la app, en Ajustes > Memoria.",
    },
    problems: {
      unsupported:
        "Novogent configura Honcho, el servicio de memoria, por su cuenta solo en Linux y macOS.",
      noDocker: "Falta Docker con Compose.",
      dockerStopped: "Docker no está en marcha.",
      dockerDenied: "Docker rechaza la cuenta con la que se ejecuta esto.",
      portsBusy: "Otro programa ocupa los puertos que usa Honcho.",
      download:
        "No se pudo descargar Honcho, el servicio de memoria; reinténtalo en la app, en Ajustes > Memoria.",
      start: "Honcho, el servicio de memoria, no se inició.",
      timeout: "Honcho, el servicio de memoria, no respondió a tiempo.",
      database: "No se pudo leer o escribir la base de datos de la memoria.",
    },
    failed:
      "No se pudo preparar Honcho, el servicio de memoria; reinténtalo en la app, en Ajustes > Memoria.",
    updating: "Actualizando Honcho, el servicio de memoria",
    updated: "Honcho, el servicio de memoria, está al día",
    updateFailed: "Honcho, el servicio de memoria, no se actualizó",
    updateFailedNote:
      "Honcho sigue en marcha con su versión anterior. Revisa que Docker esté en marcha y vuelve a actualizar.",
  },
  update: {
    title: "Actualizando Novogent",
    done: "Actualizado.",
    same: "Novogent {{version}} ya usa esta compilación.",
    older:
      "Este paquete trae la versión {{version}}, anterior a la {{installed}} que está instalada. Para volver a una versión anterior, usa novogent rollback.",
    older_app:
      "Esta app trae la versión {{version}}, anterior a la {{installed}} que está instalada. Para volver a una versión anterior, abre en el menú Novogent en esta computadora > Volver a la versión anterior.",
    busy: "Hay una copia de seguridad o una restauración en curso. Actualiza cuando termine.",
    checkTitle: "Probando la actualización a Novogent {{version}}",
    checkInstalled: "Los paquetes de la nueva versión se instalan bien",
    checkBefore: "Antes de actualizar",
    checkOneWay:
      "Esta actualización les da a los Bots identidades nuevas y, una vez que termina bien, novogent rollback no puede deshacerla. Haz antes una copia del disco de esta computadora.",
    checkHermes:
      "La actualización también lleva Hermes a su versión más reciente, y eso no se puede deshacer.",
    checkUntried:
      "Esta prueba no puede comprobar el arranque de la nueva versión. Si no se inicia, la actualización vuelve a poner esta.",
    checkDone:
      "La actualización funciona en una copia de tus datos. No cambió nada: Novogent {{version}} siguió en marcha. Para instalarla, ejecuta novogent update.",
    checkFailed:
      "La actualización se detendría aquí. No cambió nada: Novogent {{version}} siguió en marcha.",
    diskFilled:
      "El disco se llenó mientras se guardaba la base de datos de la memoria. Libera espacio y vuelve a actualizar.",
    noRoom: "La actualización necesita {{needed}} libres en este disco, y hay {{free}}.",
    hermesNeeded:
      "Esta versión necesita Hermes {{min}} o posterior, y está instalada la {{version}}. Hermes se actualizará después de probar la nueva versión en una copia de tus datos.",
    hermesOld:
      "Hermes sigue en {{version}}, y esta versión de Novogent necesita {{min}} o posterior. Novogent no cambió. Actualiza Hermes y luego vuelve a actualizar Novogent.",
    hermesUntested:
      "Esta versión de Novogent aún no se ha probado con Hermes {{version}}; la más reciente probada es {{tested}}. En Ajustes > Servidor puedes ver si afecta a alguna parte de Novogent.",
    stopping: "Deteniendo el servidor",
    stopped: "Servidor detenido",
    saving: "Guardando la base de datos tal como está",
    saved: "Base de datos guardada en {{file}}",
    savingMemory: "Guardando la base de datos de la memoria",
    memorySaved: "Base de datos de la memoria guardada en {{file}}",
    memoryNotSaved:
      "No se pudo guardar la base de datos de la memoria, así que esta vez la memoria se queda en su versión actual.",
    memoryKept:
      "La memoria se queda en su versión actual, porque antes no se pudo guardar su base de datos.",
    trying: "Probando en una copia los cambios de la base de datos de la nueva versión",
    tried_one: "{{count}} cambio de la base de datos se aplica sin problemas",
    tried_many: "{{count}} de cambios de la base de datos se aplican sin problemas",
    tried_other: "{{count}} cambios de la base de datos se aplican sin problemas",
    noChanges: "Esta versión no cambia nada en la base de datos",
    transferring: "Verificando la identidad de los Bots y los registros del espacio de trabajo",
    transferred: "Registros del espacio de trabajo y vínculos de los Bots verificados",
    incompatible:
      "Esta compilación no puede abrir todos los espacios de trabajo. Elige una que los admita.",
    protected:
      "Esta instalación contiene otros espacios de trabajo. Desinstala sin eliminar sus datos.",
    savedTransfer:
      "Ya existe una base de datos anterior para esta compilación. Se conservaron sus archivos de recuperación.",
    uncertain:
      "No se pudieron verificar algunos registros. Usa la instalación de Hermes, el historial de los Bots y el espacio de trabajo originales.",
    unverified: {
      home: "{{subject}} no coincide con lo que había al configurar esta instalación. Vuelve a poner en su sitio la carpeta de Hermes, el enlace del plugin y la carpeta de trabajo originales, y actualiza de nuevo.",
      renamed:
        "El Bot {{subject}} tenía antes otro nombre, así que sus registros anteriores no se pueden distinguir de los de otro Bot.",
      older:
        "{{subject}} es anterior al Bot de ese nombre, así que podría ser de otro que hubo antes. Una carpeta de Hermes copiada o restaurada también parece más reciente que sus registros.",
      history:
        "Las acciones registradas del Bot {{subject}} están en el historial de otro Bot, así que podrían ser de ese otro.",
      folder: "{{subject}} es un enlace. Pon ahí la propia carpeta y actualiza de nuevo.",
      database: "La base de datos no es de ninguna versión publicada ({{subject}}).",
      record: "No se pudo leer este registro: {{subject}}.",
      changed: "{{subject}} cambió durante la actualización. Actualiza de nuevo.",
    },
    deletedBots:
      "Los registros y archivos de los Bots eliminados se conservaron con su propia identidad: {{names}}.",
    severalPeople:
      "Ahora cada persona tiene sus propios chats. El primer propietario conserva los que había hasta hoy, y las demás cuentas pueden hablar con todos los Bots y encargarles trabajo. Puedes cambiarlo en Ajustes > Personas.",
    unclaimed_one:
      "No consta quién configuró {{count}} rutina o tarjeta, así que por ahora solo lee. Ábrela y guárdala para que actúe en tu nombre.",
    unclaimed_many:
      "No consta quién configuró {{count}} de rutinas y tarjetas, así que por ahora solo leen. Abre cada una y guárdala para que actúe en tu nombre.",
    unclaimed_other:
      "No consta quién configuró {{count}} rutinas y tarjetas, así que por ahora solo leen. Abre cada una y guárdala para que actúe en tu nombre.",
    trialFailed: "Los cambios de la base de datos de la nueva versión fallaron en la copia",
    stoppedBy: "Qué detuvo la actualización",
    unchanged:
      "No cambió nada: Novogent {{version}} vuelve a estar en marcha, con sus datos como estaban.",
    stillDown:
      "No cambió nada, pero Novogent {{version}} no respondió al volver a iniciarse. Averigua por qué con novogent logs.",
    stillDown_app:
      "No cambió nada, pero Novogent {{version}} no respondió al volver a iniciarse. Para saber por qué, abre en el menú Novogent en esta computadora > Salida del servidor.",
    waiting: "Esperando la respuesta de Novogent {{version}}",
    noAnswer: "Novogent {{version}} no respondió",
    didNotStart: "Novogent {{version}} no se inició.",
    serverOutput: "La última salida del servidor:",
    reverting: "Volviendo a {{version}}, con la base de datos como estaba antes de actualizar",
    reverted:
      "Novogent {{version}} vuelve a estar en marcha, con sus datos como estaban antes de actualizar. La actualización no se aplicó.",
    revertFailed:
      "Novogent {{version}} tampoco se inició. La base de datos como estaba antes de actualizar quedó en {{file}}. Averigua por qué con novogent logs.",
    revertFailed_app:
      "Novogent {{version}} tampoco se inició. La base de datos como estaba antes de actualizar quedó en {{file}}. Para saber por qué, abre en el menú Novogent en esta computadora > Salida del servidor.",
    cannotRevert:
      "No hay una versión anterior a la que volver. Averigua por qué con novogent logs.",
    cannotRevert_app:
      "No hay una versión anterior a la que volver. Para saber qué falló, abre en el menú Novogent en esta computadora > Salida del servidor.",
  },
  connect: {
    title: "Cómo se accede a Novogent",
    address: "La nueva dirección",
    done: "Ahora se accede a Novogent en {{url}}.",
  },
  quick: {
    starting: "Abriendo una dirección temporal",
    ready: "Dirección temporal (hasta que presiones Ctrl+C)",
    temporary:
      "Cualquiera con esta dirección llega a la página de inicio de sesión. Cambia en cada ejecución; para una fija, usa novogent connect.",
    closed: "La dirección temporal se cerró.",
  },
  backup: {
    title: "Haciendo una copia de seguridad de Novogent",
    off: "Las copias de seguridad aún no tienen clave de recuperación. Actívalas en la app, en Ajustes > Copias de seguridad; la clave se muestra una sola vez.",
    steps: {
      hermes:
        "Haciendo una copia de Hermes: cada Bot con sus conversaciones, memoria, habilidades, rutinas e inicios de sesión",
      database: "Haciendo una copia de la base de datos y los secretos de Novogent",
      memory: "Haciendo una copia de la base de datos de la memoria",
      archive: "Cifrando la copia con la clave de recuperación, incluida la carpeta de trabajo",
      folder: "Guardándola en la carpeta de copias",
      s3: "Subiéndola al almacenamiento",
    },
    problems: {
      off: "Las copias de seguridad aún no tienen clave de recuperación.",
      notInstalled: "Novogent no está instalado aquí.",
      busy: "Hay otra copia o restauración en curso.",
      hermes: "Hermes no pudo hacer su propia copia.",
      database: "No se pudo leer la base de datos de Novogent.",
      archive: "No se pudo escribir el archivo de la copia. Revisa el espacio libre en el disco.",
    },
    done: "Copia guardada: {{file}} ({{size}})",
    missingMachines:
      "A esta copia le faltan datos de una o más instalaciones de Hermes. Revisa sus conexiones en Ajustes > Servidor y haz otra copia.",
    missingMemory:
      "La base de datos de la memoria no está en esta copia: Honcho no estaba en marcha.",
    missingHermesFiles:
      "Hermes dejó algunos archivos fuera de su parte; el resto está en la copia.",
    folderFailed: "No se pudo guardar la copia en la carpeta de copias.",
    s3Failed: "No se pudo subir la copia al almacenamiento.",
  },
  restore: {
    title: "Restaurando una copia de seguridad",
    noFile: "No hay ningún archivo en {{file}}.",
    askKey: "La clave de recuperación de la copia",
    notAKey: "Una clave de recuperación empieza con AGE-SECRET-KEY-PQ-1.",
    fetching: "Descargando la copia del almacenamiento",
    opening: "Abriendo la copia",
    opened: "Copia abierta, con fecha {{date}}",
    wrongKey: "Esta clave de recuperación no abre la copia.",
    notABackup: "Este archivo no es una copia de seguridad de Novogent o está dañado.",
    summaryTitle: "Contenido de la copia",
    summary: "Fecha: {{date}}. Hecha con Novogent {{novogent}} y Hermes {{hermes}}.",
    summaryMemory: "Incluye la base de datos de la memoria.",
    summaryNoMemory: "No incluye la base de datos de la memoria.",
    undoPoint: "Haciendo antes una copia de esta instalación, para poder deshacer la restauración",
    undoPointMade: "La copia de esta instalación está en {{file}}",
    stopping: "Deteniendo Novogent y sus Bots",
    steps: {
      hermes: "Restaurando Hermes: cada Bot con sus conversaciones, memoria e inicios de sesión",
      database: "Restaurando la base de datos y el secreto de Novogent",
      workspace: "Restaurando la carpeta de trabajo",
      memory: "Restaurando la base de datos de la memoria e iniciando Honcho",
    },
    hermesNote: "Hermes dejó fuera algunos archivos:",
    hermesRefused: "Hermes rechazó la copia y no restauró nada. Esta instalación no cambió.",
    unchanged: "Novogent vuelve a estar en marcha como antes.",
    startYourself:
      "Vuelve a iniciar Novogent: esta instalación no tiene un servicio que lo inicie.",
    workspaceAside: "La carpeta de trabajo que había aquí ahora es {{folder}}.",
    memoryFailed:
      "No se pudo restaurar Honcho, el servicio de memoria: {{problem}} Los Bots no pueden usar la memoria hasta que vuelva a estar en marcha.",
    done: "Copia restaurada. Para deshacerlo, restaura {{file}} con la misma clave de recuperación.",
    failed: "La restauración se detuvo antes de terminar.",
    undo: "Una parte de la copia ya se restauró. Para volver atrás, restaura {{file}} con la misma clave de recuperación.",
  },
  rollback: {
    incompatible:
      "Esta versión no puede leer los ID de los Bots del espacio de trabajo. Restaura la versión anterior con su propia base de datos y sus carpetas de trabajo.",
    none: "No hay una versión anterior a la que volver.",
    done: "De vuelta en {{folder}}.",
  },
  repair: {
    title: "Reparando la conexión de Novogent con Hermes",
    noVersion:
      "Esta instalación no tiene una versión que reparar; ejecuta novogent onboard para volver a instalarla.",
    noVersion_app:
      "Esta instalación no tiene una versión que reparar; para volver a instalarla, abre en el menú Novogent en esta computadora > Repetir la instalación.",
    moved: "Novogent ahora ejecuta Hermes desde {{to}} (antes, {{from}})",
    gateway: "Poniendo al día el servicio del gateway de Hermes",
    gatewayStarted: "El servicio del gateway de Hermes está al día y en marcha",
    gatewayFailed: "El servicio del gateway de Hermes no se inició",
    noGatewayService:
      "Esta carpeta de Hermes no tiene servicio del gateway; el servidor de Novogent inicia el gateway",
    done: "Reparado: Novogent tiene conexión con Hermes.",
    notDone: "Novogent sigue sin conexión con Hermes; arriba, Hermes indica la causa.",
    stopped: "Reparación detenida.",
  },
  uninstall: {
    purgeQuestion:
      "¿Eliminar {{home}} con la base de datos del espacio de trabajo, su secreto y la carpeta de Hermes de Novogent? Esta acción no se puede deshacer.",
    keptData:
      "Desinstalado. Los datos del espacio de trabajo siguen en {{home}}; novogent onboard los vuelve a encontrar.",
    keptData_app:
      "Desinstalado. Los datos del espacio de trabajo siguen en {{home}}; si vuelves a instalar Novogent en esta computadora, los encontrará.",
    purged: "Desinstalado, con todos los datos.",
  },
};
