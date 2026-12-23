import assert from "node:assert/strict";
import { test } from "node:test";

import { contextTemplate, type Pressed } from "./context-menu.ts";
import { createStrings } from "./strings.ts";

const nothing: Pressed = {
  x: 4,
  y: 8,
  linkURL: "",
  srcURL: "",
  mediaType: "none",
  hasImageContents: false,
  isEditable: false,
  selectionText: "",
  misspelledWord: "",
  dictionarySuggestions: [],
  editFlags: { canCut: false, canCopy: false, canPaste: false },
};

async function menuOn(pressed: Partial<Pressed>) {
  const done: string[] = [];
  const says = (what: string) => (value?: unknown) =>
    void done.push(value === undefined ? what : `${what} ${String(value)}`);
  const { t } = await createStrings("en");
  const items = contextTemplate(
    { ...nothing, ...pressed },
    {
      cut: says("cut"),
      copy: says("copy"),
      paste: says("paste"),
      selectAll: says("all"),
      replaceMisspelling: says("spell"),
      copyImageAt: (x, y) => void done.push(`image ${x},${y}`),
      downloadURL: says("save"),
    },
    says("text"),
    t,
  );
  return {
    done,
    labels: items.map((item) => (item.type === "separator" ? "-" : item.label)),
    enabled: items.filter((item) => item.enabled !== false).map((item) => item.label),
    press: (label: string) => {
      const item = items.find((each) => each.label === label);
      assert.ok(item?.click, `${label} is on the menu`);
      Reflect.apply(item.click, undefined, []);
    },
  };
}

test("a field offers its spellings and the edits it allows", async () => {
  const field = await menuOn({
    isEditable: true,
    misspelledWord: "helo",
    dictionarySuggestions: ["hello", "help"],
    editFlags: { canCut: false, canCopy: false, canPaste: true },
  });
  assert.deepEqual(field.labels, ["hello", "help", "-", "Cut", "Copy", "Paste", "-", "Select all"]);
  assert.ok(!field.enabled.includes("Cut") && field.enabled.includes("Paste"));
  field.press("hello");
  field.press("Paste");
  assert.deepEqual(field.done, ["spell hello", "paste"]);
});

test("a linked picture offers both, and one from this computer is copied, never saved", async () => {
  const picture = { mediaType: "image", hasImageContents: true } as const;
  const linked = await menuOn({
    ...picture,
    linkURL: "https://novogent.test/a",
    srcURL: "https://novogent.test/a.png",
  });
  assert.deepEqual(linked.labels, ["Copy link", "-", "Copy image", "Save image…"]);
  linked.press("Copy link");
  linked.press("Copy image");
  linked.press("Save image…");
  assert.deepEqual(linked.done, [
    "text https://novogent.test/a",
    "image 4,8",
    "save https://novogent.test/a.png",
  ]);
  const local = await menuOn({ ...picture, srcURL: "novogent-picture://picture?path=/a.png" });
  assert.deepEqual(local.labels, ["Copy image"]);
});

test("selected text offers copy, and a press on nothing opens no menu", async () => {
  const text = await menuOn({
    selectionText: "words",
    editFlags: { canCut: false, canCopy: true, canPaste: false },
  });
  assert.deepEqual(text.labels, ["Copy", "Select all"]);
  assert.deepEqual((await menuOn({})).labels, []);
});
