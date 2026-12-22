import assert from "node:assert/strict";
import { test } from "node:test";

import { framePolicy, withHead } from "./frame";
import { besideFiles, pageManifest, pageProblems } from "./page";

test("a page's name, its block and the files it needs are read as a browser reads them", () => {
  const page = `<!doctype html><html><head><title lang="en">Sales &amp; stock</title>
    <script>const early = "<p>";</script>
    <script type="application/json" ID=novogent-app>{"icon":"store"}</script></head>
    <body><a href="other.html"><img src="img/a.png?v=2" srcset="img/b.png 1x, img/c.png 2x"></a>
    <style>i{background:url(img/d.png)}</style><script src="https://cdn.example.com/x.js"></script>
    <script>fetch("data.json"); import("./late.js")</script></body></html>`;
  assert.deepEqual(pageManifest(page, "bots/ada/index.html"), {
    manifest: { name: "ada", title: "Sales & stock", icon: "store" },
    derived: true,
  });
  assert.deepEqual(besideFiles(page).sort(), [
    "data.json",
    "img/a.png",
    "img/b.png",
    "img/c.png",
    "img/d.png",
    "late.js",
  ]);
  assert.match(
    pageProblems(page, new Set(besideFiles(page)), []).join(),
    /https:\/\/cdn\.example\.com/,
  );
  assert.equal(pageManifest(`<script id="novogent-app">{</script>`, "a.html"), null);
});

test("a page of tags nobody closed costs its length to read, not the square of it", () => {
  const started = performance.now();
  for (const piece of [
    "<title",
    "<title>",
    "<script id=novogent-app ",
    "<script id=novogent-app>",
    "<a",
    "<img",
    "<head ",
    "<html ",
    " src=",
    "url(",
    "fetch(  ",
    "from ",
  ]) {
    const page = piece.repeat(Math.floor((1024 * 1024) / piece.length));
    pageManifest(page, "a.html");
    pageProblems(page, new Set(), []);
    withHead(page, "");
  }
  assert.ok(performance.now() - started < 5000, `${performance.now() - started} ms`);
});

test("an app's policy never names the installation's own address, even when its manifest does", () => {
  const folder = "/app-frame/app-1/1.a.s/";
  const ancestors = ["https://company.example", "http://localhost:5732", "novogent://app"];
  const network = ["https://company.example", "wss://company.example", "https://api.example.com"];
  const policy = framePolicy({ host: "192.0.2.7:5731", folder }, network, ancestors);
  assert.ok(
    policy.includes(
      `default-src 192.0.2.7:5731${folder} https://company.example${folder} ` +
        `http://localhost:5732${folder} https://api.example.com '`,
    ),
    policy,
  );
  assert.match(policy, /frame-src https:\/\/api\.example\.com; form-action https:\/\/api/);
  assert.doesNotMatch(policy, /wss:|'self'/);
  assert.match(framePolicy({ host: "[2001:db8::1]:5731", folder }, [], []), /default-src 'self' /);
});
