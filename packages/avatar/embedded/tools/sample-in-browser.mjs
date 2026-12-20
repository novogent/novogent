// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
// The later expressions move the eyes by moving the head, so they are read off a real face in a
// browser. The page's clock is this file's: it moves in 10 ms steps and the eyes are read every 20 ms.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const PACKAGES = fileURLToPath(new URL("../../../", import.meta.url));
const LONGEST = 12_000;
const PAGE = `<!doctype html>
<script type="importmap">{ "imports": { "@novogent/tokens": "/tokens/src/index.ts" } }</script>
<script type="module">
  import "/avatar/src/engine/index.js";
  await Promise.all(["fly", "sneeze", "more"].map((name) => import("/avatar/src/engine/expressions/" + name + ".js")));
  document.body.innerHTML = '<ng-avatar id="face" size="240" auto-sleep="0" idle-gaze="false" motion="full"></ng-avatar>';
</script><body></body>`;

/** The source of the avatar and of the tokens it reads, their TypeScript as JavaScript. */
async function serveSource() {
  const server = createServer(async (request, response) => {
    const path = normalize(new URL(request.url, "http://face").pathname);
    if (path === "/") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(PAGE);
      return;
    }
    try {
      const text = await readFile(join(PACKAGES, path), "utf8");
      response.writeHead(200, { "content-type": "text/javascript" });
      response.end(extname(path) === ".ts" ? stripTypeScriptTypes(text) : text);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

/** Runs in the page before its scripts: time, timers and animation frames move only by `advance`. */
function ownTheClock() {
  // A flight tugs at random; without chance, two samplings of the same engine are equal.
  Math.random = () => 0.5;
  let now = 0;
  let id = 0;
  const timers = [];
  const frames = [];
  const drop = (list) => (wanted) => {
    const at = list.findIndex((entry) => entry.id === wanted);
    if (at >= 0) list.splice(at, 1);
  };
  const opened = Date.now();
  performance.now = () => now;
  Date.now = () => opened + now;
  window.setTimeout = (fn, ms = 0, ...args) => {
    timers.push({ id: ++id, at: now + Math.max(0, ms), fn: () => fn(...args) });
    return id;
  };
  window.setInterval = (fn, ms) => {
    timers.push({ id: ++id, at: now + ms, every: ms, fn });
    return id;
  };
  window.clearTimeout = window.clearInterval = drop(timers);
  window.requestAnimationFrame = (fn) => {
    frames.push({ id: ++id, fn });
    return id;
  };
  window.cancelAnimationFrame = drop(frames);
  window.advance = async (ms) => {
    const end = now + ms;
    while (now < end) {
      now += 10;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const [timer] = timers;
        if (!timer || timer.at > now) break;
        if (timer.every) timer.at += timer.every;
        else timers.shift();
        timer.fn();
        await Promise.resolve();
        await Promise.resolve();
      }
      for (const frame of frames.splice(0)) frame.fn(now);
      for (let turn = 0; turn < 6; turn++) await Promise.resolve();
    }
  };
}

/** Runs in the page: plays on until the face is at rest again and gives both eyes every 20 ms. */
async function readEyes(longest) {
  const { face } = window;
  const part = (id) => face.shadowRoot.getElementById(id);
  const num = (node, key, fallback = 0) => {
    const value = node?.getAttribute(key);
    return value === null || value === undefined || value === "" ? fallback : Number(value);
  };
  const matrixOf = (node) =>
    [...(node?.transform?.baseVal ?? [])].reduce(
      (matrix, step) => matrix.multiply(DOMMatrix.fromMatrix(step.matrix)),
      new DOMMatrix(),
    );
  const headTurn = () => face._headMotion.style.transform;
  const headMatrix = () => {
    const turn = headTurn();
    if (!turn || turn === "none") return new DOMMatrix();
    const [x, y] = (face._headMotion.style.transformOrigin || "120px 128px")
      .split(" ")
      .map(Number.parseFloat);
    return new DOMMatrix().translate(x, y).multiply(new DOMMatrix(turn)).translate(-x, -y);
  };

  /** A ready outline as the box and the corner of a rounded rectangle. */
  const boxOf = (outline) => {
    const xs = [];
    const ys = [];
    let x = 0;
    let y = 0;
    const point = () => {
      xs.push(x);
      ys.push(y);
    };
    for (const [, command, args] of outline.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
      const v = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number);
      const kind = command.toUpperCase();
      if (kind === "H") for (x of v) point();
      else if (kind === "V") for (y of v) point();
      else if (kind !== "Z") {
        // An arc's radii, turn and flags are not points; its last two numbers are.
        const size = kind === "A" ? 7 : 2;
        for (let at = 0; at + size <= v.length; at += size) {
          x = v[at + size - 2];
          y = v[at + size - 1];
          point();
        }
      }
    }
    const [left, right, top, bottom] = [
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...ys),
      Math.max(...ys),
    ];
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const rx = (right - left) / 2;
    const ry = (bottom - top) / 2;
    const diagonal = Math.max(
      0,
      ...xs.map((at, index) => Math.min(Math.abs(at - cx), Math.abs(ys[index] - cy))),
    );
    const round = Math.min(rx, ry);
    const corner = /A/.test(outline)
      ? round
      : Math.min(round, Math.max(0, (round - diagonal) / (1 - Math.SQRT1_2)));
    return { cx, cy, rx, ry, corner };
  };

  const eyeOf = (side, head) => {
    const base = part(`${side}Base`);
    const input = part(`${side}InputBase`);
    const matrix = head.multiply(matrixOf(part(`${side}Eye`)));
    const sx = Math.hypot(matrix.a, matrix.b);
    const sy = Math.hypot(matrix.c, matrix.d);
    const hidden = num(base, "opacity", 1) < 0.01;
    const outline = base.getAttribute("data-shape");
    let eye = { corner: -1 };
    let lids = [-100, 100, 0, 0];
    if (num(input, "opacity") > 0.01) {
      const rx = num(input, "width") / 2;
      const ry = num(input, "height") / 2;
      eye = { cx: num(input, "x") + rx, cy: num(input, "y") + ry, rx, ry, corner: -1 };
      // Full caps are an ellipse; smaller ones a rounded rectangle.
      const [capX, capY] = [num(input, "rx"), num(input, "ry")];
      if (capX < rx - 0.05 || capY < ry - 0.05) eye.corner = Math.min(capX, capY) * sx;
    } else if (outline) {
      eye = boxOf(outline);
      // The outline cuts the eye's own ellipse, so the smaller of the two shows on each side.
      const [rx, ry] = [num(base, "rx", eye.rx), num(base, "ry", eye.ry)];
      if (rx < eye.rx || ry < eye.ry) {
        eye.rx = Math.min(rx, eye.rx);
        eye.ry = Math.min(ry, eye.ry);
        eye.corner = Math.min(eye.rx, eye.ry);
      }
      eye.corner *= sx;
      if (hidden) eye.rx = eye.ry = 0;
    } else {
      eye = { cx: num(base, "cx"), cy: num(base, "cy"), rx: 0, ry: 0, corner: -1 };
      if (!hidden) Object.assign(eye, { rx: num(base, "rx"), ry: num(base, "ry") });
      const slope = (node) => {
        const turn = /rotate\(([-\d.]+)/.exec(node.getAttribute("transform") || "");
        return (Math.tan((Number(turn?.[1] ?? 0) * Math.PI) / 180) * sy) / (sx || 1);
      };
      const top = part(`${side}Top`);
      const bottom = part(`${side}Bottom`);
      lids = [
        (num(top, "y") + num(top, "height") - eye.cy) * sy,
        (num(bottom, "y") - eye.cy) * sy,
        slope(top),
        slope(bottom),
      ];
    }
    const centre = new DOMPoint(eye.cx, eye.cy).matrixTransform(matrix);
    const angle = (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI;
    return [centre.x - 40, centre.y - 76, eye.rx * sx, eye.ry * sy, angle, ...lids, eye.corner];
  };

  const moving = () =>
    face._state !== "idle" ||
    face._activeActionState ||
    face._expressionLock ||
    face._voiceFx ||
    (headTurn() && headTurn() !== "none");
  const frames = [];
  let restingSince = null;
  for (let t = 0; t <= longest; t += 20) {
    await window.advance(20);
    const head = headMatrix();
    frames.push([...eyeOf("left", head), ...eyeOf("right", head)]);
    if (moving() || t <= 200) restingSince = null;
    else if (t - (restingSince ??= t) >= 300) break;
  }
  return frames;
}

/** Asks from outside the page, whose own timers stand still between two steps. */
async function until(page, holds, errors) {
  for (let turn = 0; turn < 500; turn++) {
    if (errors.length) throw new Error(errors.join(" / "));
    if (await page.evaluate(holds)) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("The face did not answer within 10 s");
}

export async function playedInBrowser(actions) {
  const server = await serveSource();
  const browser = await chromium.launch();
  const samples = new Map();
  try {
    for (const action of actions) {
      const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(ownTheClock);
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      const drawn = () => Boolean(window.face?.shadowRoot?.getElementById("leftBase"));
      await until(page, drawn, errors);
      await page.evaluate(async () => {
        await window.advance(400);
        window.face._nextBlinkAt = Infinity;
      });
      await page.evaluate((name) => void window.face.play(name), action);
      // A player picks the expression up in real time; the page's clock stands still until it has.
      await until(page, () => Boolean(window.face._expressionLock), errors);
      samples.set(action, await page.evaluate(readEyes, LONGEST));
      if (errors.length) throw new Error(`${action}: ${errors.join(" / ")}`);
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  return samples;
}
