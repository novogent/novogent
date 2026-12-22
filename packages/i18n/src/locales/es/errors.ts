import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Para crear una cuenta hace falta una invitación. Pide un enlace a la persona que instaló Novogent.",
  invitationInvalid:
    "Este enlace de invitación no funciona. Revisa que lo hayas copiado completo o pide uno nuevo.",
  invitationExpired: "Esta invitación venció. Pide un enlace nuevo.",
  invitationUsed: "Esta invitación ya se usó. Pide un enlace nuevo.",
  invitationRevoked: "Esta invitación se canceló. Pide un enlace nuevo.",
  ownerCodeInvalid:
    "Este código de configuración no coincide. Usa el que apareció al final de la instalación.",
  invitationNotPending: "Esta invitación ya no se puede cancelar.",
  wrongCredentials: "El correo y la contraseña no coinciden.",
  emailTaken: "Ya existe una cuenta con este correo. Inicia sesión con ella.",
  passwordTooShort: "Esta contraseña es demasiado corta.",
  passwordTooLong: "Esta contraseña es demasiado larga.",
  wrongPassword: "La contraseña no es correcta.",
  passwordAlreadySet: "Esta cuenta ya tiene contraseña. Vuelve a cargar la página para cambiarla.",
  passkeyCancelled: "Se cerró la ventana de la llave de acceso. Inténtalo de nuevo cuando quieras.",
  passkeyWrongAddress:
    "Las llaves de acceso funcionan en la dirección principal de este espacio de trabajo. Abre Novogent ahí o usa tu contraseña.",
  passkeyExists: "Este dispositivo ya tiene una llave de acceso para esta cuenta.",
  passkeyNotRecognized:
    "Esta llave de acceso ya no está registrada aquí. Inicia sesión con tu contraseña y agrega una nueva.",
  passkeyUnsupported: "Este dispositivo no puede guardar una llave de acceso. Usa una contraseña.",
  signUpExpired: "Este registro tardó demasiado y venció. Empieza de nuevo.",
  sessionNotFresh:
    "Por tu seguridad, vuelve a iniciar sesión antes de agregar una llave de acceso.",
  forbidden: "Esto solo puede hacerlo la persona que instaló Novogent.",
  unknown: "Algo salió mal. Inténtalo de nuevo.",
  page: "No se pudo abrir esta página.",
  pageUpdated: "Novogent se actualizó. Cargando la nueva versión…",
  pageRetry: "Volver a cargar",
};
