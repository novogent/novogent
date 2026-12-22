import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Inicio de sesión y seguridad",
  loadFailed: "No se pudo cargar. Inténtalo de nuevo.",
  confirm: {
    title: "Confirma que eres tú",
    body: "Por seguridad, vuelve a iniciar sesión antes de continuar.",
    passkey: "Confirmar con una llave de acceso",
    password: "Contraseña",
    submit: "Confirmar con contraseña",
    working: "Revisando…",
  },
  passkeys: {
    title: "Llaves de acceso",
    footer:
      "Con una llave de acceso inicias sesión con tu huella, tu cara o el PIN del dispositivo. Funciona en la dirección principal de este espacio de trabajo.",
    unnamed: "Llave de acceso",
    added: "Agregada: {{date}}",
    empty: "Aún no hay llaves de acceso",
    add: "Agregar una llave de acceso",
    adding: "Esperando tu llave de acceso…",
    remove: "Quitar",
    lastWayIn: "Es tu única llave de acceso. Antes de quitarla, agrega otra o una contraseña.",
    notHere: "Las llaves de acceso no funcionan en esta ventana o en esta dirección.",
  },
  password: {
    title: "Contraseña",
    footer:
      "Usa tu contraseña donde no funcionen las llaves de acceso, como en la app de escritorio.",
    isSet: "Configurada",
    none: "Sin configurar",
    setUp: "Crear una contraseña de respaldo",
    change: "Cambiar contraseña",
    current: "Contraseña actual",
    new: "Contraseña nueva",
    save: "Guardar contraseña",
    saving: "Guardando…",
    saved: "Contraseña guardada.",
    changed: "Contraseña cambiada. Se cerró la sesión en tus otros dispositivos.",
    cancel: "Cancelar",
  },
  devices: {
    title: "Dispositivos",
    footer:
      "Al cerrar la sesión de un dispositivo, deja de tener acceso. Puede volver a iniciarla.",
    thisDevice: "Este dispositivo",
    lastActive: "Última actividad: {{time}}",
    desktop: "App de escritorio de Novogent",
    unknown: "Dispositivo desconocido",
    signOut: "Cerrar sesión",
    signOutOthers: "Cerrar sesión en todos los demás dispositivos",
  },
};
