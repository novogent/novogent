import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

import {
  backupNow,
  checkUpdate,
  Cancelled,
  chooseLanguage,
  connect,
  control,
  createTranslate,
  defaultHome,
  serviceHome,
  doctor,
  logs,
  NeedsAnswer,
  pairCompanion,
  maintainCompanion,
  quickTunnel,
  readPackage,
  repair,
  restore,
  restoreAsked,
  rollback,
  status,
  uninstall,
  update,
  type Translate,
} from "@novogent/installer";
import { trustSystemCertificates } from "@novogent/installer/certificates";
import { isStartRefused } from "@novogent/installer/company-data";
import { installRelease } from "@novogent/installer/release";

import { onboard } from "./commands/onboard";
import { serve } from "./commands/serve";
import { withHermesValue } from "./hermes-flag";
import { packageRoot } from "./terminal";
import { createUi } from "./ui";

const COMMANDS = [
  "onboard",
  "companion",
  "doctor",
  "repair",
  "status",
  "start",
  "stop",
  "restart",
  "logs",
  "update",
  "rollback",
  "backup",
  "restore",
  "connect",
  "tunnel",
  "serve",
  "uninstall",
  "help",
] as const;
type Command = (typeof COMMANDS)[number];
const isCommand = (value: unknown): value is Command =>
  typeof value === "string" && (COMMANDS as readonly string[]).includes(value);

const options = {
  home: { type: "string" },
  lang: { type: "string" },
  yes: { type: "boolean", short: "y" },
  hermes: { type: "string" },
  "hermes-bin": { type: "string" },
  workspace: { type: "string" },
  port: { type: "string" },
  access: { type: "string" },
  hostname: { type: "string" },
  name: { type: "string" },
  url: { type: "string" },
  "remote-proxy": { type: "string" },
  "overwrite-dns": { type: "boolean" },
  "no-service": { type: "boolean" },
  "no-gateway-service": { type: "boolean" },
  "no-open": { type: "boolean" },
  "skip-browser": { type: "boolean" },
  memory: { type: "boolean" },
  "no-memory": { type: "boolean" },
  follow: { type: "boolean", short: "f" },
  tunnel: { type: "boolean" },
  quick: { type: "boolean" },
  purge: { type: "boolean" },
  check: { type: "boolean" },
  release: { type: "boolean" },
  "keep-hermes": { type: "boolean" },
  "key-file": { type: "string" },
  stdin: { type: "boolean" },
  log: { type: "string" },
  version: { type: "boolean", short: "v" },
  help: { type: "boolean", short: "h" },
} as const;

function help(t: Translate): string {
  const rows: Array<[string, string]> = [
    ["onboard", t("help.onboard")],
    ["companion [--url <origin>] [--name <name>] [--stdin]", t("help.companion")],
    ["doctor", t("help.doctor")],
    ["repair [--name <name>]", t("help.repair")],
    ["status", t("help.status")],
    ["start | stop | restart", t("help.control")],
    ["logs [-f] [--tunnel]", t("help.logs")],
    ["update [--hermes | --name <name>]", t("help.update")],
    ["update --check [--hermes]", t("help.updateCheck")],
    ["rollback [--name <name>]", t("help.rollback")],
    ["backup", t("help.backup")],
    ["restore <file> [--key-file <path>]", t("help.restore")],
    ["connect [--access <kind>]", t("help.connect")],
    ["tunnel --quick", t("help.quick")],
    ["serve", t("help.serve")],
    ["uninstall [--purge | --name <name>]", t("help.uninstall")],
  ];
  const width = Math.max(...rows.map(([name]) => name.length));
  return [
    t("help.usage"),
    "",
    ...rows.map(([name, text]) => `  novogent ${name.padEnd(width)}  ${text}`),
    "",
    t("help.options"),
    `  --home <path>   ${t("help.home")}`,
    `  --lang tr|en    ${t("help.lang")}`,
    `  --yes, -y       ${t("help.yes")}`,
    `  --access local|lan|cloudflare|cloudflare-token|tailscale|proxy`,
    `                  ${t("help.access")}`,
    `  --memory | --no-memory`,
    `                  ${t("help.memory")}`,
    "",
  ].join("\n");
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: withHermesValue(argv),
    options,
    allowPositionals: true,
    strict: true,
  });
  const language = chooseLanguage(values.lang);
  const t = await createTranslate(language);
  if (values.version) {
    const { version, commit } = readPackage(packageRoot());
    process.stdout.write(`novogent ${version}${commit ? ` (${commit.slice(0, 7)})` : ""}\n`);
    return 0;
  }
  const command = positionals[0] ?? "help";
  if (values.help || command === "help" || !isCommand(command)) {
    process.stdout.write(help(t));
    return isCommand(command) || command === "help" ? 0 : 2;
  }
  // A flag that promises to change nothing never runs a command that would.
  if (values.check && (command !== "update" || values.name !== undefined)) {
    process.stdout.write(help(t));
    return 2;
  }
  trustSystemCertificates();
  const home = values.home ?? defaultHome();
  // A workspace uses the shared executable. Only the installation can replace or remove it.
  if (
    serviceHome(resolve(home)) !== resolve(home) &&
    !["backup", "restore", "doctor"].includes(command)
  ) {
    process.stdout.write(help(t));
    return 2;
  }
  if (
    values.name !== undefined &&
    !["companion", "repair", "rollback", "uninstall", "update"].includes(command)
  ) {
    process.stdout.write(help(t));
    return 2;
  }
  if (command === "serve") {
    await serve({ home, ...(values.log ? { log: values.log } : {}) });
    return -1;
  }

  const attended = !values.yes && Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const ui = createUi(t, attended);
  const access = {
    ...(values.access ? { access: values.access } : {}),
    ...(values.hostname ? { hostname: values.hostname } : {}),
    ...(values.url ? { url: values.url } : {}),
    ...(values["remote-proxy"] !== undefined ? { remoteProxy: values["remote-proxy"] } : {}),
    ...(values["overwrite-dns"] !== undefined ? { overwriteDns: values["overwrite-dns"] } : {}),
  };
  try {
    if (
      values.name !== undefined &&
      (command === "update" ||
        command === "repair" ||
        command === "rollback" ||
        command === "uninstall")
    )
      return await maintainCompanion(ui, {
        home,
        address: values.name,
        source: packageRoot(),
        action: command,
        purge: values.purge ?? false,
        withHermes: values.hermes === "update",
      });
    switch (command) {
      case "onboard":
        return await onboard(ui, {
          home,
          source: packageRoot(),
          language,
          ...access,
          ...(values.hermes ? { hermes: values.hermes } : {}),
          ...(values["hermes-bin"] ? { hermesBin: values["hermes-bin"] } : {}),
          ...(values.workspace ? { workspace: values.workspace } : {}),
          ...(values.port ? { port: values.port } : {}),
          service: !values["no-service"],
          gatewayService: !values["no-gateway-service"],
          open: !values["no-open"],
          skipBrowser: values["skip-browser"] ?? false,
          ...(values.memory ? { memory: true } : values["no-memory"] ? { memory: false } : {}),
        });
      case "companion":
        return await pairCompanion(ui, {
          home,
          source: packageRoot(),
          address: values.name,
          origin: values.url,
          hermesBin: values["hermes-bin"],
          readCode: values.stdin ? () => readFileSync(0, "utf8").trim() : undefined,
        });
      case "doctor":
        return await doctor(ui, home);
      case "repair": {
        const result = await repair(ui, home, { restart: true });
        return result?.reachable ? 0 : 1;
      }
      case "status":
        return await status(ui, home);
      case "start":
      case "stop":
      case "restart":
        return await control(ui, home, command);
      case "logs":
        return await logs(ui, home, values.follow ?? false, values.tunnel ? "tunnel" : "server");
      case "update": {
        // The server starts an update from the release channel this way, apart from itself; the
        // update's own record is all it tells.
        if (values.release) return await installRelease(home);
        const withHermes = values.hermes === "update";
        if (values.check) return await checkUpdate(ui, home, packageRoot(), withHermes);
        return await update(ui, home, packageRoot(), withHermes, {
          keepHermes: values["keep-hermes"] ?? false,
        });
      }
      case "rollback":
        return await rollback(ui, home);
      case "backup":
        return await backupNow(ui, home);
      case "restore": {
        // The server starts a restore asked in the app this way, apart from itself: the backup and
        // its recovery key come on the input, and the restore's record is all it tells.
        if (values.stdin) {
          let asked = "";
          for await (const chunk of process.stdin.setEncoding("utf8")) asked += chunk;
          return (await restoreAsked(home, asked))?.outcome === "failed" ? 1 : 0;
        }
        const file = positionals[1];
        if (!file) {
          process.stdout.write(help(t));
          return 2;
        }
        // A key file, never the key itself, so it stays out of the shell's history.
        const keyFile = values["key-file"];
        const key = keyFile ? readFileSync(keyFile, "utf8").trim() : undefined;
        return await restore(ui, home, resolve(file), key);
      }
      case "connect":
        return await connect(ui, home, access);
      case "tunnel":
        if (!values.quick) {
          process.stdout.write(help(t));
          return 2;
        }
        return await quickTunnel(
          ui,
          home,
          new Promise((done) => {
            process.once("SIGINT", () => done());
            process.once("SIGTERM", () => done());
          }),
        );
      case "uninstall":
        return await uninstall(ui, home, values.purge ?? false);
    }
  } catch (error) {
    if (error instanceof Cancelled) {
      ui.outro(t("common.cancelled"));
      return 130;
    }
    if (error instanceof NeedsAnswer) {
      ui.fail(t("common.needsAnswer", { question: error.message }));
      return 2;
    }
    ui.fail(error instanceof Error ? error.message : String(error));
    return 1;
  }
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => {
    // `serve` keeps the process for the server it loaded.
    if (code >= 0) process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(
      isStartRefused(error)
        ? `${error.message}\n`
        : `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
    );
    process.exitCode = 1;
  },
);
