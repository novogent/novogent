import type { AppRouterClient } from "@novogent/api/routers/index";
import { APP_ORIGIN, LIVE_SOCKET_PATH, LIVE_STREAMS } from "@novogent/api/schemas/live-socket";
import {
  keepStorageFor,
  liveSocketLink,
  type PersonStorage,
  restLiveStreams,
  wakeLiveStreams,
} from "@novogent/core";
import { cookieAfter, cookieHeader } from "@novogent/core/cookies";
import {
  type Api,
  ApiProvider,
  useQueryFailures,
  workspaceQueryClient,
} from "@novogent/core/queries";
import { useToast } from "@novogent/ui-native/components/toast";
import { createORPCClient, DynamicLink } from "@orpc/client";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  focusManager,
  onlineManager,
  type QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { addNetworkStateListener } from "expo-network";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { AppState } from "react-native";

import { type Door, doorOf } from "@/lib/address";
import { inCallMode } from "@/lib/audio-session";
import { requestLink } from "@/lib/server";
import { storageOf } from "@/lib/storage";
import { emptyTemporaryFiles } from "@/lib/temporary-files";
import { keepSession, type Person, type Workspace } from "@/lib/workspaces";

/** The server's close of a socket whose person was signed out. */
const SIGNED_OUT = 4401;

/** The open workspace with a person signed in. */
export interface Session {
  workspace: Workspace;
  person: Person;
  client: AppRouterClient;
  orpc: Api["orpc"];
  storage: PersonStorage;
  picture: string | null;
  /** Signs this phone out and shows the sign-in. */
  signOut: () => Promise<void>;
  /** Reads the person again, after they changed their name or picture. */
  reread: () => void;
  /** The server's own address of a path, such as a Bot's picture. */
  url: (path: string) => string;
  /** What a request made outside `client` carries to be this person's: pictures, files, frames. */
  headers: () => Record<string, string>;
  /** A socket of the server at `path`, opened as this person. */
  socket: (path: string) => WebSocket;
}

interface Opened extends Omit<Session, "person" | "picture" | "signOut" | "reread"> {
  queryClient: QueryClient;
  /** Ends the live socket; the next call opens another. */
  hangUp: () => void;
  door: Door;
}

function open(workspace: Workspace, personId: string, kept: string, onLost: () => void): Opened {
  const { id } = workspace;
  const door = doorOf(workspace);
  let cookie = kept;
  // The sign-in goes nowhere while the address is being asked for. The app names no origin: the
  // server takes one as a browser's and lets only its own pages call.
  const headers = (): Record<string, string> =>
    door.origin() ? { cookie: cookieHeader(cookie) } : {};
  const address = () => door.origin() ?? workspace.origin;
  const socket = (path: string) => {
    if (!door.origin()) throw new TypeError("Network request failed");
    // React Native takes the headers as a third argument, which the web's type does not know.
    const Socket = WebSocket as unknown as new (
      url: string,
      protocols: undefined,
      options: { headers: Record<string, string> },
    ) => WebSocket;
    return new Socket(`${address().replace(/^http/, "ws")}${path}`, undefined, {
      // Without one the phone names the server's address, which is not always one the server knows.
      headers: { ...headers(), origin: APP_ORIGIN },
    });
  };
  const requests = requestLink(door.wait, {
    headers,
    onAnswer: (response) => {
      if (response.status === 401) onLost();
      const next = cookieAfter(cookie, response.headers.get("set-cookie"));
      if (next === cookie) return;
      cookie = next;
      void keepSession(id, next);
    },
  });
  const live = liveSocketLink(() => {
    const opened = socket(LIVE_SOCKET_PATH);
    let reached = false;
    opened.addEventListener("open", () => {
      reached = true;
    });
    opened.addEventListener("close", (event) => {
      if (event.code === SIGNED_OUT) onLost();
      // The address may be gone while the phone's network stays, so the next try asks for another.
      else if (!reached) void door.settle();
    });
    return opened;
  });
  const client: AppRouterClient = createORPCClient(
    new DynamicLink(async (_options, path) => {
      if (!LIVE_STREAMS.has(path.join("."))) return requests;
      // A socket opened before the address is known fails, and the app would start as cut off.
      await door.wait();
      return live;
    }),
  );
  const storage = storageOf(id);
  keepStorageFor(storage, personId);
  return {
    workspace,
    client,
    orpc: createTanstackQueryUtils(client),
    queryClient: workspaceQueryClient(),
    storage,
    url: (path) => `${address()}${path}`,
    headers,
    socket,
    hangUp: () => live.close(),
    door,
  };
}

const SessionContext = createContext<Session | null>(null);

/** The open workspace, on every screen behind the sign-in. */
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession is used without a person signed in");
  return session;
}

/**
 * Opens the workspace for the screens inside it. `onLost` runs when the server says the sign-in is
 * over. The live streams rest while the app is away and start over on another network.
 */
export function SessionProvider({
  workspace,
  person,
  cookie,
  onLost,
  onSignOut,
  children,
}: {
  workspace: Workspace;
  person: Person;
  cookie: string;
  /** The server no longer knows the sign-in, or the person changed: read it again. */
  onLost: () => void;
  onSignOut: () => Promise<void>;
  children: ReactNode;
}) {
  const { id } = workspace;
  // Another person is another session; another address or a name that changed is not.
  const opened = useMemo(
    () => open(workspace, person.id, cookie, onLost),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, person.id, cookie],
  );
  // A new address gives the pictures new addresses, so what draws them reads the session again.
  const origin = useSyncExternalStore(opened.door.listen, opened.door.origin);
  const session = useMemo<Session>(
    () => ({
      ...opened,
      workspace: origin ? { ...opened.workspace, origin } : opened.workspace,
      person,
      picture: person.image ?? null,
      signOut: onSignOut,
      reread: onLost,
    }),
    [opened, origin, person, onSignOut, onLost],
  );
  const tell = useToast();
  // However the session ends, no file it opened or picked stays on the phone.
  useEffect(() => emptyTemporaryFiles, [opened]);
  useStayLive(opened);
  const api = useMemo<Api>(
    () => ({ client: opened.client, orpc: opened.orpc, tell }),
    [opened, tell],
  );
  return (
    <SessionContext.Provider value={session}>
      <QueryClientProvider client={opened.queryClient}>
        <ApiProvider value={api}>
          <Failures />
          {children}
        </ApiProvider>
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}

function Failures() {
  useQueryFailures(useToast());
  return null;
}

/** Follows the app to the back and to another network, where a connection dies without a word. */
function useStayLive({ hangUp, door }: Opened) {
  useEffect(() => {
    // A call goes on behind a locked screen, and the Bot's replies in it come over the same stream.
    let kept = false;
    const front = (state: string) => {
      if (state === "inactive") return;
      const here = state === "active";
      focusManager.setFocused(here);
      if (here) {
        // The call may have ended back there, and the kept stream with it.
        const stale = kept;
        kept = false;
        void door.settle().then(() => wakeLiveStreams(stale));
      } else if (inCallMode()) kept = true;
      else {
        restLiveStreams();
        hangUp();
      }
    };
    const app = AppState.addEventListener("change", front);
    let last: string | undefined;
    const network = addNetworkStateListener(({ type, isConnected }) => {
      const online = isConnected !== false;
      onlineManager.setOnline(online);
      const now = `${type} ${online}`;
      const live = AppState.currentState === "active" || inCallMode();
      if (last !== undefined && last !== now && online && live) {
        // At rest first, or the cut streams count as dropped and the list says so for a moment.
        restLiveStreams();
        hangUp();
        void door.settle({ shut: true }).then(() => wakeLiveStreams(true));
      }
      last = now;
    });
    return () => {
      app.remove();
      network.remove();
      hangUp();
    };
  }, [hangUp, door]);
}
