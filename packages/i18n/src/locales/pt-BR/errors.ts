import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Para criar uma conta, é preciso um convite. Peça um link a quem instalou o Novogent.",
  invitationInvalid:
    "Este link de convite não funciona. Confira se você copiou o link inteiro ou peça outro.",
  invitationExpired: "Este convite expirou. Peça um novo link.",
  invitationUsed: "Este convite já foi usado. Peça um novo link.",
  invitationRevoked: "Este convite foi cancelado. Peça um novo link.",
  ownerCodeInvalid:
    "Este código de configuração não confere. Use o que apareceu no fim da instalação.",
  invitationNotPending: "Não dá mais para cancelar este convite.",
  wrongCredentials: "E-mail ou senha incorretos.",
  emailTaken: "Já existe uma conta com este e-mail. Entre com ela.",
  passwordTooShort: "Esta senha é curta demais.",
  passwordTooLong: "Esta senha é longa demais.",
  wrongPassword: "Senha incorreta.",
  passwordAlreadySet: "Esta conta já tem uma senha. Recarregue a página para alterar.",
  passkeyCancelled: "A janela da chave de acesso foi fechada. Tente de novo quando quiser.",
  passkeyWrongAddress:
    "As chaves de acesso funcionam no endereço principal deste espaço de trabalho. Abra o Novogent por ele ou use sua senha.",
  passkeyExists: "Este dispositivo já tem uma chave de acesso para esta conta.",
  passkeyNotRecognized:
    "Esta chave de acesso não está mais registrada aqui. Entre com sua senha e adicione uma nova.",
  passkeyUnsupported: "Este dispositivo não consegue salvar uma chave de acesso. Use uma senha.",
  signUpExpired: "O cadastro demorou demais e expirou. Comece de novo.",
  sessionNotFresh: "Por segurança, entre de novo antes de adicionar uma chave de acesso.",
  forbidden: "Só quem instalou o Novogent pode fazer isso.",
  unknown: "Algo deu errado. Tente de novo.",
  page: "Não foi possível abrir esta página.",
  pageUpdated: "O Novogent foi atualizado. Carregando a nova versão…",
  pageRetry: "Recarregar",
};
