import assert from "node:assert/strict";
import { test } from "node:test";

import { appPath, botChatPath, linkCompany, linkInArguments, parseDeepLink } from "./deep-link.ts";
import {
  frameNavigation,
  mainNavigation,
  originOf,
  permissionAllowed,
  SETUP_ORIGIN,
  SETUP_URL,
  signInNavigation,
  windowOpen,
} from "./navigation.ts";
import { isAllowedOrigin, isLocalHost, parseServerAddress } from "./server-address.ts";

const SERVER = "https://novogent.example.com";
const BOT = "b~0123456789abcdef0123456789abcdef";
const origins = { server: SERVER, setup: SETUP_ORIGIN };

test("an address becomes the origins to try: https first, http only on the person's own network", () => {
  assert.deepEqual(parseServerAddress(`  novogent.example.com/bots/${BOT}?x=1 `), {
    ok: true,
    candidates: ["https://novogent.example.com"],
  });
  assert.deepEqual(parseServerAddress("192.168.1.5:5732"), {
    ok: true,
    candidates: ["https://192.168.1.5:5732", "http://192.168.1.5:5732"],
  });
  assert.deepEqual(parseServerAddress("http://localhost:5732/"), {
    ok: true,
    candidates: ["http://localhost:5732"],
  });
  assert.deepEqual(parseServerAddress("novogent-server"), {
    ok: true,
    candidates: ["https://novogent-server", "http://novogent-server"],
  });
  assert.deepEqual(parseServerAddress(""), { ok: false, problem: "empty" });
  assert.deepEqual(parseServerAddress("not an address"), { ok: false, problem: "invalid" });
  assert.deepEqual(parseServerAddress("ftp://novogent.example.com"), {
    ok: false,
    problem: "invalid",
  });
  assert.deepEqual(parseServerAddress("https://user:secret@novogent.example.com"), {
    ok: false,
    problem: "invalid",
  });
  assert.deepEqual(parseServerAddress("http://203.0.113.9"), { ok: false, problem: "insecure" });
});

test("plain http is for loopback, private ranges, Tailscale and local names only", () => {
  for (const host of ["localhost", "127.0.0.1", "10.1.2.3", "172.20.0.1", "100.101.102.103"])
    assert.equal(isLocalHost(host), true, host);
  for (const host of ["[::1]", "[fd12::1]", "box.local", "box.tail1234.ts.net", "nas"])
    assert.equal(isLocalHost(host), true, host);
  for (const host of ["8.8.8.8", "172.32.0.1", "novogent.example.com", "[2001:db8::1]"])
    assert.equal(isLocalHost(host), false, host);
  assert.equal(isAllowedOrigin("http://novogent.example.com"), false);
  assert.equal(isAllowedOrigin("https://novogent.example.com/"), false, "an origin has no path");
});

test("the main window keeps to the company's Novogent and the address page", () => {
  assert.equal(mainNavigation(`${SERVER}/bots/${BOT}`, origins), "allow");
  assert.equal(mainNavigation(SETUP_URL, origins), "allow");
  assert.equal(mainNavigation("https://example.com/", origins), "external");
  assert.equal(mainNavigation("mailto:ada@example.com", origins), "external");
  assert.equal(mainNavigation("file:///etc/passwd", origins), "block");
  assert.equal(mainNavigation("https://novogent.example.com.evil.test/", origins), "external");
  assert.equal(mainNavigation(`${SERVER}/`, { server: null, setup: SETUP_ORIGIN }), "external");
  assert.equal(
    mainNavigation("blob:https://novogent.example.com/1", origins),
    "block",
    "a picture's object URL never replaces the app",
  );
  assert.equal(originOf(SETUP_URL), SETUP_ORIGIN, "the shell's scheme has a real origin");
  assert.equal(originOf("novogent-other://setup/index.html"), null);
});

test("frames show the company's Novogent or documents the page draws, never another site", () => {
  assert.equal(frameNavigation(`${SERVER}/preview`, origins), true);
  assert.equal(frameNavigation("about:blank", origins), true);
  assert.equal(frameNavigation("blob:https://novogent.example.com/1", origins), true);
  assert.equal(frameNavigation("https://example.com/", origins), false);
});

test("a new window is a sign-in only when the company's Novogent opens it empty", () => {
  assert.equal(windowOpen("about:blank", SERVER, origins), "sign-in");
  assert.equal(windowOpen("", SERVER, origins), "sign-in");
  assert.equal(windowOpen("about:blank", SETUP_ORIGIN, origins), "block");
  assert.equal(windowOpen(`${SERVER}/settings`, SERVER, origins), "in-app");
  assert.equal(windowOpen("blob:https://novogent.example.com/1", SERVER, origins), "block");
  assert.equal(windowOpen("data:text/html,<p>hi</p>", SERVER, origins), "block");
  assert.equal(windowOpen("https://example.com/", SERVER, origins), "external");
  assert.equal(windowOpen("javascript:alert(1)", SERVER, origins), "block");
  assert.equal(windowOpen("file:///etc/passwd", SERVER, origins), "block");
  assert.equal(signInNavigation("https://accounts.example.com/"), true);
  assert.equal(signInNavigation("file:///etc/passwd"), false);
});

test("only the company's Novogent gets permissions, and only the microphone of media", () => {
  assert.equal(permissionAllowed("notifications", SERVER, SERVER), true);
  assert.equal(permissionAllowed("media", SERVER, SERVER, ["audio"]), true);
  assert.equal(permissionAllowed("media", SERVER, SERVER, ["audio", "video"]), false);
  assert.equal(permissionAllowed("geolocation", SERVER, SERVER), false);
  assert.equal(permissionAllowed("notifications", "https://example.com", SERVER), false);
  assert.equal(permissionAllowed("notifications", SERVER, null), false);
});

test("novogent:// links open paths of the web app or fill the address page", () => {
  const chat = `/bots/${BOT}`;
  assert.deepEqual(parseDeepLink(`novogent:/${chat}`), { kind: "open", path: chat });
  assert.deepEqual(parseDeepLink(`novogent://${chat}?text=Hi`), {
    kind: "open",
    path: `${chat}?text=Hi`,
  });
  assert.equal(parseDeepLink("novogent://bots/ada"), null);
  assert.equal(parseDeepLink("novogent:///bots/ada/memory"), null);
  assert.equal(appPath(`${chat}?with=ada`), null);
  assert.equal(appPath("/board?bot=ada"), null);
  assert.equal(appPath(`/board?bot=${BOT}`), `/board?bot=${BOT}`);
  assert.equal(appPath("/routines?bot=ada&routine=abc"), null);
  assert.equal(appPath(`/routines?bot=${BOT}&routine=abc`), `/routines?bot=${BOT}&routine=abc`);
  assert.equal(appPath("/company/memory/team/bot%3Aada"), null);
  assert.equal(appPath(`/company/memory/team/bot%3A${BOT}`), `/company/memory/team/bot%3A${BOT}`);
  assert.equal(appPath("/company/memory/team/person:u1"), "/company/memory/team/person:u1");
  assert.equal(appPath("/bots/new"), "/bots/new");
  assert.equal(appPath("/bots/from-link"), "/bots/from-link");
  assert.deepEqual(parseDeepLink("novogent://login?invite=abc"), {
    kind: "open",
    path: "/login?invite=abc",
  });
  assert.deepEqual(parseDeepLink("novogent://"), { kind: "open", path: "/" });
  assert.deepEqual(parseDeepLink("novogent://connect?server=novogent.example.com"), {
    kind: "connect",
    address: "novogent.example.com",
  });
  assert.equal(parseDeepLink("novogent://connect"), null);
  assert.equal(parseDeepLink("novogent:////evil.example.com"), null);
  assert.equal(parseDeepLink(`${SERVER}${chat}`), null);
  assert.equal(appPath("/bots/../settings"), "/settings");
  assert.equal(appPath("/bots/..//other.invalid"), null);
  assert.equal(appPath("//evil.example.com"), null);
  assert.equal(appPath("/\\evil.example.com"), null);
  assert.equal(
    linkInArguments(["/opt/novogent", "--flag", `novogent:/${chat}`]),
    `novogent:/${chat}`,
  );
  assert.equal(botChatPath(BOT), chat);
  assert.throws(() => botChatPath("ada"));
});

test("a topic link selects one saved company by origin, including its port", () => {
  const first = { id: "first", server: "http://localhost:5731" };
  const second = { id: "second", server: "http://localhost:5732" };
  const companies = [first, second];
  const chat = `novogent://bots/${BOT}`;
  const raw = `${chat}?server=http%3A%2F%2Flocalhost%3A5732&topic=topic%3A7&text=hello`;
  const link = parseDeepLink(raw);
  assert.ok(link?.kind === "open");
  assert.equal(link.path, `/bots/${BOT}?topic=topic%3A7&text=hello`);
  assert.equal(linkCompany(companies, link.server)?.id, "second");
  assert.equal(linkCompany([first], link.server), undefined, "removed company");
  assert.equal(linkCompany(companies), undefined, "no implicit choice between companies");
  assert.equal(linkCompany([first]), first);
  assert.equal(botChatPath(BOT, "topic:7"), `/bots/${BOT}?topic=topic%3A7`);
  assert.throws(() => botChatPath(BOT, "../other"));
  for (const search of [
    "topic=",
    "topic=one&topic=two",
    "topic=..%2Fother",
    "server=",
    "server=https://wrong.example/path",
    "server=https://a.test&server=https://b.test",
  ])
    assert.equal(parseDeepLink(`${chat}?${search}`), null, search);
});
