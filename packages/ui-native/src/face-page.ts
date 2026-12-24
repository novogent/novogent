import { FACE_ENGINE } from "#face-engine";

/** A web page that holds the engine every Bot face is drawn with, and then runs `script`. */
export const facePage = (script: string): string =>
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent;-webkit-user-select:none;-webkit-touch-callout:none}ng-avatar{position:absolute;inset:0;margin:auto}</style><body><script>${FACE_ENGINE}</script><script>const say = (message) => window.ReactNativeWebView.postMessage(message);${script}</script>`;
