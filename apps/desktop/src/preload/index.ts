/**
 * All a page in the shell can reach. The page runs sandboxed with context isolation; the preload
 * asks the main process once which page it is and exposes only that page's API:
 *
 *   window.novogentDesktop  on the company's Novogent in the main window (apps/web/src/lib/desktop.ts)
 *   window.novogentSetup    on the shell's own address page and installer (src/setup/setup.ts)
 *
 * Any other page, such as a connection's sign-in in a sign-in window, gets nothing.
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
  type UpdateStatus,
  type Wake,
} from "../shared/channels.ts";

const reply: unknown = ipcRenderer.sendSync(CHANNELS.role);
const answer = isRoleAnswer(reply) ? reply : null;

const platform =
  process.platform === "darwin" ? "mac" : process.platform === "win32" ? "windows" : "linux";

if (answer?.role === "app") {
  // An open request that arrives before the page listens waits for it.
  let listener: ((request: OpenRequest) => void) | null = null;
  let waiting: OpenRequest | null = null;
  ipcRenderer.on(CHANNELS.open, (_event, request: unknown) => {
    if (!isOpenRequest(request)) return;
    if (listener) listener(request);
    else if (!request.activeOnly) waiting = request;
  });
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
      setLanguage: (language: unknown) => ipcRenderer.send(CHANNELS.language, language),
      setTheme: (theme: unknown) => ipcRenderer.send(CHANNELS.theme, theme),
      openInBrowser: (path: unknown) => ipcRenderer.send(CHANNELS.openInBrowser, path),
      showMenu: (at: unknown) => ipcRenderer.send(CHANNELS.menu, at),
      openFile: (request: unknown): Promise<OpenFileResult> =>
        ipcRenderer.invoke(CHANNELS.openFile, request),
      switchCompany: (id: unknown) => ipcRenderer.send(CHANNELS.switchCompany, id),
      openCompanyWindow: (id: unknown) => ipcRenderer.send(CHANNELS.openCompanyWindow, id),
      moveCompany: (id: unknown, to: unknown) => ipcRenderer.send(CHANNELS.moveCompany, id, to),
      addCompany: () => ipcRenderer.send(CHANNELS.addCompany),
      manageWorkspaces: answer.installation
        ? () => ipcRenderer.send(CHANNELS.manageWorkspaces)
        : null,
      openWorkspace: (url: unknown) => ipcRenderer.invoke(CHANNELS.openWorkspace, url),
      openAtLogin: () => ipcRenderer.invoke(CHANNELS.openAtLogin),
      setOpenAtLogin: (on: unknown) => ipcRenderer.invoke(CHANNELS.setOpenAtLogin, on),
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
      installUpdate: (): Promise<boolean> => ipcRenderer.invoke(CHANNELS.updateInstall),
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
