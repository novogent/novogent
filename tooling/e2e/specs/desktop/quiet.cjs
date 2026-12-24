// Loaded into the app before its own code (launcher.ts) where the run has no headless display.
// Its windows are open but invisible, and which of them has the focus is kept here instead of
// asked from the system, so a run never takes the screen or the keyboard of the person working on
// this machine, while the app still sees its windows shown, focused and left.
const Module = require("node:module");
const electron = require("electron");

const { app, BrowserWindow } = electron;

const { showInactive } = BrowserWindow.prototype;
let front = null;

function leave() {
  const left = front;
  front = null;
  if (left && !left.isDestroyed()) left.emit("blur", {});
}

function focus(window) {
  if (front === window || window.isDestroyed()) return;
  leave();
  front = window;
  // The system gives the focus after the call that asked for it has returned.
  setImmediate(() => front === window && !window.isDestroyed() && window.emit("focus", {}));
}

// No Dock icon and no application menu, and the app does not come forward when it starts.
if (process.platform === "darwin") app.setActivationPolicy("accessory");
app.focus = () => undefined;

app.on("browser-window-created", (_event, window) => {
  window.setOpacity(0);
  window.setIgnoreMouseEvents(true);
  for (const gone of ["hide", "minimize", "closed"])
    window.on(gone, () => front === window && leave());
});

// A window whose constructor shows it brings the app forward, so each is made hidden and shown
// afterwards like the others: the app's own here, those a page opens below.
const HiddenFirst = new Proxy(BrowserWindow, {
  construct(target, [options = {}]) {
    const window = new target({ ...options, show: false });
    if (options.show !== false) window.show();
    return window;
  },
});
const forApp = new Proxy(electron, {
  get: (target, name) => (name === "BrowserWindow" ? HiddenFirst : target[name]),
});
const load = Module._load;
Module._load = function (request, ...rest) {
  return request === "electron" ? forApp : load.call(this, request, ...rest);
};

app.on("web-contents-created", (_event, contents) => {
  const setHandler = contents.setWindowOpenHandler.bind(contents);
  contents.setWindowOpenHandler = (handler) =>
    setHandler((details) => {
      const answer = handler(details);
      if (answer.action !== "allow") return answer;
      const overrideBrowserWindowOptions = { ...answer.overrideBrowserWindowOptions, show: false };
      return { ...answer, overrideBrowserWindowOptions };
    });
  contents.on("did-create-window", (window) => window.show());
});

Object.assign(BrowserWindow.prototype, {
  show() {
    showInactive.call(this);
    focus(this);
  },
  focus() {
    if (this.isVisible()) focus(this);
  },
  blur() {
    if (front === this) leave();
  },
  isFocused() {
    return front === this;
  },
});
BrowserWindow.getFocusedWindow = () => front;
