/**
 * All a page in the shell can reach. The page runs sandboxed with context isolation; the preload
 * asks the main process once which page it is and exposes only that page's API:
 *
 *   window.novogentDesktop  on the company's Novogent in the main window (apps/web/src/lib/desktop.ts)
 *                           and in a small chat window, whose `aside` says so
 *   window.novogentSetup    on the shell's own address page and installer (src/setup/setup.ts)
 *
 * Any other page, such as a connection's sign-in in a sign-in window, gets nothing.
 *
 * It runs in the frames a page draws too, only to hear the presses there and to announce the
 * windows they open: a frame gets no API.
 */
import { contextBridge, ipcRenderer } from "electron";

import {
  CHANNELS,
  isAnswerRequest,
  isCompanyList,
  isOpenRequest,
  isRoleAnswer,
  isUpdateStatus,
  isWake,
  pictureAddress,
  type AnswerRequest,
  type CompanyChoice,
  type OpenFileResult,
  type OpenRequest,
  type ScreenAnswer,
  type UpdateStatus,
  type Wake,
} from "../shared/channels.ts";
import { PressGate } from "./gate.ts";
import { newWindowLink } from "./links.ts";

// First on the window, so a press is known before the document's own handlers act on it.
const gate = new PressGate(window, () => ipcRenderer.send(CHANNELS.press));

/**
 * Announces each window this document opens to the main process, which cannot tell the page's from
 * a frame's: a link by its address, a script's `window.open` by asking for the name it opens under.
 */
function announceWindows(): void {
  const announce = (url: string | null): unknown =>
    gate.forWindow(() => ipcRenderer.sendSync(CHANNELS.newWindow, url));
  const follow = (event: MouseEvent) => {
    const url = newWindowLink(event);
    if (url !== null) announce(url);
  };
  window.addEventListener("click", follow, true);
  window.addEventListener("auxclick", follow, true);
  contextBridge.executeInMainWorld({
    func: (nameWindow: () => unknown) => {
      const open = window.open;
      window.open = (url, target = "", features) => {
        const here =
          /^_(self|parent|top)$/i.test(target) ||
          (target !== "" && document.getElementsByName(target).length > 0);
        const name = here ? null : nameWindow();
        return open.call(window, url, typeof name === "string" ? name : target, features);
      };
    },
    args: [() => announce(null)],
  });
}

const reply: unknown = ipcRenderer.sendSync(CHANNELS.role);
const answer = isRoleAnswer(reply) ? reply : null;
const inApp = answer?.role === "app" || answer?.role === "aside";
if (inApp || answer?.role === "frame") announceWindows();

const platform =
  process.platform === "darwin" ? "mac" : process.platform === "win32" ? "windows" : "linux";

if (answer && inApp) {
  // An open request that arrives before the page listens waits for it.
  let listener: ((request: OpenRequest) => void) | null = null;
  let waiting: OpenRequest | null = null;
  ipcRenderer.on(CHANNELS.open, (_event, request: unknown) => {
    if (!isOpenRequest(request)) return;
    if (listener) listener(request);
    else if (!request.activeOnly) waiting = request;
  });
  // A picture the shortcut took, which may come before the page has a message box for it.
  let pictureListener: ((png: Uint8Array) => void) | null = null;
  let picture: Uint8Array | null = null;
  const takePicture = async () => {
    const taken: unknown = await ipcRenderer.invoke(CHANNELS.takePicture);
    if (!(taken instanceof Uint8Array)) return;
    if (pictureListener) pictureListener(taken);
    else picture = taken;
  };
  ipcRenderer.on(CHANNELS.picture, () => void takePicture());
  void takePicture();
  // The shell sends the companies once the page loads and again on every change; a listener that
  // comes later starts from the last list.
  const companyListeners = new Set<(list: CompanyChoice[]) => void>();
  let companyList: CompanyChoice[] | null = null;
  ipcRenderer.on(CHANNELS.companies, (_event, list: unknown) => {
    if (!isCompanyList(list)) return;
    companyList = list;
    for (const each of companyListeners) each(list);
  });
  // The same for where the app's update stands.
  const updateListeners = new Set<(status: UpdateStatus) => void>();
  let updateStatus: UpdateStatus | null = null;
  ipcRenderer.on(CHANNELS.update, (_event, status: unknown) => {
    if (!isUpdateStatus(status)) return;
    updateStatus = status;
    for (const each of updateListeners) each(status);
  });

  contextBridge.exposeInMainWorld(
    "novogentDesktop",
    Object.freeze({
      platform,
      version: answer.version,
      // Only on this computer's Novogent: the address of a picture on this computer, for an <img>.
      pictureAddress: answer.pictures ? (path: string) => pictureAddress(String(path)) : null,
      setAttention: (attention: unknown) => {
        if (attention === null) waiting = null;
        ipcRenderer.send(CHANNELS.attention, attention);
      },
      notify: (note: unknown) => ipcRenderer.send(CHANNELS.notify, note),
      ring: (ring: unknown) => ipcRenderer.send(CHANNELS.ring, ring),
      onDecline: (next: (id: string) => void) => {
        const relay = (_event: unknown, id: unknown) => {
          if (typeof id === "string") next(id);
        };
        ipcRenderer.on(CHANNELS.decline, relay);
        return () => {
          ipcRenderer.removeListener(CHANNELS.decline, relay);
        };
      },
      onNotAsked: (next: (botId: string) => void) => {
        const relay = (_event: unknown, botId: unknown) => {
          if (typeof botId === "string") next(botId);
        };
        ipcRenderer.on(CHANNELS.notAsked, relay);
        return () => {
          ipcRenderer.removeListener(CHANNELS.notAsked, relay);
        };
      },
      setRest: (rest: unknown) => ipcRenderer.send(CHANNELS.rest, rest),
      setLanguage: (language: unknown) => ipcRenderer.send(CHANNELS.language, language),
      setTheme: (theme: unknown) => ipcRenderer.send(CHANNELS.theme, theme),
      openInBrowser: (path: unknown) =>
        gate.once(() => ipcRenderer.send(CHANNELS.openInBrowser, path), undefined),
      aside: answer.aside
        ? Object.freeze({
            ...answer.aside,
            setOnTop: (on: unknown) => ipcRenderer.send(CHANNELS.asideOnTop, on),
            openInMain: (path: unknown) =>
              gate.once(() => ipcRenderer.send(CHANNELS.asideToMain, path), undefined),
            close: () => ipcRenderer.send(CHANNELS.asideClose),
          })
        : null,
      openChatWindow: (path: unknown) =>
        gate.once(() => ipcRenderer.send(CHANNELS.openAside, path), undefined),
      lockState: () => ipcRenderer.invoke(CHANNELS.lockState),
      // Unpressed, it only answers how things stand.
      setLock: (after: unknown) =>
        gate.once(() => true, false)
          ? ipcRenderer.invoke(CHANNELS.setLock, after)
          : ipcRenderer.invoke(CHANNELS.lockState),
      showMenu: (at: unknown) => ipcRenderer.send(CHANNELS.menu, at),
      openFile: async (request: unknown): Promise<OpenFileResult> =>
        gate.once(() => ipcRenderer.invoke(CHANNELS.openFile, request), {
          ok: false,
          problem: "failed",
        }),
      switchCompany: (id: unknown) =>
        gate.once(() => ipcRenderer.send(CHANNELS.switchCompany, id), undefined),
      openCompanyWindow: (id: unknown) =>
        gate.once(() => ipcRenderer.send(CHANNELS.openCompanyWindow, id), undefined),
      moveCompany: (id: unknown, to: unknown) =>
        gate.while(() => ipcRenderer.send(CHANNELS.moveCompany, id, to)),
      addCompany: () => gate.once(() => ipcRenderer.send(CHANNELS.addCompany), undefined),
      manageWorkspaces: answer.installation
        ? () => ipcRenderer.send(CHANNELS.manageWorkspaces)
        : null,
      openWorkspace: async (url: unknown): Promise<boolean> =>
        gate.once(() => ipcRenderer.invoke(CHANNELS.openWorkspace, url), false),
      openAtLogin: () => ipcRenderer.invoke(CHANNELS.openAtLogin),
      // Unpressed, it only answers how things stand.
      setOpenAtLogin: (on: unknown) =>
        gate.once(() => true, false)
          ? ipcRenderer.invoke(CHANNELS.setOpenAtLogin, on)
          : ipcRenderer.invoke(CHANNELS.openAtLogin),
      setCompanyLook: (look: unknown) => ipcRenderer.send(CHANNELS.companyLook, look),
      onCompanies: (next: (list: CompanyChoice[]) => void) => {
        companyListeners.add(next);
        if (companyList) next(companyList);
        return () => {
          companyListeners.delete(next);
        };
      },
      onUpdate: (next: (status: UpdateStatus) => void) => {
        updateListeners.add(next);
        if (updateStatus) next(updateStatus);
        return () => {
          updateListeners.delete(next);
        };
      },
      checkForUpdates: (): Promise<void> => ipcRenderer.invoke(CHANNELS.updateCheck),
      // What `bots.send` takes as `from` when a Bot may work on this computer, once for each press
      // the main process itself saw. Nothing here tells the page what the person allowed.
      markMessage: (place: unknown): Promise<unknown> =>
        ipcRenderer.invoke(CHANNELS.deviceMark, place).catch(() => null),
      // Bots of this computer's own Novogent run here already.
      openComputer: answer.pictures
        ? null
        : () => gate.once(() => ipcRenderer.send(CHANNELS.openComputer), undefined),
      showScreen: async (): Promise<ScreenAnswer> =>
        gate.once(() => ipcRenderer.invoke(CHANNELS.showScreen), {
          ok: false,
          problem: "cancelled",
        }),
      screenKeys: answer.screenKeys,
      onPicture: (next: (png: Uint8Array) => void) => {
        pictureListener = next;
        if (picture) next(picture);
        picture = null;
        return () => {
          if (pictureListener === next) pictureListener = null;
        };
      },
      installUpdate: async (): Promise<boolean> =>
        gate.once(() => ipcRenderer.invoke(CHANNELS.updateInstall), false),
      onOpen: (next: (request: OpenRequest) => void) => {
        listener = next;
        if (waiting) next(waiting);
        waiting = null;
        return () => {
          if (listener === next) listener = null;
        };
      },
      onAnswer: (next: (request: AnswerRequest) => void) => {
        const relay = (_event: unknown, request: unknown) => {
          if (isAnswerRequest(request)) next(request);
        };
        ipcRenderer.on(CHANNELS.answer, relay);
        return () => {
          ipcRenderer.removeListener(CHANNELS.answer, relay);
        };
      },
      onWake: (next: (wake: Wake) => void) => {
        const relay = (_event: unknown, wake: unknown) => {
          if (isWake(wake)) next(wake);
        };
        ipcRenderer.on(CHANNELS.wake, relay);
        return () => {
          ipcRenderer.removeListener(CHANNELS.wake, relay);
        };
      },
    }),
  );
} else if (answer?.role === "setup") {
  contextBridge.exposeInMainWorld(
    "novogentSetup",
    Object.freeze({
      state: () => ipcRenderer.invoke(CHANNELS.setupState),
      connect: (address: string, openAtLogin: boolean | null) =>
        ipcRenderer.invoke(CHANNELS.setupConnect, address, openAtLogin),
      back: () => ipcRenderer.send(CHANNELS.setupBack),
      switchTo: (id: string) => ipcRenderer.send(CHANNELS.setupSwitch, id),
      createWorkspace: () => ipcRenderer.send(CHANNELS.setupCreateWorkspace),
      check: () => ipcRenderer.invoke(CHANNELS.setupCheck),
      openLocal: (openAtLogin: boolean | null) =>
        ipcRenderer.invoke(CHANNELS.setupOpenLocal, openAtLogin),
      install: Object.freeze({
        start: (flow: unknown) => ipcRenderer.invoke(CHANNELS.installStart, flow),
        answer: (answer: unknown) => ipcRenderer.invoke(CHANNELS.installAnswer, answer),
        cancel: () => ipcRenderer.send(CHANNELS.installCancel),
        pickFolder: (initial: unknown) => ipcRenderer.invoke(CHANNELS.installPickFolder, initial),
        openLink: (url: unknown) => ipcRenderer.send(CHANNELS.installLink, url),
        onEvent: (next: (event: unknown) => void) => {
          const relay = (_event: unknown, event: unknown) => next(event);
          ipcRenderer.on(CHANNELS.installEvent, relay);
          return () => {
            ipcRenderer.removeListener(CHANNELS.installEvent, relay);
          };
        },
      }),
    }),
  );
}
