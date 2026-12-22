import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "新しいアカウントを作成するには招待が必要です。Novogentをセットアップした人にリンクを依頼してください。",
  invitationInvalid:
    "この招待リンクは使えません。最後までコピーできているか確認するか、新しいリンクを依頼してください。",
  invitationExpired: "この招待は有効期限が切れています。新しいリンクを依頼してください。",
  invitationUsed: "この招待はすでに使われています。新しいリンクを依頼してください。",
  invitationRevoked: "この招待は取り消されました。新しいリンクを依頼してください。",
  ownerCodeInvalid:
    "セットアップコードが違います。インストールの最後に表示されたコードを使ってください。",
  invitationNotPending: "この招待はもう取り消せません。",
  wrongCredentials: "メールアドレスかパスワードが違います。",
  emailTaken: "このメールアドレスのアカウントはすでにあります。ログインしてください。",
  passwordTooShort: "パスワードが短すぎます。",
  passwordTooLong: "パスワードが長すぎます。",
  wrongPassword: "パスワードが違います。",
  passwordAlreadySet:
    "このアカウントにはすでにパスワードがあります。変更するには、ページを再読み込みしてください。",
  passkeyCancelled: "パスキーの画面が閉じられました。準備ができたら、もう一度お試しください。",
  passkeyWrongAddress:
    "パスキーは、このワークスペースのメインのアドレスで使えます。そのアドレスでNovogentを開くか、パスワードを使ってください。",
  passkeyExists: "このデバイスには、このアカウントのパスキーがすでにあります。",
  passkeyNotRecognized:
    "このパスキーはもう登録されていません。パスワードでログインして、新しいパスキーを追加してください。",
  passkeyUnsupported: "このデバイスにはパスキーを保存できません。パスワードを使ってください。",
  signUpExpired:
    "時間がかかりすぎたため、アカウント作成の有効期限が切れました。最初からやり直してください。",
  sessionNotFresh: "安全のため、パスキーを追加する前にもう一度ログインしてください。",
  forbidden: "この操作ができるのは、Novogentをセットアップした人だけです。",
  unknown: "問題が発生しました。もう一度お試しください。",
  page: "このページを開けませんでした。",
  pageUpdated: "Novogentがアップデートされました。新しいバージョンを読み込み中…",
  pageRetry: "再読み込み",
};
