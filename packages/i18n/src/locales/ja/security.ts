import type { Translated } from "../../translation";

export const security: Translated = {
  title: "ログインとセキュリティ",
  loadFailed: "読み込めませんでした。もう一度お試しください。",
  confirm: {
    title: "本人確認",
    body: "安全のため、続けるにはもう一度ログインしてください。",
    passkey: "パスキーで確認",
    password: "パスワード",
    submit: "パスワードで確認",
    working: "確認中…",
  },
  passkeys: {
    title: "パスキー",
    footer:
      "パスキーを使うと、指紋、顔、デバイスのPINでログインできます。このワークスペースのメインのアドレスで使えます。",
    unnamed: "パスキー",
    added: "追加日: {{date}}",
    empty: "まだパスキーはありません",
    add: "パスキーを追加",
    adding: "パスキーを待っています…",
    remove: "削除",
    lastWayIn:
      "パスキーが1つしかありません。削除する前に、パスワードか別のパスキーを追加してください。",
    notHere: "このウィンドウまたはアドレスでは、パスキーを使えません。",
  },
  password: {
    title: "パスワード",
    footer: "デスクトップアプリなど、パスキーを使えない場所ではパスワードでログインします。",
    isSet: "設定済み",
    none: "未設定",
    setUp: "予備のパスワードを設定",
    change: "パスワードを変更",
    current: "現在のパスワード",
    new: "新しいパスワード",
    save: "パスワードを保存",
    saving: "保存中…",
    saved: "パスワードを保存しました。",
    changed: "パスワードを変更しました。ほかのデバイスはログアウトされました。",
    cancel: "キャンセル",
  },
  devices: {
    title: "デバイス",
    footer:
      "ログアウトすると、そのデバイスでのログインが終了します。あとでもう一度ログインできます。",
    thisDevice: "このデバイス",
    lastActive: "最終使用: {{time}}",
    desktop: "Novogentデスクトップアプリ",
    unknown: "不明なデバイス",
    signOut: "ログアウト",
    signOutOthers: "ほかのすべてのデバイスからログアウト",
  },
};
