import { GROUNDS, oklchHex } from "@novogent/tokens";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import { LIVE_SOCKET_PATH } from "@novogent/api/schemas/live-socket";
import { PREFERENCE_KEYS } from "@novogent/core/preferences";
import {
  fallbackLanguage,
  languages,
  readsInstead,
  sourceLanguages,
} from "@novogent/i18n/languages";
import { app as fallbackApp } from "@novogent/i18n/fallback-app";
import react from "@vitejs/plugin-react";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { ENV } from "./src/env.ts";

const CATALOG_ENTRY = /packages\/i18n\/src\/locales\/([\w-]+)\/index\.ts$/;
const AVATAR_ENTRY = /packages\/i18n\/src\/locales\/([\w-]+)\/avatar\.ts$/;

/** The language chunks the service worker keeps from the install on: the source languages'. */
const translatedChunk = (url: string) => {
  const language =
    /(?:^|\/)(?:catalog|avatar-words)-([a-z]{2,3}(?:-(?:[A-Z]{2}|[A-Z][a-z]{3})(?=-))?)-/.exec(
      url,
    )?.[1];
  return language !== undefined && !sourceLanguages.some((source) => source === language);
};

/**
 * Each language's catalog is a chunk of its own, named `catalog-<language>` so `pnpm perf:check`
 * can weigh the shell with one. The entry imports the active one before its first render, so the
 * page asks for it beside the shell: a script ahead of the entry picks the language the way
 * `main.tsx` does (the stored choice, else the browser's languages, as `nearestLanguage` compares
 * them) and preloads that catalog, with the fallback's beside a translated language.
 */
function catalogPreload(): Plugin {
  return {
    name: "novogent:catalog-preload",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, context) {
        const catalogs: Record<string, string> = {};
        for (const chunk of Object.values(context.bundle ?? {})) {
          const language =
            chunk.type === "chunk" ? CATALOG_ENTRY.exec(chunk.facadeModuleId ?? "")?.[1] : null;
          if (language) catalogs[language] = `/${chunk.fileName}`;
        }
        const missing = languages.filter((language) => !catalogs[language]);
        if (missing.length > 0)
          throw new Error(`the build holds no catalog chunk for ${missing.join(", ")}`);
        const shapes = languages.map((language) => {
          const { language: base, script, region } = new Intl.Locale(language).maximize();
          return [language, `${base}-${script}`, region];
        });
        const pick = `var c=${JSON.stringify(catalogs)},s=${JSON.stringify(shapes)},r=${JSON.stringify(readsInstead)},h=function(l){return Object.prototype.hasOwnProperty.call(c,l)},l=null;try{l=localStorage.getItem(${JSON.stringify(PREFERENCE_KEYS.language)})}catch(e){}if(!h(l)){l=null;for(var p=navigator.languages||[],i=0;i<p.length&&!l;i++){try{var m=new Intl.Locale(p[i]).maximize(),n=s.filter(function(x){return x[1]===m.language+"-"+m.script}),e=n.filter(function(x){return x[2]===m.region})[0]||s.filter(function(x){return x[0]===r[m.language]})[0]||n[0];if(e)l=e[0]}catch(e){}}l=l||${JSON.stringify(fallbackLanguage)}}(${JSON.stringify(sourceLanguages)}.indexOf(l)<0?[l,${JSON.stringify(fallbackLanguage)}]:[l]).forEach(function(a){var k=document.createElement("link");k.rel="modulepreload";k.crossOrigin="";k.href=c[a];document.head.appendChild(k)})`;
        // Ahead of the stylesheet: an inline script after one waits for it to load.
        const charset = /<meta charset="UTF-8" \/>/;
        if (!charset.test(html)) throw new Error("index.html has no charset meta to follow");
        return html.replace(
          charset,
          (meta) => `${meta}\n    <script>(function(){${pick}})()</script>`,
        );
      },
    },
  };
}

/**
 * In development every answer says `no-cache` unless Vite gives it a rule of its own (optimized
 * dependencies are immutable): a CDN in front of a tunnel keeps public files and the PWA worker for
 * hours otherwise.
 */
function noCacheInDevelopment(): Plugin {
  return {
    name: "novogent:no-cache-in-development",
    configureServer(server) {
      server.middlewares.use((_request, response, next) => {
        response.setHeader("cache-control", "no-cache");
        next();
      });
    },
  };
}

/**
 * The server's own paths, forwarded in development so the app calls them at the address it was
 * opened at and works at every address the server trusts. `/plugin/tools` stays off the list: the
 * server trusts a tool call by its loopback address, which every call through this proxy has.
 */
const SERVER_PATHS = ["/rpc", "/api", "/hooks/", "/files/raw", "/bot-images/", "/app-frame/"];

/**
 * Addresses the service worker never answers with the app's page: the server's own, so a file
 * opened in a new tab arrives as the file. `/api` covers `/api-reference` too.
 */
const OWN_NAVIGATIONS = [...SERVER_PATHS, "/screen/", "/voice/"].map(
  (path) => new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}`),
);

/**
 * Forwards the server's paths and its sockets to the server while Vite serves. The address is
 * read in the hook, so a tool that only loads this file (the unused-code check, run from the
 * repository root without the web app's environment) never reads it.
 */
function serverProxy(): Plugin {
  return {
    name: "novogent:server-proxy",
    apply: "serve",
    config: () => {
      const target = ENV.VITE_SERVER_URL;
      if (!target) throw new Error("VITE_SERVER_URL names the server Vite forwards to; set it.");
      return {
        server: {
          proxy: {
            ...Object.fromEntries(SERVER_PATHS.map((path) => [path, target])),
            // Under `/rpc`, whose entry takes no socket, so Vite passes this socket on to here.
            [LIVE_SOCKET_PATH]: { target, ws: true },
            "/screen/": { target, ws: true },
            "/voice/": { target, ws: true },
          },
        },
      };
    },
  };
}

/**
 * Serves the Emojibase files the reaction picker reads from the app's own origin, so a company's
 * browsers never ask a CDN for them: in development from the installed package, in a build as files
 * under `assets/` (kept for a year by the server, so the path carries the package's version). The
 * service worker leaves them out; a browser fetches them the first time it opens the picker and
 * keeps the parsed list in its storage. `__EMOJIBASE_URL__` names the folder.
 */
function emojibaseData(): Plugin {
  const manifest = createRequire(import.meta.url).resolve("emojibase-data/package.json");
  const { version } = JSON.parse(readFileSync(manifest, "utf8")) as { version: string };
  const folder = `assets/emojibase/${version}`;
  // English only: the picker's Turkish words come from the catalogs, and Emojibase has no Turkish.
  const files = ["en/data.json", "en/messages.json"];
  const read = (file: string) => readFileSync(join(dirname(manifest), file));
  return {
    name: "novogent:emojibase-data",
    config: () => ({ define: { __EMOJIBASE_URL__: JSON.stringify(`/${folder}`) } }),
    configureServer(server) {
      server.middlewares.use(`/${folder}`, (request, response, next) => {
        const file = files.find((each) => request.url === `/${each}`);
        if (!file) return next();
        response.setHeader("content-type", "application/json");
        response.end(read(file));
      });
    },
    generateBundle() {
      for (const file of files)
        this.emitFile({ type: "asset", fileName: `${folder}/${file}`, source: read(file) });
    },
  };
}

/** Matches the owners of the reply renderers, which load only when a reply has maths or a diagram. */
const RENDERER = /src[\\/]lib[\\/](?:diagram|math)\.ts$/;

/**
 * Collects the chunks only the reply renderers reach (KaTeX, Mermaid and the dozens of chunks
 * Mermaid splits into), so the service worker leaves them out of the install: several megabytes a
 * phone would otherwise fetch for a diagram it may never show. They load the first time one does.
 */
function replyRenderers(): { plugin: Plugin; lazy: Set<string> } {
  const lazy = new Set<string>();
  const plugin: Plugin = {
    name: "novogent:reply-renderers",
    apply: "build",
    generateBundle(_options, bundle) {
      const chunks = new Map<string, { imports: string[]; dynamicImports: string[] }>();
      const roots: string[] = [];
      const entries: string[] = [];
      for (const file of Object.values(bundle)) {
        if (file.type !== "chunk") continue;
        chunks.set(file.fileName, file);
        if (RENDERER.test(file.facadeModuleId ?? "")) roots.push(file.fileName);
        if (file.isEntry) entries.push(file.fileName);
      }
      const reach = (from: string[], stop: Set<string>) => {
        const seen = new Set<string>();
        const walk = (name: string) => {
          if (seen.has(name) || stop.has(name)) return;
          seen.add(name);
          const chunk = chunks.get(name);
          for (const next of [...(chunk?.imports ?? []), ...(chunk?.dynamicImports ?? [])])
            walk(next);
        };
        for (const name of from) walk(name);
        return seen;
      };
      const elsewhere = reach(entries, new Set(roots));
      for (const name of reach(roots, new Set())) if (!elsewhere.has(name)) lazy.add(name);
    },
  };
  return { plugin, lazy };
}

const renderers = replyRenderers();

/**
 * The installed folders of the reply renderers' libraries and everything they depend on. Their
 * modules get chunk groups of their own: grouped with the routes' shared modules, a few kilobytes of
 * Mermaid would join a route's chunks and load on every visit to it.
 */
function rendererPackages(names: string[]): string[] {
  const found = new Set<string>();
  const visit = (name: string, from: string) => {
    let manifest: string;
    try {
      manifest = createRequire(join(from, "noop.js")).resolve(`${name}/package.json`);
    } catch {
      return;
    }
    const folder = realpathSync(dirname(manifest));
    if (found.has(folder)) return;
    found.add(folder);
    const { dependencies = {} } = JSON.parse(readFileSync(manifest, "utf8")) as {
      dependencies?: Record<string, string>;
    };
    for (const dependency of Object.keys(dependencies)) visit(dependency, folder);
  };
  for (const name of names) visit(name, import.meta.dirname);
  return [...found].map((folder) => folder + sep);
}

const rendererFolders = rendererPackages(["mermaid", "katex"]);
const inRenderer = (id: string) => rendererFolders.some((folder) => id.startsWith(folder));

export default defineConfig({
  // Novogent's development ports are 5731 to 5740; the web app takes 5732.
  server: {
    port: 5732,
    // Every interface, as the server listens in development: a reverse proxy on the same machine,
    // such as a tunnel's container, reaches Vite on a bridge address, never on loopback.
    host: true,
    fs: {
      // Vite serves any file under the workspace root, so the development database and the
      // development Hermes home stay out once the dev server is reachable from another machine. A
      // list here replaces Vite's own, which the first six patterns repeat.
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem,key,p12,pfx,cer,der}",
        ".npmrc",
        ".yarnrc.yml",
        "**/.git/**",
        "*.db",
        "*.db-*",
        "**/.dev/**",
      ],
    },
  },
  preview: {
    port: 5732,
  },
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    rolldownOptions: {
      output: {
        // Everything the entry loads statically goes into one chunk. Left alone, the bundler keeps a
        // small chunk for each set of routes sharing a module, and each is a request before the
        // first paint: on a phone network every request waits a round trip, six at a time over
        // HTTP/1.1. Only modules the entry loads anyway join it, so no route's own code moves up.
        // Below it, modules two or more routes share are grouped by the routes that use them, and
        // groups under 5 KB join their closest neighbour rather than each being one more request. A
        // route's own modules stay out of the groups: merged into a neighbour, they would load with
        // every route that neighbour serves (ADR-043 records the measurements).
        chunkFileNames: (chunk) => {
          const language = CATALOG_ENTRY.exec(chunk.facadeModuleId ?? "")?.[1];
          if (language) return `assets/catalog-${language}-[hash].js`;
          const avatar = AVATAR_ENTRY.exec(chunk.facadeModuleId ?? "")?.[1];
          return avatar ? `assets/avatar-words-${avatar}-[hash].js` : "assets/[name]-[hash].js";
        },
        codeSplitting: {
          groups: [
            { name: "shell", tags: ["$initial"], priority: 3 },
            // The icons the shell does not hold, in one chunk that imports only the shell. Grouped
            // with the code that uses them, an icon can land in a chunk that imports its user's
            // chunk back; the user then runs first and a module-level list of icons (the rail's
            // pages) holds undefined.
            { name: "icons", test: /[\\/]lucide-react[\\/]/, priority: 2 },
            // Below the shell, which keeps the preload helper the renderers' imports also reach.
            {
              name: "renderer",
              test: inRenderer,
              entriesAware: true,
              entriesAwareMergeThreshold: 5_000,
              priority: 2,
            },
            {
              name: "shared",
              entriesAware: true,
              entriesAwareMergeThreshold: 5_000,
              minShareCount: 2,
              priority: 1,
            },
          ],
        },
      },
    },
  },
  plugins: [
    // First, so its header is set before any other plugin's middleware answers.
    noCacheInDevelopment(),
    varlockVitePlugin({ ssrInjectMode: "auto-load" }),
    serverProxy(),
    tailwindcss(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    react(),
    catalogPreload(),
    emojibaseData(),
    renderers.plugin,
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        // The fonts for English and Turkish text and titles too, so an installed app never waits
        // on the network for them; the other scripts' subsets load on demand.
        globPatterns: [
          "**/*.{js,css,html,png,svg,ico}",
          "**/inter-latin-wght-normal-*.woff2",
          "**/inter-latin-ext-wght-normal-*.woff2",
          "**/roundo-variable-*.woff2",
        ],
        // Inside the generated worker: how an update reaches the app (public/update-worker.js), and
        // push and notification clicks (public/push-worker.js).
        importScripts: ["update-worker.js", "push-worker.js"],
        navigateFallbackDenylist: OWN_NAVIGATIONS,
        manifestTransforms: [
          (entries) => ({
            manifest: entries.filter(
              (entry) =>
                !renderers.lazy.has(entry.url.replace(/^\//, "")) && !translatedChunk(entry.url),
            ),
            warnings: [],
          }),
        ],
        // A person reads one language: the others stay out of the install, and the one they use is
        // kept once it loaded, so the app opens offline in it.
        runtimeCaching: [
          {
            urlPattern: /\/assets\/(?:catalog|avatar-words)-/,
            handler: "CacheFirst",
            options: { cacheName: "languages", expiration: { maxEntries: 6 } },
          },
        ],
      },
      manifest: {
        name: fallbackApp.name,
        short_name: fallbackApp.name,
        description: fallbackApp.tagline,
        theme_color: oklchHex(GROUNDS.frame.l, GROUNDS.frame.c, GROUNDS.frame.h),
      },
      pwaAssets: { disabled: false, config: true },
      // dev-dist holds no build output, so the font patterns above would warn on every dev start;
      // this precaches an empty file there instead and leaves the production worker unchanged.
      devOptions: { enabled: true, suppressWarnings: true },
    }),
  ],
});
