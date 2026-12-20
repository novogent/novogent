// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
import { AvatarElement, registerAvatarExtension } from "./extension-host.js";
import { SKIN_CATALOG } from "./skins/catalog.js";
import { AVATAR_SKINS } from "../skins.ts";
import { clamp } from "./shared.js";

// The painters are large, so they load the first time a skin needs them. A page
// that never uses a skin never downloads them.
const painters = {};
const loading = {};
function loadPainter(kind) {
  loading[kind] ??= Promise.all([
    import("./skins/paints.js"),
    kind === "native" ? import("./skins/native.js") : import("./skins/material-library.js"),
    import("./skins/eyelids.js"),
  ]).then(
    ([paints, painter, eyelids]) => {
      painters.paints = paints.SKIN_PAINTS;
      painters.maskEyelids = eyelids.maskEyelids;
      painters[kind] = painter;
    },
    (error) => {
      // A failed download (offline, say) is not kept: the next loadSkins() or
      // skin change tries again. Until then the avatar keeps its plain look.
      delete loading[kind];
      throw error;
    },
  );
  return loading[kind];
}

/** Loads every skin painter now, so later skins show on the same frame they are set. */
function loadSkins() {
  return Promise.all([loadPainter("native"), loadPainter("material")]).then(() => undefined);
}

const proto = AvatarElement.prototype;
const baseApplyColor = proto._applyColor;

const REST_LIGHT = Object.freeze({ x: -0.5, y: -0.5 });

function normalizeSkin(value) {
  const text = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!text || text === "none") return null;
  const name = /^\d+$/.test(text) ? String(Number(text)) : text;
  return Object.hasOwn(SKIN_CATALOG, name) ? name : undefined;
}

// Hand adjustments, applied after a skin is painted.
// A record names an element by id or selector, optionally a child path, and the
// attributes to set on it.
function findPainted(root, record) {
  let node = record.id ? root.getElementById(record.id) : root.querySelector(record.selector);
  for (const index of record.path || []) node = node?.children[index];
  return node;
}

// Some adjustments touch layers every skin shares, so each change is recorded
// and undone before the next skin is painted.
function paintAdjustments(instance, name) {
  const records = painters.paints[name]?.paint || [];
  const root = instance.shadowRoot;
  const undo = (instance._skinUndo ??= []);
  for (const record of records) {
    const node = findPainted(root, record);
    if (!node) continue;
    for (const [attribute, value] of Object.entries(record.attributes)) {
      undo.push(() => {
        if (old === null) node.removeAttribute(attribute);
        else node.setAttribute(attribute, old);
      });
      const old = node.getAttribute(attribute);
      node.setAttribute(attribute, value);
    }
  }
  for (const [property, value] of Object.entries(painters.paints[name]?.properties || {})) {
    const old = instance.style.getPropertyValue(property);
    undo.push(() =>
      old ? instance.style.setProperty(property, old) : instance.style.removeProperty(property),
    );
    instance.style.setProperty(property, value);
  }
}

function undoAdjustments(instance) {
  const undo = instance._skinUndo;
  while (undo?.length) undo.pop()();
}

// Adjustments to light-driven attributes were made with the light at rest. They
// become offsets so they move with the light instead of being overwritten.
function adjustNative(instance, skin, name) {
  const { lightNative } = painters.native;
  const { x, y } = skin.light;
  lightNative(instance, REST_LIGHT.x, REST_LIGHT.y);
  const resting = Object.entries(skin.nodes).map(([key, node]) => {
    const attribute = key.slice(key.lastIndexOf(".") + 1);
    return { key, node, attribute, value: parseFloat(node.getAttribute(attribute)) };
  });
  paintAdjustments(instance, name);
  for (const { key, node, attribute, value } of resting) {
    const adjusted = parseFloat(node.getAttribute(attribute));
    if (Number.isFinite(adjusted) && Number.isFinite(value) && adjusted !== value)
      skin.offsets[key] = adjusted - value;
  }
  skin.shown = {};
  lightNative(instance, x, y);
}

function adjustMaterial(instance, material, name) {
  const records = painters.paints[name]?.paint || [];
  const root = instance.shadowRoot;
  const key = SKIN_CATALOG[name].material;
  const offsets = [];
  for (const lightKey of material.lightKeys || []) {
    const [suffix, attribute] = lightKey.split(":");
    const record = records.find((r) => r.id === `material-${key}-${suffix}` && !r.path?.length);
    const node = record && findPainted(root, record);
    const value = record?.attributes[attribute];
    if (node && value != null)
      offsets.push({
        node,
        attribute,
        delta: parseFloat(value) - parseFloat(node.getAttribute(attribute)),
      });
  }
  paintAdjustments(instance, name);
  const light = material.light.bind(material);
  material.light = (x, y) => {
    light(x, y);
    for (const { node, attribute, delta } of offsets)
      node.setAttribute(attribute, parseFloat(node.getAttribute(attribute)) + delta);
  };
}

// Series 23, Mirror Glass: its look includes the reflection
// layer (reflector panel, second glint, ball reflection), loaded with the first
// such skin; any other skin turns it off again.
function syncReflection(instance, entry) {
  const native = entry?.native;
  instance._reflTune = null;
  if (!native || !native.startsWith("mirror-glass-")) return;
  Promise.all([import("./skins/home-glass.js"), import("./skins/face-reflection.js")]).then(
    ([glass, layer]) => {
      if (SKIN_CATALOG[instance._skinShown]?.native !== native) return;
      instance._reflTune = glass.HOME_GLASS[native]?.tune || null;
      instance._reflStop ??= layer.attachReflection(instance, () => instance._reflTune);
    },
    () => {},
  );
}
function render(instance) {
  const name = instance._skinName ?? null;
  if (instance._skinShown === name || !instance._head) return;
  const entry = name ? SKIN_CATALOG[name] : null;
  const kind = entry ? (entry.native ? "native" : "material") : null;
  if (kind && !painters[kind]) {
    // Draw it once the painter arrives, unless another skin was chosen meanwhile.
    // After a failed download, only setSkin() or loadSkins() tries again, not every frame.
    if (instance._skinPending !== name && instance._skinFailed !== name) {
      instance._skinPending = name;
      loadPainter(kind).then(
        () => {
          instance._skinPending = undefined;
          if ((instance._skinName ?? null) === name) render(instance);
        },
        (error) => {
          instance._skinPending = undefined;
          instance._skinFailed = name;
          console.warn(
            "avatar: the skin painter could not be loaded; setSkin() or loadSkins() tries again, and if that keeps failing, reload the page.",
            error,
          );
        },
      );
    }
    return;
  }
  const { showNative } = painters.native || {};
  undoAdjustments(instance);
  instance._material?.dispose();
  instance._material = null;
  if (!entry?.native) showNative?.(instance, null);
  instance._skinShown = name;
  syncReflection(instance, entry);
  // Without a skin the head takes the current color attribute again.
  if (!entry) {
    baseApplyColor.call(instance, instance.getAttribute("color"));
    return;
  }
  if (entry.native) {
    // Frames may stop as soon as love ends, so the joined heart is split here.
    if (!instance._skinLoveEnd) {
      instance._skinLoveEnd = (event) => {
        if (event.detail?.state !== "love") painters.native?.separateNativeEyes(instance);
      };
      instance.addEventListener("face-state", instance._skinLoveEnd);
    }
    const skin = showNative(instance, entry.native);
    if (skin) {
      const light = instance._skinLight;
      if (light) {
        skin.light.x = light.x;
        skin.light.y = light.y;
      }
      adjustNative(instance, skin, name);
    }
  } else {
    // The lids cut the eyes through a mask, so the head paint shows behind them.
    painters.maskEyelids(instance);
    const material = painters.material.applyMaterial(instance, entry.material);
    adjustMaterial(instance, material, name);
    instance._material = material;
    instance._materialLight = null;
  }
}

// The light follows the pointer the same way the eyes do, and rests at the
// upper left when the pointer is away, following is off, or motion is reduced.
function updateLight(instance) {
  const name = instance._skinShown;
  if (!name) return;
  const pointer = instance._pointer;
  const reduced = instance._isReducedMotion?.();
  const follows =
    instance._pointerFollowEnabled !== false && !reduced && pointer?.active && pointer.lastMove > 0;
  const pull = follows ? Math.pow(clamp(pointer.influence || 0, 0, 1), 0.7) : 0;
  // Pages can pin the light with _skinFixedLight = { x, y } in [-1, 1].
  const fixed = instance._skinFixedLight;
  const tx = fixed ? fixed.x : REST_LIGHT.x + (clamp(pointer?.x / 48, -1, 1) - REST_LIGHT.x) * pull;
  const ty = fixed ? fixed.y : REST_LIGHT.y + (clamp(pointer?.y / 34, -1, 1) - REST_LIGHT.y) * pull;
  const light = (instance._skinLight ??= { ...REST_LIGHT });
  if (reduced) {
    light.x = tx;
    light.y = ty;
  } else {
    light.x += ((Number.isFinite(tx) ? tx : REST_LIGHT.x) - light.x) * 0.18;
    light.y += ((Number.isFinite(ty) ? ty : REST_LIGHT.y) - light.y) * 0.18;
  }
  if (SKIN_CATALOG[name].native) {
    painters.native.joinNativeEyes(instance);
    painters.native.lightNative(instance, light.x, light.y);
  } else if (instance._material) {
    instance._material.syncJoin?.();
    const last = instance._materialLight;
    if (last && Math.abs(last.x - light.x) < 0.0005 && Math.abs(last.y - light.y) < 0.0005) return;
    instance._materialLight = { x: light.x, y: light.y };
    instance._material.light(light.x, light.y);
  }
}

// The runtime's attribute observer calls this when the skin attribute changes
// and once on connect. An unknown name in markup falls back to no skin with a
// console notice, so an invalid attribute never breaks the page; setSkin()
// throws instead.
proto._applySkinAttribute = function () {
  const value = this.getAttribute("skin");
  this._skinAttributeApplied = value;
  if (normalizeSkin(value) === undefined) {
    console.warn(
      `avatar: unknown skin "${value}". Use a skin number such as ${AVATAR_SKINS[0]}, or none.`,
    );
    this.setSkin(null);
  } else {
    this.setSkin(value);
  }
};

proto.setSkin = function (value = null) {
  const name = normalizeSkin(value);
  if (name === undefined) throw new Error(`Unknown AvatarElement skin: ${value}`);
  this._skinName = name;
  this._skinFailed = undefined;
  render(this);
  this._resumeFrames?.();
  return this;
};

// Skins whose eyes are part of their design keep them: eye-color is ignored.
proto._skinKeepsEyes = function () {
  const name = this._skinName ?? normalizeSkin(this.getAttribute("skin"));
  return !!(name && SKIN_CATALOG[name]?.eyeColor === false);
};

proto.getSkin = function () {
  return this._skinName ?? null;
};

// A skin keeps the head paint even when the color attribute changes; removing
// the skin brings the color back.
proto._applyColor = function (value) {
  baseApplyColor.call(this, value);
  const entry = this._skinShown ? SKIN_CATALOG[this._skinShown] : null;
  if (!entry || !this._head) return;
  this._head.setAttribute(
    "fill",
    entry.native ? "url(#skin-base)" : `url(#material-${entry.material}-base)`,
  );
};

registerAvatarExtension({
  name: "skins",
  draw() {
    // A skin set before the avatar was ready is shown on its first frame.
    if ((this._skinName ?? null) !== (this._skinShown ?? null)) render(this);
    updateLight(this);
  },
});

export { loadSkins };

/** The colour a skin reads as from afar, for whatever stands beside the face. */
export const skinColor = (skin) => SKIN_CATALOG[skin]?.base[1] ?? null;
/** Whether a skin takes another eye colour; the others are drawn with their own eyes. */
export const takesEyeColor = (skin) => SKIN_CATALOG[skin]?.eyeColor !== false;
