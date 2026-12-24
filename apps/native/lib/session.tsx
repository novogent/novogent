import type { AppRouterClient } from "@novogent/api/routers/index";
import { APP_ORIGIN, LIVE_SOCKET_PATH, LIVE_STREAMS } from "@novogent/api/schemas/live-socket";
import {
  keepStorageFor,
  liveSocketLink,
  type PersonStorage,
  restLiveStreams,
  wakeLiveStreams,
} from "@novogent/core";
import { cookieAfter } from "@novogent/core/cookies";
import { type Api, ApiProvider, useQueryFailures } from "@novogent/core/queries";
import { useToast } from "@novogent/ui-native/components/toast";
import { createORPCClient, DynamicLink } from "@orpc/client";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { addNetworkStateListener } from "expo-network";
import { createContext, type ReactNode, useContext, useEffect, useMemo } from "react";
import { AppState } from "react-native";

import { requestLink } from "@/lib/server";
import { storageOf } from "@/lib/storage";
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
}

function open(workspace: Workspace, personId: string, kept: string, onLost: () => void): Opened {
  const { id, origin } = workspace;
  let cookie = kept;
  const headers = () => ({ cookie, origin: APP_ORIGIN });
  const socket = (path: string) => {
    // React Native takes the headers as a third argument, which the web's type does not know.
    const Socket = WebSocket as unknown as new (
      url: string,
      protocols: undefined,
      options: { headers: Record<string, string> },
    ) => WebSocket;
    return new Socket(`${origin.replace(/^http/, "ws")}${path}`, undefined, {
      headers: headers(),
    });
  };
  const requests = requestLink(origin, {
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
    opened.addEventListener("close", (event) => {
      if (event.code === SIGNED_OUT) onLost();
    });
    return opened;
  });
  const client: AppRouterClient = createORPCClient(
    new DynamicLink((_options, path) => (LIVE_STREAMS.has(path.join(".")) ? live : requests)),
  );
  const storage = storageOf(id);
  keepStorageFor(storage, personId);
  return {
    workspace,
    client,
    orpc: createTanstackQueryUtils(client),
    queryClient: new QueryClient(),
    storage,
    url: (path) => `${origin}${path}`,
    headers,
    socket,
    hangUp: () => live.close(),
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
  const { id, origin } = workspace;
  // Another address or person is another session; a name that changed is not.
  const opened = useMemo(
    () => open(workspace, person.id, cookie, onLost),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, origin, person.id, cookie],
  );
  const session = useMemo<Session>(
    () => ({
      ...opened,
      person,
      picture: person.image ?? null,
      signOut: onSignOut,
      reread: onLost,
    }),
    [opened, person, onSignOut, onLost],
  );
  const tell = useToast();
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
function useStayLive({ hangUp }: Opened) {
  useEffect(() => {
    const front = (state: string) => {
      if (state === "inactive") return;
      const here = state === "active";
      focusManager.setFocused(here);
      if (here) wakeLiveStreams(false);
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
      if (last !== undefined && last !== now && online && AppState.currentState === "active") {
        hangUp();
        wakeLiveStreams(true);
      }
      last = now;
    });
    return () => {
      app.remove();
      network.remove();
      hangUp();
    };
  }, [hangUp]);
}
