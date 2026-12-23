import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Início de sessão e segurança",
  loadFailed: "Não foi possível carregar esta informação. Tenta novamente.",
  confirm: {
    title: "Confirma a tua identidade",
    body: "Por segurança, volta a iniciar sessão antes de continuares.",
    passkey: "Confirmar com chave de acesso",
    password: "Palavra-passe",
    submit: "Confirmar com palavra-passe",
    working: "A verificar…",
  },
  passkeys: {
    title: "Chaves de acesso",
    footer:
      "Com uma chave de acesso, inicias sessão com a impressão digital, o rosto ou o PIN do dispositivo. Funciona no endereço principal deste espaço de trabalho.",
    unnamed: "Chave de acesso",
    added: "Adicionada: {{date}}",
    empty: "Ainda não há chaves de acesso",
    add: "Adicionar chave de acesso",
    adding: "À espera da tua chave de acesso…",
    remove: "Remover",
    lastWayIn:
      "Antes de removeres a tua única chave de acesso, adiciona uma palavra-passe ou outra chave.",
    notHere: "As chaves de acesso não funcionam nesta janela ou neste endereço.",
  },
  password: {
    title: "Palavra-passe",
    footer:
      "Usa a palavra-passe onde as chaves de acesso não funcionam, como na app para computador.",
    isSet: "Definida",
    none: "Nenhuma",
    setUp: "Definir palavra-passe alternativa",
    change: "Alterar palavra-passe",
    current: "Palavra-passe atual",
    new: "Nova palavra-passe",
    save: "Guardar palavra-passe",
    saving: "A guardar…",
    saved: "Palavra-passe guardada.",
    changed: "Palavra-passe alterada. A sessão terminou nos teus outros dispositivos.",
    cancel: "Cancelar",
  },
  devices: {
    title: "Dispositivos",
    footer:
      "Ao terminares a sessão de um dispositivo, ele perde o acesso até voltares a iniciar sessão nele.",
    thisDevice: "Este dispositivo",
    lastActive: "Última atividade: {{time}}",
    desktop: "App Novogent para computador",
    unknown: "Dispositivo desconhecido",
    signOut: "Terminar sessão",
    signOutOthers: "Terminar sessão nos outros dispositivos",
  },
};
