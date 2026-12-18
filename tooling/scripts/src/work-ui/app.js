import { Marked } from "/vendor/marked.js";

const storage = (area) => ({
  get: (key) => {
    try {
      return area.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      area.setItem(key, value);
    } catch {}
  },
});
const local = storage(window.localStorage);
const session = storage(window.sessionStorage);

const hashToken = new URLSearchParams(location.hash.slice(1)).get("token");
if (hashToken) session.set("work-ui-token", hashToken);
const token = hashToken ?? session.get("work-ui-token");
if (hashToken) history.replaceState(history.state, "", location.pathname + location.search);

const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
  );

const PATHS = {
  inbox:
    '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  task: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  steps:
    '<path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  panel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>',
  history:
    '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  blocks: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  calendar:
    '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  target:
    '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  sort: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="m21 8-4-4-4 4"/><path d="M17 4v16"/>',
  shield:
    '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  alert:
    '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  folder:
    '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
  sync: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  chevron: '<path d="m15 18-6-6 6-6"/>',
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  keyboard:
    '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  "st-draft": '<circle cx="12" cy="12" r="9" stroke-dasharray="3.5 3"/>',
  "st-ready": '<circle cx="12" cy="12" r="9"/>',
  "st-in_progress":
    '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  "st-blocked": '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  "st-done": '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  "st-cancelled": '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
};
const icon = (name, cls = "") =>
  `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] ?? ""}</svg>`;

const STATUS_LABEL = {
  draft: "Draft",
  ready: "Ready",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
  cancelled: "Cancelled",
};
const PRIORITY_LABEL = {
  critical: "Critical",
  high: "High",
  normal: "Normal",
  low: "Low",
};
const statusIcon = (status) => icon(`st-${status}`, `tone-${status}`);
const kindIcon = (kind) => icon(kind === "plan" ? "layers" : "task", `tone-${kind}`);
const TERMINAL = ["done", "cancelled"];
/** Below this width Properties is a drawer that opens on demand instead of a fixed column. */
const overlay = () => window.matchMedia("(max-width: 1180px)").matches;
const propsShown = () => (overlay() ? Boolean(S.overlayOpen) : S.props);
const FROZEN = ["Objective", "Scope", "Delivery strategy", "Acceptance criteria", "Verification"];
const transitionLabel = (from, to) =>
  ({
    "draft>ready": "Mark ready",
    "ready>draft": "Return to draft",
    "ready>in_progress": "Start",
    "in_progress>ready": "Release",
    "in_progress>done": "Complete",
    "blocked>ready": "Unblock",
    "done>ready": "Reopen",
    "cancelled>ready": "Reopen",
  })[`${from}>${to}`] ??
  { blocked: "Block", cancelled: "Cancel" }[to] ??
  STATUS_LABEL[to];

const S = {
  state: null,
  byId: new Map(),
  view: local.get("work-ui-view") ?? "next",
  sort: local.get("work-ui-sort") ?? "modified",
  search: "",
  selected: null,
  detail: null,
  mode: "read",
  dirty: false,
  conflict: false,
  saving: null,
  syncedAt: null,
  error: null,
  props: local.get("work-ui-props") !== "hidden",
  actor: null,
};

const api = async (path, { method = "GET", body } = {}) => {
  const response = await fetch(path, {
    method,
    headers: {
      "x-work-token": token ?? "",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({
    ok: false,
    error: { code: `HTTP_${response.status}`, message: response.statusText },
  }));
  if (!payload.ok)
    throw Object.assign(new Error(payload.error.message), {
      code: payload.error.code,
    });
  return payload.data;
};

const ago = (iso) => {
  if (!iso) return "";
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};
const exact = (iso) =>
  new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const bytes = (value) => (value < 1024 ? `${value} B` : `${(value / 1024).toFixed(1)} KB`);

const toast = (message, tone = "error") => {
  const node = document.createElement("div");
  node.className = `toast toast-${tone}`;
  node.innerHTML = `${icon(tone === "error" ? "alert" : "shield")}<span>${esc(message)}</span>`;
  $("toasts").append(node);
  setTimeout(() => node.remove(), tone === "error" ? 8000 : 3000);
};
const failure = (error) => toast(error.code ? `${error.code}: ${error.message}` : error.message);

/* ---------- views ---------- */

const VIEWS = {
  next: { label: "Up next", icon: "zap", match: (r) => r.ready },
  active: {
    label: "In progress",
    icon: "st-in_progress",
    tone: "tone-in_progress",
    match: (r) => r.status === "in_progress",
  },
  all: { label: "All records", icon: "inbox", match: () => true },
  plans: {
    label: "Plans",
    icon: "layers",
    tone: "tone-plan",
    match: (r) => r.kind === "plan",
  },
  tasks: {
    label: "Tasks",
    icon: "task",
    tone: "tone-task",
    match: (r) => r.kind === "task",
  },
  standalone: {
    label: "Standalone tasks",
    icon: "file",
    match: (r) => r.kind === "task" && !r.plan,
  },
  sequence: {
    label: "Delivery sequence",
    icon: "steps",
    match: (r) => r.kind === "task" && r.step !== null,
  },
};
const viewOf = (key) => {
  if (VIEWS[key]) return VIEWS[key];
  const [type, value] = key.split(":");
  if (type === "status")
    return {
      label: STATUS_LABEL[value],
      icon: `st-${value}`,
      tone: `tone-${value}`,
      match: (r) => r.status === value,
    };
  if (type === "plan" && S.byId.has(value))
    return {
      label: S.byId.get(value).title,
      icon: "layers",
      tone: "tone-plan",
      plan: value,
      match: (r) => r.id === value || r.plan === value,
    };
  return VIEWS.next;
};
const SORTS = {
  modified: {
    label: "Modified",
    compare: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  },
  priority: {
    label: "Priority",
    compare: (a, b) =>
      S.state.priorities.indexOf(a.priority) - S.state.priorities.indexOf(b.priority) ||
      b.updatedAt.localeCompare(a.updatedAt),
  },
  created: {
    label: "Created",
    compare: (a, b) => b.createdAt.localeCompare(a.createdAt),
  },
  title: { label: "Title", compare: (a, b) => a.title.localeCompare(b.title) },
};
const searched = (record) => {
  const query = S.search.trim().toLowerCase();
  if (!query) return true;
  return [record.title, record.id, record.excerpt, record.owner, record.path].some((field) =>
    String(field ?? "")
      .toLowerCase()
      .includes(query),
  );
};
const visible = () => {
  const view = viewOf(S.view);
  const records = S.state.records.filter((record) => view.match(record) && searched(record));
  if (view.plan) {
    const plan = records.filter((record) => record.id === view.plan);
    return [
      ...plan,
      ...records.filter((record) => record.id !== view.plan).sort(SORTS[S.sort].compare),
    ];
  }
  return records.sort(SORTS[S.sort].compare);
};

/* ---------- navigation ---------- */

const navItem = (key, view, count, extra = "") =>
  `<button class="nav-item${S.view === key ? " active" : ""}" data-view="${esc(key)}" aria-current="${S.view === key ? "page" : "false"}">
    ${icon(view.icon, view.tone ?? "")}<span class="nav-label">${esc(view.label)}</span>${extra}<span class="count">${count}</span>
  </button>`;

const renderNav = () => {
  const records = S.state?.records ?? [];
  const count = (key) => records.filter(viewOf(key).match).length;
  const plans = records
    .filter((record) => record.kind === "plan")
    .sort(
      (a, b) =>
        Number(TERMINAL.includes(a.status)) - Number(TERMINAL.includes(b.status)) ||
        a.title.localeCompare(b.title),
    );
  $("nav").innerHTML = `
    <div class="nav-head">${icon("folder")}<span>${esc(S.state?.repository ?? "work")}</span></div>
    <div class="nav-group">
      ${["next", "active", "all"].map((key) => navItem(key, VIEWS[key], count(key))).join("")}
    </div>
    <div class="nav-section">Kinds</div>
    <div class="nav-group">${["plans", "tasks", "standalone", "sequence"].map((key) => navItem(key, VIEWS[key], count(key))).join("")}</div>
    <div class="nav-section">Status</div>
    <div class="nav-group">${(S.state?.statuses ?? []).map((status) => navItem(`status:${status}`, viewOf(`status:${status}`), count(`status:${status}`))).join("")}</div>
    <div class="nav-section">Plans</div>
    <div class="nav-group">${
      plans
        .map((plan) => {
          const progress = plan.progress;
          return `<button class="nav-item nav-plan${S.view === `plan:${plan.id}` ? " active" : ""}${TERMINAL.includes(plan.status) ? " closed" : ""}" data-view="plan:${plan.id}" title="${esc(plan.title)}">
            ${statusIcon(plan.status)}<span class="nav-label">${esc(plan.title)}</span>
            <span class="count" aria-label="${progress.done} of ${progress.total} tasks done">${progress.done}/${progress.total}</span>
          </button>`;
        })
        .join("") || '<p class="nav-empty">No plans yet.</p>'
    }</div>`;
};

/* ---------- list ---------- */

const chip = (content, cls = "", attrs = "") =>
  `<span class="chip ${cls}" ${attrs}>${content}</span>`;
const recordChip = (id, { interactive = true } = {}) => {
  const record = S.byId.get(id);
  if (!record) return chip(`${icon("alert")}<span>Missing ${esc(id)}</span>`, "chip-missing");
  const tag = interactive ? "button" : "span";
  return `<${tag} class="chip chip-record" ${interactive ? `data-open="${id}"` : ""} title="${esc(record.title)} (${STATUS_LABEL[record.status]})">${statusIcon(record.status)}<span class="chip-text">${esc(record.title)}</span></${tag}>`;
};

const card = (record) => {
  const chips = [];
  if (record.kind === "task" && record.plan && !viewOf(S.view).plan) {
    const plan = S.byId.get(record.plan);
    chips.push(
      chip(
        `${icon("layers", "tone-plan")}<span class="chip-text">${esc(plan?.title ?? record.plan)}</span>`,
        "chip-plan",
      ),
    );
  }
  if (record.kind === "plan")
    chips.push(
      chip(`${icon("task", "tone-task")}${record.progress.done}/${record.progress.total} tasks`),
    );
  if (record.priority !== "normal")
    chips.push(
      chip(`${icon("flag", `tone-p-${record.priority}`)}${PRIORITY_LABEL[record.priority]}`),
    );
  if (record.owner)
    chips.push(chip(`${icon("user")}<span class="chip-text">${esc(record.owner)}</span>`));
  if (record.acceptance.total)
    chips.push(
      chip(
        `${icon("target")}${record.acceptance.done}/${record.acceptance.total}`,
        "",
        `title="Acceptance criteria checked"`,
      ),
    );
  const waiting = record.waitingOn.filter((reason) => !reason.startsWith("status:")).length;
  if (waiting && !TERMINAL.includes(record.status))
    chips.push(
      chip(
        `${icon("link")}${waiting} waiting`,
        "",
        `title="Unfinished dependencies or plan barriers"`,
      ),
    );
  if (record.ready) chips.push(chip(`${icon("zap", "tone-ready")}Runnable`));
  return `<button class="card${S.selected === record.id ? " selected" : ""}" data-id="${record.id}" aria-current="${S.selected === record.id}">
    <span class="card-top">${statusIcon(record.status)}<span class="card-title">${esc(record.title)}</span>${kindIcon(record.kind)}</span>
    ${record.reason ? `<span class="card-reason">${icon("alert", `tone-${record.status}`)}${esc(record.reason)}</span>` : ""}
    <span class="card-excerpt">${esc(record.excerpt) || '<em class="faint">Objective not written yet.</em>'}</span>
    ${chips.length ? `<span class="chips">${chips.join("")}</span>` : ""}
    <span class="card-foot"><span title="${esc(exact(record.updatedAt))} by ${esc(record.updatedBy)}">${ago(record.updatedAt)}</span><span title="${esc(exact(record.createdAt))}">Created ${ago(record.createdAt)}</span></span>
  </button>`;
};

const renderList = () => {
  const view = viewOf(S.view);
  const records = S.state ? visible() : [];
  let body;
  if (!S.state) body = '<p class="empty">Loading records...</p>';
  else if (!S.state.store.valid)
    body = `<div class="empty">${icon("alert", "tone-blocked big")}<strong>The work store is invalid</strong><span>${esc(S.state.store.code)}: ${esc(S.state.store.message)}</span><span class="faint">Repair the named file, then run pnpm work:check. This list refreshes on its own.</span></div>`;
  else if (!records.length)
    body = `<div class="empty">${icon(view.icon, `${view.tone ?? ""} big`)}<strong>${S.search ? "No records match the search" : `Nothing in ${esc(view.label)}`}</strong><span class="faint">${
      S.search
        ? "Clear the search or pick another view."
        : S.view === "next"
          ? "No record is ready with its dependencies done and its plan in progress."
          : "Pick another view, or create a record."
    }</span></div>`;
  else if (S.view === "sequence" && !S.search)
    body = S.state.steps
      .map(({ step, tasks }) => {
        const shown = tasks
          .map((id) => S.byId.get(id))
          .filter((record) => record && view.match(record));
        return shown.length
          ? `<div class="list-group">Step ${step}<span>${shown.length} ${shown.length === 1 ? "task" : "tasks"} can run in parallel</span></div>${shown.map(card).join("")}`
          : "";
      })
      .join("");
  else body = records.map(card).join("");
  $("list").innerHTML = `
    <div class="pane-head">
      <button class="icon-btn only-narrow" data-action="nav" aria-label="Show views">${icon("menu")}</button>
      <h1 class="pane-title">${esc(view.label)}</h1>
      <span class="count">${records.length}</span>
      <span class="grow"></span>
      ${S.view === "sequence" ? "" : `<button class="text-btn" data-action="sort" title="Change sort order">${icon("sort")}${SORTS[S.sort].label}</button>`}
      <button class="icon-btn" data-action="new" aria-label="New record" title="New record (n)">${icon("plus")}</button>
    </div>
    <label class="search">${icon("search")}<input id="search" type="search" placeholder="Search title, ID, owner" value="${esc(S.search)}" aria-label="Search records" /><kbd>/</kbd></label>
    <div class="cards" id="cards">${body}</div>`;
};

/* ---------- document ---------- */

const editable = (record) => {
  if (!record) return { ok: false };
  if (TERMINAL.includes(record.status))
    return {
      ok: false,
      why: `${STATUS_LABEL[record.status]} records are read-only. Reopen to edit.`,
    };
  if (record.owner && record.owner !== S.actor)
    return {
      ok: false,
      why: `Claimed by ${record.owner}. Only that owner can edit it; you act as ${S.actor}.`,
    };
  return { ok: true };
};

/** Source line indexes of task-list checkboxes, in the order the renderer emits them. */
const checkboxLines = (body) => {
  const lines = body.split("\n");
  const found = [];
  let fence = null;
  let comment = false;
  lines.forEach((line, index) => {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (marker) {
      if (!fence) fence = marker[1][0];
      else if (marker[1][0] === fence) fence = null;
      return;
    }
    if (fence) return;
    if (comment) {
      if (line.includes("-->")) comment = false;
      return;
    }
    if (/^\s*<!--/.test(line) && !line.includes("-->")) {
      comment = true;
      return;
    }
    if (/^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\]/.test(line)) found.push(index);
  });
  return found;
};

const markdown = new Marked({ gfm: true });
markdown.use({
  renderer: {
    html({ text }) {
      const hint = /^\s*<!--([\s\S]*?)-->\s*$/.exec(text);
      return hint ? `<span class="hint">${esc(hint[1].trim())}</span>` : esc(text);
    },
  },
});

const renderMarkdown = (record, allowed) => {
  const article = document.createElement("article");
  article.className = "md";
  article.innerHTML = markdown.parse(record.body);
  const lines = checkboxLines(record.body);
  const boxes = [...article.querySelectorAll('input[type="checkbox"]')];
  boxes.forEach((box, index) => {
    box.removeAttribute("disabled");
    if (boxes.length === lines.length && allowed) {
      box.dataset.line = String(lines[index]);
      box.setAttribute("aria-label", "Toggle acceptance criterion");
    } else box.disabled = true;
  });
  for (const heading of article.querySelectorAll("h2")) {
    const name = heading.textContent.trim();
    heading.id = `section-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    if (record.status !== "draft" && FROZEN.includes(name))
      heading.insertAdjacentHTML(
        "beforeend",
        `<span class="frozen" title="Frozen after draft. Return to draft to change it; acceptance checkmarks stay editable.">${icon("lock")}Frozen</span>`,
      );
  }
  return article;
};

const overview = () => {
  const records = S.state?.records ?? [];
  const tile = (status) => {
    const count = records.filter((record) => record.status === status).length;
    return `<button class="tile" data-view="status:${status}">${icon(`st-${status}`, `tone-${status} tile-icon`)}<span class="tile-value">${count}</span><span class="tile-label">${STATUS_LABEL[status]}</span></button>`;
  };
  const list = (title, iconName, tone, items, empty, detail) => `
    <section class="ov-section"><h2>${icon(iconName, tone)}${title}<span class="count">${items.length}</span></h2>
    ${
      items.length
        ? `<ul>${items
            .slice(0, 8)
            .map(
              (record) =>
                `<li><button class="ov-row" data-open="${record.id}">${statusIcon(record.status)}<span class="ov-title">${esc(record.title)}</span><span class="faint">${detail(record)}</span></button></li>`,
            )
            .join("")}</ul>`
        : `<p class="faint">${empty}</p>`
    }</section>`;
  const byPriority = (a, b) =>
    S.state.priorities.indexOf(a.priority) - S.state.priorities.indexOf(b.priority) ||
    a.title.localeCompare(b.title);
  return `<div class="overview">
    <h1>Work records</h1>
    <p class="lead">${records.filter((record) => record.kind === "plan").length} plans and ${records.filter((record) => record.kind === "task").length} tasks in docs/work. Select a record to read, edit or move it through its lifecycle.</p>
    <div class="tiles">${(S.state?.statuses ?? []).map(tile).join("")}</div>
    ${list("Up next", "zap", "tone-ready", records.filter((record) => record.ready).sort(byPriority), "Nothing is runnable: no ready record has its dependencies done and its plan in progress.", (record) => PRIORITY_LABEL[record.priority])}
    ${list(
      "In progress",
      "st-in_progress",
      "tone-in_progress",
      records.filter((record) => record.status === "in_progress"),
      "No record is claimed.",
      (record) => esc(record.owner),
    )}
    ${list(
      "Blocked",
      "st-blocked",
      "tone-blocked",
      records.filter((record) => record.status === "blocked"),
      "Nothing is blocked.",
      (record) => esc(record.reason),
    )}
  </div>`;
};

const renderDoc = () => {
  const doc = $("doc");
  const record = S.detail;
  if (!record) {
    doc.innerHTML = `<div class="pane-head doc-head"></div><div class="doc-scroll">${overview()}</div>`;
    return;
  }
  const summary = S.byId.get(record.id);
  const plan = record.plan ? S.byId.get(record.plan) : null;
  const permission = editable(record);
  const banners = [];
  if (S.conflict)
    banners.push(
      `<div class="banner banner-warn" role="alert">${icon("alert")}<span>This record changed on disk after you opened it. Saving will be refused until you reload.</span><button class="text-btn" data-action="reload">Reload latest</button>${S.dirty ? '<button class="text-btn" data-action="copy-draft">Copy my text</button>' : ""}</div>`,
    );
  if (!permission.ok)
    banners.push(`<div class="banner">${icon("lock")}<span>${esc(permission.why)}</span></div>`);
  if (S.mode === "edit" && record.status !== "draft")
    banners.push(
      `<div class="banner">${icon("info")}<span>Objective, Scope, ${record.kind === "plan" ? "Delivery strategy, " : ""}acceptance wording and Verification are frozen after draft. Title, Evidence, Notes and checkmarks stay editable.</span></div>`,
    );
  doc.innerHTML = `
    <div class="pane-head doc-head">
      <button class="icon-btn only-narrow" data-action="back" aria-label="Back to list">${icon("chevron")}</button>
      <nav class="crumbs" aria-label="Breadcrumb">
        ${kindIcon(record.kind)}<span>${record.kind === "plan" ? "Plan" : "Task"}</span>
        ${plan ? `<span class="sep">/</span><button class="crumb" data-open="${plan.id}">${esc(plan.title)}</button>` : ""}
        <span class="sep">/</span><span class="mono">${record.id}</span>
      </nav>
      <span class="grow"></span>
      ${S.dirty ? '<span class="dirty">Unsaved</span>' : ""}
      ${S.mode === "edit" ? `<button class="btn btn-primary" data-action="save" ${S.dirty ? "" : "disabled"} title="Save (Cmd+S)">Save</button>` : ""}
      <button class="icon-btn" data-action="copy-id" aria-label="Copy ID" title="Copy ID">${icon("copy")}</button>
      <button class="icon-btn${S.mode === "edit" ? " on" : ""}" data-action="mode" aria-pressed="${S.mode === "edit"}" aria-label="${S.mode === "edit" ? "Read mode" : "Edit Markdown"}" title="${S.mode === "edit" ? "Read (Cmd+E)" : "Edit Markdown (Cmd+E)"}" ${permission.ok || S.mode === "edit" ? "" : "disabled"}>${icon(S.mode === "edit" ? "eye" : "code")}</button>
      <button class="icon-btn" data-action="props" aria-label="Toggle properties" aria-pressed="${propsShown()}">${icon("panel")}</button>
    </div>
    ${banners.join("")}
    <div class="doc-scroll" id="doc-scroll"></div>`;
  const scroll = $("doc-scroll");
  if (S.mode === "edit") {
    const area = document.createElement("textarea");
    area.className = "source";
    area.id = "source";
    area.spellcheck = false;
    area.setAttribute("aria-label", "Markdown source");
    area.value = S.draft ?? record.body;
    area.readOnly = !permission.ok;
    scroll.append(area);
    autosize(area);
  } else {
    scroll.append(renderMarkdown(record, permission.ok && !S.conflict));
    if (summary?.waitingOn?.length === 0 && record.status === "ready")
      scroll.insertAdjacentHTML(
        "afterbegin",
        `<div class="runnable">${icon("zap", "tone-ready")}Runnable now</div>`,
      );
  }
};
const autosize = (area) => {
  area.style.height = "auto";
  area.style.height = `${area.scrollHeight + 4}px`;
};

/* ---------- properties ---------- */

const waitingText = (reason) => {
  const [type, id] = reason.split(":");
  if (type === "status") return `Status is ${STATUS_LABEL[id].toLowerCase()}, not ready`;
  if (type === "dependency") return `Waiting on ${recordChip(id)}`;
  if (type === "plan") return `Plan ${recordChip(id)} is not in progress`;
  return esc(reason);
};
const historyText = (event) => {
  if (event.action === "create") return "created the record";
  if (event.action === "edit") return "edited";
  return `moved <b>${STATUS_LABEL[event.from]}</b> to <b>${STATUS_LABEL[event.to]}</b>`;
};

const row = (label, iconName, value, tone = "") =>
  `<div class="prop"><span class="prop-label">${icon(iconName, tone)}${label}</span><span class="prop-value">${value}</span></div>`;

const renderProps = () => {
  document.body.classList.toggle("props-hidden", !propsShown());
  const panel = $("props");
  const record = S.detail;
  const summary = record ? S.byId.get(record.id) : null;
  if (!record || !summary) {
    panel.innerHTML = `<div class="pane-head"><h2 class="pane-title">${icon("panel")}Properties</h2><span class="grow"></span><button class="icon-btn" data-action="props" aria-label="Close properties">${icon("x")}</button></div><p class="empty faint">Select a record to see its status, relationships and history.</p>`;
    return;
  }
  const permission = editable(record);
  const draft = record.status === "draft";
  const canScope = permission.ok && draft;
  const members =
    record.kind === "plan" ? summary.tasks.map((id) => S.byId.get(id)).filter(Boolean) : [];
  const progress = summary.progress;
  const acceptance = summary.acceptance;
  const pct = (part, total) => (total ? Math.round((part / total) * 100) : 0);
  const transitions = summary.next
    .map(
      ({ to, reason }) =>
        `<button class="btn btn-small${to === "done" || (record.status === "draft" && to === "ready") || (record.status === "ready" && to === "in_progress") ? " btn-primary" : ""}" data-transition="${to}" data-reason="${reason}" ${permission.ok || TERMINAL.includes(record.status) ? "" : "disabled"}>${statusIcon(to)}${transitionLabel(record.status, to)}</button>`,
    )
    .join("");
  panel.innerHTML = `
    <div class="pane-head"><h2 class="pane-title">${icon("panel")}Properties</h2><span class="grow"></span><button class="icon-btn" data-action="props" aria-label="Close properties">${icon("x")}</button></div>
    <div class="props-scroll">
      <div class="props-block">
        ${row("Type", record.kind === "plan" ? "layers" : "task", `<span class="pill">${kindIcon(record.kind)}${record.kind === "plan" ? "Plan" : "Task"}</span>`, `tone-${record.kind}`)}
        ${row("Status", `st-${record.status}`, `<span class="pill pill-${record.status}">${statusIcon(record.status)}${STATUS_LABEL[record.status]}</span>`, `tone-${record.status}`)}
        ${record.reason ? row("Reason", "alert", `<span class="reason">${esc(record.reason)}</span>${record.status === "blocked" && permission.ok ? '<button class="link-btn" data-action="edit-reason">Edit</button>' : ""}`, `tone-${record.status}`) : ""}
        ${row(
          "Priority",
          "flag",
          `<select id="priority" aria-label="Priority" ${permission.ok ? "" : "disabled"}>${S.state.priorities.map((value) => `<option value="${value}" ${value === record.priority ? "selected" : ""}>${PRIORITY_LABEL[value]}</option>`).join("")}</select>`,
          `tone-p-${record.priority}`,
        )}
        ${row("Owner", "user", record.owner ? `<span class="pill">${esc(record.owner)}</span>` : '<span class="faint">Unclaimed</span>')}
        ${row("Created", "calendar", `<span title="${esc(exact(summary.createdAt))}">${esc(record.date)}</span>`)}
        ${record.kind === "task" ? row("Sequence", "steps", summary.step ? `Step ${summary.step}` : '<span class="faint">Not sequenced</span>') : ""}
      </div>
      ${transitions ? `<div class="props-block"><div class="block-title">Move to</div><div class="actions">${transitions}</div>${record.status === "ready" ? `<p class="faint small">Start claims the record for ${esc(S.actor)}.</p>` : ""}</div>` : ""}
      <div class="props-block">
        <div class="block-title">Readiness</div>
        ${record.status === "in_progress" ? `<p class="ok">${icon("st-in_progress", "tone-in_progress")}Being delivered by ${esc(record.owner)}.</p>` : TERMINAL.includes(record.status) ? `<p class="ok">${statusIcon(record.status)}${STATUS_LABEL[record.status]}. Reopen to change it.</p>` : summary.ready ? `<p class="ok">${icon("zap", "tone-ready")}Runnable: ready, dependencies done${record.plan ? ", plan in progress" : ""}.</p>` : `<ul class="reasons">${summary.waitingOn.map((reason) => `<li>${waitingText(reason)}</li>`).join("")}</ul>`}
        <div class="meter-row"><span>${icon("target")}Acceptance</span><span>${acceptance.done}/${acceptance.total}</span></div>
        <div class="meter"><span data-pct="${pct(acceptance.done, acceptance.total)}"></span></div>
      </div>
      ${
        record.kind === "task"
          ? `<div class="props-block"><div class="block-title">Belongs to${canScope ? '<button class="link-btn" data-action="edit-plan">Change</button>' : ""}</div>${record.plan ? recordChip(record.plan) : '<p class="faint">Standalone task</p>'}</div>`
          : `<div class="props-block"><div class="block-title">Tasks<span class="count">${progress.total}</span></div>
              <div class="meter meter-split" aria-label="${progress.done} done, ${progress.cancelled} cancelled, ${progress.open} open"><span class="m-done" data-pct="${pct(progress.done, progress.total)}"></span><span class="m-cancelled" data-pct="${pct(progress.cancelled, progress.total)}"></span></div>
              <p class="legend"><span>${icon("st-done", "tone-done")}${progress.done} done</span><span>${icon("st-cancelled", "tone-cancelled")}${progress.cancelled} cancelled</span><span>${icon("st-ready", "tone-ready")}${progress.open} open</span></p>
              <div class="stack">${members.map((member) => recordChip(member.id)).join("") || '<p class="faint">No tasks yet. A plan needs one before it can be ready.</p>'}</div>
              ${permission.ok ? `<button class="btn btn-small btn-ghost" data-action="new-task">${icon("plus")}Add task</button>` : ""}</div>`
      }
      <div class="props-block"><div class="block-title">Depends on<span class="count">${record.dependsOn.length}</span>${canScope ? '<button class="link-btn" data-action="edit-deps">Edit</button>' : ""}</div>
        <div class="stack">${record.dependsOn.map((id) => recordChip(id)).join("") || '<p class="faint">No dependencies</p>'}</div>
        ${!draft && permission.ok ? '<p class="faint small">Return to draft to change dependencies or plan membership.</p>' : ""}</div>
      <div class="props-block"><div class="block-title">Required by<span class="count">${summary.dependents.length}</span></div>
        <div class="stack">${summary.dependents.map((id) => recordChip(id)).join("") || '<p class="faint">Nothing depends on this</p>'}</div></div>
      <div class="props-block info">
        <div class="block-title">${icon("info")}Info</div>
        <dl>
          <dt>Modified</dt><dd title="${esc(exact(summary.updatedAt))}">${ago(summary.updatedAt)} by ${esc(summary.updatedBy)}</dd>
          <dt>Created</dt><dd>${esc(exact(summary.createdAt))}</dd>
          <dt>Words</dt><dd>${summary.words}</dd>
          <dt>Size</dt><dd>${bytes(summary.bytes)}</dd>
          <dt>Path</dt><dd class="mono path"><button class="link-btn" data-action="copy-path" title="Copy path">${esc(record.path.split("/").pop())}</button></dd>
          <dt>Hash</dt><dd class="mono" title="${record.hash}">${record.hash.slice(0, 12)}</dd>
        </dl>
      </div>
      <div class="props-block">
        <div class="block-title">${icon("history")}History<span class="count">${record.history.length}</span></div>
        <ol class="timeline">${[...record.history]
          .reverse()
          .map(
            (event) =>
              `<li><span class="dot">${statusIcon(event.to)}</span><div><p><b>${esc(event.actor)}</b> ${historyText(event)}</p>${event.reason ? `<p class="reason">${esc(event.reason)}</p>` : ""}<p class="faint small" title="${esc(exact(event.at))}">${ago(event.at)}</p></div></li>`,
          )
          .join("")}</ol>
      </div>
    </div>`;
  // The page CSP forbids style attributes; CSSOM writes are allowed.
  for (const bar of panel.querySelectorAll("[data-pct]")) bar.style.width = `${bar.dataset.pct}%`;
};

/* ---------- status bar ---------- */

const renderBar = () => {
  const state = S.state;
  const records = state?.records ?? [];
  const open = records.filter(
    (record) => record.kind === "task" && !TERMINAL.includes(record.status),
  ).length;
  const runnable = records.filter((record) => record.ready).length;
  const store = !state
    ? `${icon("sync")}Loading`
    : state.store.valid
      ? `${icon("shield", "tone-done")}Store valid`
      : `${icon("alert", "tone-blocked")}${esc(state.store.code)}`;
  $("bar").innerHTML = `
    <span class="bar-item">${icon("folder")}${esc(state?.repository ?? "")}/docs/work</span>
    <span class="bar-item" title="${esc(state?.store.message ?? "Every record parses and the graph is valid")}">${store}</span>
    ${state?.locked ? `<span class="bar-item">${icon("lock", "tone-in_progress")}Store locked by a writer</span>` : ""}
    <span class="bar-item">${icon("task")}${open} open tasks</span>
    <span class="bar-item">${icon("zap", "tone-ready")}${runnable} runnable</span>
    <span class="bar-item" id="synced">${icon("sync")}${S.error ? `<span class="tone-blocked">Disconnected</span>` : `Synced ${S.syncedAt ? ago(S.syncedAt.toISOString()) : ""}`}</span>
    <span class="grow"></span>
    <button class="bar-item bar-btn" data-action="shortcuts">${icon("keyboard")}Shortcuts</button>
    <button class="bar-item bar-btn" data-action="actor" title="History actor for your edits and claims">${icon("user")}Acting as <b>${esc(S.actor ?? "")}</b></button>`;
};

/** Each pane keeps its scroll position across re-renders while it still shows the same view or record. */
const SCROLLERS = [
  [".nav", () => "nav"],
  ["#cards", () => `${S.view}|${S.sort}|${S.search}`],
  [".doc .doc-scroll", () => `${S.detail?.id ?? ""}|${S.mode}`],
  [".props-scroll", () => S.detail?.id ?? ""],
];
const scrolledFor = new Map();

const preserveScroll = (repaint) => {
  const before = SCROLLERS.map(([selector]) => ({
    top: document.querySelector(selector)?.scrollTop ?? 0,
    key: scrolledFor.get(selector),
  }));
  repaint();
  SCROLLERS.forEach(([selector, key], index) => {
    const node = document.querySelector(selector);
    const current = key();
    if (node && before[index].key === current) node.scrollTop = before[index].top;
    scrolledFor.set(selector, current);
  });
};
const render = () => preserveScroll(paint);

const paint = () => {
  renderNav();
  const focused = document.activeElement?.id === "search";
  const caret = focused ? document.activeElement.selectionStart : null;
  renderList();
  if (focused) {
    const search = $("search");
    search.focus();
    search.setSelectionRange(caret, caret);
  }
  renderDoc();
  renderProps();
  renderBar();
  document.body.classList.toggle("has-selection", Boolean(S.selected));
  const view = viewOf(S.view).label;
  document.title = S.detail ? `${S.detail.title} - Work records` : `${view} - Work records`;
};

/* ---------- data flow ---------- */

const loadState = async () => {
  S.state = await api("/api/state");
  S.byId = new Map(S.state.records.map((record) => [record.id, record]));
  S.actor ??= local.get("work-ui-actor") ?? S.state.actor;
  S.syncedAt = new Date();
  S.error = null;
};
const loadDetail = async (id) => {
  S.detail = id ? await api(`/api/records/${id}`) : null;
  S.conflict = false;
};
const refresh = async () => {
  try {
    await loadState();
    if (S.selected && !S.byId.has(S.selected)) {
      S.selected = null;
      S.detail = null;
    } else if (S.detail && S.byId.get(S.detail.id)?.hash !== S.detail.hash) {
      if (S.dirty) S.conflict = true;
      else await loadDetail(S.detail.id);
    }
  } catch (error) {
    S.error = error;
    failure(error);
  }
  render();
};

const confirmDiscard = async () => {
  if (!S.dirty) return true;
  const answer = await dialog({
    title: "Discard unsaved changes?",
    body: "<p>Your Markdown edits to this record have not been saved.</p>",
    confirm: "Discard",
    danger: true,
  });
  if (answer) {
    S.dirty = false;
    S.draft = null;
  }
  return Boolean(answer);
};

const select = async (id, { push = true } = {}) => {
  if (id === S.selected) return;
  if (!(await confirmDiscard())) return;
  S.selected = id;
  S.mode = "read";
  S.overlayOpen = false;
  S.draft = null;
  try {
    await loadDetail(id);
  } catch (error) {
    failure(error);
    S.selected = null;
    S.detail = null;
  }
  if (push) {
    const url = new URL(location.href);
    if (id) url.searchParams.set("record", id);
    else url.searchParams.delete("record");
    history.pushState({ id }, "", url);
  }
  render();
  $("doc-scroll")?.scrollTo(0, 0);
};

const mutate = async (path, body, success) => {
  try {
    const record = await api(path, {
      method: "POST",
      body: { actor: S.actor, ...body },
    });
    S.detail = record;
    S.selected = record.id;
    S.conflict = false;
    await loadState();
    if (success) toast(success, "ok");
    return record;
  } catch (error) {
    if (error.code === "STALE_RECORD") S.conflict = true;
    failure(error);
    return null;
  } finally {
    render();
  }
};

/** One save at a time; mode switches and repeated saves wait for it, and text typed meanwhile stays unsaved. */
const save = () => {
  if (S.saving) return S.saving;
  if (!S.detail || S.mode !== "edit" || !S.dirty) return Promise.resolve();
  const body = $("source").value;
  S.saving = mutate(
    `/api/records/${S.detail.id}/edit`,
    { expect: S.detail.hash, body },
    "Saved",
  ).then((record) => {
    S.saving = null;
    if (!record) return;
    const current = $("source")?.value ?? body;
    S.dirty = current !== body;
    S.draft = S.dirty ? current : null;
    render();
  });
  return S.saving;
};

const toggleCheckbox = async (line) => {
  const lines = S.detail.body.split("\n");
  const current = lines[line];
  lines[line] = /\[[xX]\]/.test(current)
    ? current.replace(/\[[xX]\]/, "[ ]")
    : current.replace("[ ]", "[x]");
  await mutate(`/api/records/${S.detail.id}/edit`, {
    expect: S.detail.hash,
    body: lines.join("\n"),
  });
};

/* ---------- dialogs ---------- */

const dialog = ({ title, body, confirm = "Confirm", danger = false, read }) =>
  new Promise((resolve) => {
    const node = $("dialog");
    node.innerHTML = `<form method="dialog" class="dialog-form">
      <h2 id="dialog-title">${esc(title)}</h2>
      <div class="dialog-body">${body}</div>
      <div class="dialog-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn ${danger ? "btn-danger" : "btn-primary"}" value="ok">${esc(confirm)}</button></div>
    </form>`;
    const form = node.querySelector("form");
    let result = null;
    form.addEventListener("submit", (event) => {
      if (event.submitter?.value !== "ok") return;
      if (!form.checkValidity()) {
        event.preventDefault();
        form.reportValidity();
        return;
      }
      result = read ? read(form) : true;
    });
    node.addEventListener("close", () => resolve(result), { once: true });
    node.showModal();
    node.querySelector("[autofocus]")?.focus();
  });

const askReason = (label) =>
  dialog({
    title: label,
    body: `<label class="field"><span>Reason</span><input name="reason" required maxlength="2000" autofocus placeholder="One line: why, and what unblocks or replaces it" /></label>`,
    confirm: label,
    read: (form) => form.reason.value.trim(),
  });

const pickRecords = async ({ title, kind, selected, exclude }) => {
  const options = S.state.records
    .filter((record) => record.kind === kind && record.id !== exclude)
    .sort((a, b) => a.title.localeCompare(b.title));
  return dialog({
    title,
    body: `<input class="filter" type="search" placeholder="Filter" aria-label="Filter records" autofocus />
      <div class="pick-list">${
        options
          .map(
            (record) =>
              `<label class="pick" data-text="${esc(`${record.title} ${record.id}`.toLowerCase())}"><input type="checkbox" name="id" value="${record.id}" ${selected.includes(record.id) ? "checked" : ""} />${statusIcon(record.status)}<span>${esc(record.title)}</span><span class="mono faint">${record.id}</span></label>`,
          )
          .join("") || '<p class="faint">No other records of this kind.</p>'
      }</div>
      <p class="faint small">Dependencies must be the same kind and acyclic; the engine refuses anything else.</p>`,
    confirm: "Save dependencies",
    read: (form) => [...form.querySelectorAll('input[name="id"]:checked')].map((box) => box.value),
  });
};

const newRecord = async ({ kind = "task", plan = null } = {}) => {
  const plans = S.state.records.filter(
    (record) => record.kind === "plan" && record.status === "draft",
  );
  const input = await dialog({
    title: "New record",
    body: `<div class="segmented" role="radiogroup" aria-label="Kind">
        <label><input type="radio" name="kind" value="task" ${kind === "task" ? "checked" : ""} />${icon("task", "tone-task")}Task</label>
        <label><input type="radio" name="kind" value="plan" ${kind === "plan" ? "checked" : ""} />${icon("layers", "tone-plan")}Plan</label>
      </div>
      <label class="field"><span>Title</span><input name="name" required maxlength="1000" autofocus placeholder="Outcome in a few words" /></label>
      <label class="field"><span>Priority</span><select name="priority">${S.state.priorities.map((value) => `<option value="${value}" ${value === "normal" ? "selected" : ""}>${PRIORITY_LABEL[value]}</option>`).join("")}</select></label>
      <label class="field" data-task-only><span>Plan</span><select name="plan"><option value="">Standalone</option>${plans.map((record) => `<option value="${record.id}" ${record.id === plan ? "selected" : ""}>${esc(record.title)}</option>`).join("")}</select><small class="faint">Only draft plans accept new tasks.</small></label>
      <p class="faint small">Records start as drafts with the required sections. Fill Objective, Scope, acceptance criteria and Verification before marking it ready.</p>`,
    confirm: "Create",
    read: (form) => ({
      kind: form.kind.value,
      name: form.name.value.trim(),
      priority: form.priority.value,
      plan: form.kind.value === "task" && form.plan.value ? form.plan.value : null,
    }),
  });
  if (!input) return;
  const record = await mutate("/api/records", input, `Created ${input.kind}`);
  if (record) {
    const url = new URL(location.href);
    url.searchParams.set("record", record.id);
    history.pushState({ id: record.id }, "", url);
    S.mode = "edit";
    render();
    $("source")?.focus();
  }
};

/* ---------- events ---------- */

document.addEventListener("click", async (event) => {
  const target = event.target.closest("button, a, input[type=checkbox][data-line]");
  if (!target) return;
  if (target.matches("input[type=checkbox][data-line]")) {
    event.preventDefault();
    await toggleCheckbox(Number(target.dataset.line));
    return;
  }
  if (target.tagName === "A") {
    event.preventDefault();
    const href = target.getAttribute("href") ?? "";
    const id = /-([a-z0-9]{8})\.md(?:#.*)?$/.exec(href)?.[1];
    if (id && S.byId.has(id)) await select(id);
    else if (/^https?:\/\//.test(href)) window.open(href, "_blank", "noopener,noreferrer");
    else if (href.startsWith("#"))
      document.getElementById(href.slice(1))?.scrollIntoView({ behavior: "smooth" });
    else toast(`${href} is a repository path; open it in your editor.`, "ok");
    return;
  }
  if (target.dataset.view) {
    S.view = target.dataset.view;
    local.set("work-ui-view", S.view);
    document.body.classList.remove("nav-open");
    render();
    return;
  }
  if (target.dataset.id || target.dataset.open)
    return select(target.dataset.id ?? target.dataset.open);
  if (target.dataset.transition) {
    await S.saving;
    const to = target.dataset.transition;
    let reason;
    if (target.dataset.reason === "true") {
      reason = await askReason(transitionLabel(S.detail.status, to));
      if (!reason) return;
    }
    if (S.dirty && !(await confirmDiscard())) return;
    S.mode = "read";
    await mutate(
      `/api/records/${S.detail.id}/transition`,
      { expect: S.detail.hash, to, reason },
      `${STATUS_LABEL[to]}`,
    );
    return;
  }
  const record = S.detail;
  switch (target.dataset.action) {
    case "nav":
      document.body.classList.toggle("nav-open");
      break;
    case "back":
      await select(null);
      break;
    case "sort": {
      const keys = Object.keys(SORTS);
      S.sort = keys[(keys.indexOf(S.sort) + 1) % keys.length];
      local.set("work-ui-sort", S.sort);
      preserveScroll(renderList);
      break;
    }
    case "new":
      await newRecord();
      break;
    case "new-task":
      await newRecord({ kind: "task", plan: record.id });
      break;
    case "props":
      if (overlay()) S.overlayOpen = !S.overlayOpen;
      else {
        S.props = !S.props;
        local.set("work-ui-props", S.props ? "shown" : "hidden");
      }
      render();
      break;
    case "mode":
      await S.saving;
      if (S.mode === "edit") {
        if (!(await confirmDiscard())) return;
        S.mode = "read";
      } else S.mode = "edit";
      render();
      if (S.mode === "edit") $("source")?.focus();
      break;
    case "save":
      await save();
      break;
    case "reload":
      S.dirty = false;
      S.draft = null;
      await loadDetail(record.id);
      render();
      break;
    case "copy-draft":
      await navigator.clipboard.writeText($("source")?.value ?? S.draft ?? "");
      toast("Your text is on the clipboard", "ok");
      break;
    case "copy-id":
      await navigator.clipboard.writeText(record.id);
      toast(`Copied ${record.id}`, "ok");
      break;
    case "copy-path":
      await navigator.clipboard.writeText(record.path);
      toast("Copied path", "ok");
      break;
    case "edit-reason": {
      const reason = await askReason("Update blocker");
      if (reason)
        await mutate(
          `/api/records/${record.id}/edit`,
          { expect: record.hash, reason },
          "Reason updated",
        );
      break;
    }
    case "edit-deps": {
      const dependsOn = await pickRecords({
        title: "Depends on",
        kind: record.kind,
        selected: record.dependsOn,
        exclude: record.id,
      });
      if (dependsOn)
        await mutate(
          `/api/records/${record.id}/edit`,
          { expect: record.hash, dependsOn },
          "Dependencies saved",
        );
      break;
    }
    case "edit-plan": {
      const plans = S.state.records.filter((entry) => entry.kind === "plan");
      const plan = await dialog({
        title: "Belongs to",
        body: `<label class="field"><span>Plan</span><select name="plan" autofocus><option value="">Standalone</option>${plans
          .map(
            (entry) =>
              `<option value="${entry.id}" ${entry.id === record.plan ? "selected" : ""} ${entry.status === "draft" ? "" : "disabled"}>${esc(entry.title)}${entry.status === "draft" ? "" : ` (${STATUS_LABEL[entry.status]})`}</option>`,
          )
          .join(
            "",
          )}</select></label><p class="faint small">Moving a task needs it and both affected plans in draft.</p>`,
        confirm: "Save",
        read: (form) => ({ plan: form.plan.value || null }),
      });
      if (plan && plan.plan !== record.plan)
        await mutate(
          `/api/records/${record.id}/edit`,
          { expect: record.hash, plan: plan.plan },
          "Plan updated",
        );
      break;
    }
    case "actor": {
      const actor = await dialog({
        title: "Acting as",
        body: `<label class="field"><span>Actor</span><input name="actor" required maxlength="120" value="${esc(S.actor)}" autofocus /></label><p class="faint small">Recorded in history for your edits and transitions, and as the owner when you start a record. Use the same name to edit a record you claimed.</p>`,
        confirm: "Save",
        read: (form) => form.actor.value.trim(),
      });
      if (actor) {
        S.actor = actor;
        local.set("work-ui-actor", actor);
        render();
      }
      break;
    }
    case "shortcuts":
      await dialog({
        title: "Keyboard shortcuts",
        body: `<dl class="keys"><dt><kbd>/</kbd></dt><dd>Search</dd><dt><kbd>j</kbd> <kbd>k</kbd></dt><dd>Next or previous record</dd><dt><kbd>n</kbd></dt><dd>New record</dd><dt><kbd>Cmd</kbd> <kbd>E</kbd></dt><dd>Toggle Markdown editing</dd><dt><kbd>Cmd</kbd> <kbd>S</kbd></dt><dd>Save</dd><dt><kbd>Esc</kbd></dt><dd>Leave editing when nothing is unsaved</dd></dl>`,
        confirm: "Close",
      });
      break;
  }
});

document.addEventListener("input", (event) => {
  if (event.target.id === "search") {
    S.search = event.target.value;
    preserveScroll(renderList);
    const search = $("search");
    search.focus();
    search.setSelectionRange(S.search.length, S.search.length);
  } else if (event.target.id === "source") {
    S.draft = event.target.value;
    autosize(event.target);
    if (!S.dirty) {
      S.dirty = true;
      preserveScroll(renderDoc);
      const area = $("source");
      area.focus({ preventScroll: true });
      area.setSelectionRange(event.target.selectionStart, event.target.selectionStart);
    }
  } else if (event.target.classList.contains("filter")) {
    const query = event.target.value.toLowerCase();
    for (const node of document.querySelectorAll(".pick"))
      node.hidden = !node.dataset.text.includes(query);
  }
});

document.addEventListener("change", async (event) => {
  if (event.target.id === "priority")
    await mutate(
      `/api/records/${S.detail.id}/edit`,
      { expect: S.detail.hash, priority: event.target.value },
      "Priority updated",
    );
  if (event.target.name === "kind")
    for (const node of document.querySelectorAll("[data-task-only]"))
      node.hidden = event.target.value !== "task";
});

document.addEventListener("keydown", async (event) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName);
  const mod = event.metaKey || event.ctrlKey;
  if (mod && event.key.toLowerCase() === "s") {
    event.preventDefault();
    await save();
    return;
  }
  if (mod && event.key.toLowerCase() === "e" && S.detail) {
    event.preventDefault();
    document.querySelector('[data-action="mode"]')?.click();
    return;
  }
  if (event.target.id === "source" && event.key === "Tab") {
    event.preventDefault();
    const area = event.target;
    area.setRangeText("  ", area.selectionStart, area.selectionEnd, "end");
    area.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  if (event.key === "Escape" && S.mode === "edit" && !S.dirty && !$("dialog").open) {
    S.mode = "read";
    render();
    return;
  }
  if (typing || mod || $("dialog").open) return;
  if (event.key === "/") {
    event.preventDefault();
    $("search").focus();
  } else if (event.key === "n") {
    event.preventDefault();
    await newRecord();
  } else if (event.key === "j" || event.key === "k") {
    const ids = [...document.querySelectorAll(".card")].map((node) => node.dataset.id);
    if (!ids.length) return;
    const index = ids.indexOf(S.selected);
    const next =
      ids[Math.min(ids.length - 1, Math.max(0, index + (event.key === "j" ? 1 : -1)))] ?? ids[0];
    await select(next);
    document.querySelector(`.card[data-id="${next}"]`)?.scrollIntoView({ block: "nearest" });
  }
});

window.addEventListener("resize", () => preserveScroll(renderProps));
window.addEventListener("beforeunload", (event) => {
  if (S.dirty) event.preventDefault();
});
window.addEventListener("popstate", () =>
  select(new URL(location.href).searchParams.get("record"), { push: false }),
);

const connect = () => {
  const events = new EventSource(`/api/events?token=${encodeURIComponent(token ?? "")}`);
  events.addEventListener("change", refresh);
  events.addEventListener("open", () => {
    if (S.error) refresh();
  });
  events.addEventListener("error", () => {
    S.error = new Error("Event stream disconnected");
    renderBar();
  });
};
setInterval(() => {
  const node = $("synced");
  if (node && !S.error && S.syncedAt)
    node.innerHTML = `${icon("sync")}Synced ${ago(S.syncedAt.toISOString())}`;
}, 15000);

(async () => {
  render();
  if (!token) {
    $("doc").innerHTML =
      `<div class="empty">${icon("lock", "big")}<strong>Missing access token</strong><span class="faint">Open the link that pnpm work:ui printed, including its #token part.</span></div>`;
    return;
  }
  await refresh();
  const initial = new URL(location.href).searchParams.get("record");
  if (initial && S.byId.has(initial)) await select(initial, { push: false });
  connect();
})();
