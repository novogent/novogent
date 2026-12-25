import assert from "node:assert/strict";
import { test } from "node:test";

import type { Skill, ToolFamily, ToolService } from "@novogent/api/schemas/abilities";

import {
  countOn,
  countUsed,
  fallbackToolDescription,
  fallbackToolTitle,
  groupSkills,
  groupToolFamilies,
  readableName,
  serviceChoices,
  skillMatches,
  skillNameFor,
  splitSkillDocument,
  toolFamilyKey,
} from "./abilities.ts";

const family = (name: string, on = true): ToolFamily => ({
  name,
  label: `${name} label`,
  description: `${name} does things\nsecond line`,
  on,
  ready: true,
  blocked: false,
  tools: [name],
  canTurnOn: true,
  setUpElsewhere: false,
});

const skill = (name: string, origin: Skill["origin"], extra: Partial<Skill> = {}): Skill => ({
  name,
  category: null,
  description: "",
  use: "needed",
  origin,
  uses: 0,
  locked: false,
  ...extra,
});

test("known toolsets get Novogent's words in their group; unknown ones go under outside services", () => {
  assert.equal(toolFamilyKey("code_execution"), "code_execution");
  assert.equal(toolFamilyKey("mcp-github"), null);
  assert.equal(toolFamilyKey("toString"), null, "only the table's own keys count");

  const groups = groupToolFamilies([
    family("memory"),
    family("web"),
    family("mcp-github"),
    family("image_gen"),
    family("terminal"),
  ]);
  assert.deepEqual(
    groups.map((g) => [g.group, g.families.map((f) => f.name)]),
    [
      ["work", ["web", "terminal"]],
      ["media", ["image_gen"]],
      ["thinking", ["memory"]],
      ["outside", ["mcp-github"]],
    ],
  );
  assert.equal(groups.at(-1)?.families[0]?.key, null);
  assert.equal(fallbackToolTitle({ label: " ", name: "my_plugin-tools" }), "My plugin tools");
  assert.equal(fallbackToolDescription(family("a2a")), "a2a does things");
});

test("technical names read as words", () => {
  assert.equal(readableName("claude-code"), "Claude code");
  assert.equal(readableName("research/arxiv_search"), "Arxiv search");
  assert.equal(readableName("google--workspace"), "Google workspace");
  assert.equal(readableName("ışık"), "Işık");
});

test("know-how is listed by where it came from, each section by title, and searched in the reader's language", () => {
  const skills = [
    skill("zeta", "builtIn"),
    skill("deploy-notes", "learned"),
    skill("alpha", "builtIn"),
    skill("from-hub", "installed"),
    skill("company-one", "company"),
    skill("taught-one", "taught"),
    skill("hand-made", "made"),
  ];
  assert.deepEqual(
    groupSkills(skills, "", "en").map((s) => [s.section, s.skills.map((k) => k.name)]),
    [
      ["learned", ["deploy-notes", "hand-made", "taught-one"]],
      ["company", ["company-one"]],
      ["installed", ["from-hub"]],
      ["builtIn", ["alpha", "zeta"]],
    ],
  );
  assert.deepEqual(groupSkills(skills, "zzz", "en"), [], "no match leaves no sections");

  const turkish = skill("istanbul-guide", "builtIn", { description: "İstanbul için rehber" });
  assert.equal(skillMatches(turkish, "İSTANBUL", "tr"), true);
  assert.equal(skillMatches(turkish, "rehber istanbul", "tr"), true, "every word must match");
  assert.equal(skillMatches(turkish, "rehber paris", "tr"), false);
  assert.equal(
    skillMatches(skill("ops", "builtIn", { category: "software-development" }), "software", "en"),
    true,
  );
});

test("the count of switches on", () => {
  assert.equal(countOn([{ on: true }, { on: false }, { on: true }]), 2);
  assert.equal(countOn([]), 0);
});

test("the count of know-how in use holds what is always used, and not what is off", () => {
  assert.equal(countUsed([{ use: "needed" }, { use: "off" }, { use: "always" }]), 2);
});

test("new know-how is kept under a plain name", () => {
  assert.equal(skillNameFor("Müşteri için fiyat teklifi"), "musteri-icin-fiyat-teklifi");
  assert.equal(skillNameFor("Q&A: refunds!"), "q-a-refunds");
  assert.equal(skillNameFor("報告"), "");
});

test("a family's setup offers the services a person can pick, first the one in use", () => {
  const service = (name: string, state: ToolService["state"], chosen = false): ToolService => ({
    name,
    about: "",
    state,
    chosen,
    fields: [],
  });
  const offered = serviceChoices({
    services: [
      service("Subscription", "elsewhere", true),
      service("FAL", "values"),
      service("OpenRouter", "ready"),
    ],
  });
  assert.deepEqual(
    [offered.choices.map((each) => each.name), offered.elsewhere.map((each) => each.name)],
    [["FAL", "OpenRouter"], ["Subscription"]],
  );
  assert.equal(offered.first, "OpenRouter", "the one in use needs a sign-in, so the ready one");
  assert.equal(serviceChoices({ services: [] }).first, null);
});

test("a skill document splits into its text and the plain facts of its front matter", () => {
  const doc = [
    "---",
    "name: claude-code",
    'description: "Delegate coding."',
    "version: 2.2.1",
    "author: 'Hermes Agent'",
    "license: MIT",
    "platforms: [linux, macos]",
    "metadata:",
    "  hermes:",
    "    version: 9",
    "---",
    "",
    "# Guide",
    "",
    "Run it.",
  ].join("\n");
  assert.deepEqual(splitSkillDocument(doc), {
    body: "# Guide\n\nRun it.",
    facts: { version: "2.2.1", author: "Hermes Agent", license: "MIT" },
  });
  assert.deepEqual(splitSkillDocument("# No front matter\n\nText"), {
    body: "# No front matter\n\nText",
    facts: {},
  });
  assert.deepEqual(splitSkillDocument("﻿---\r\nlicense: >\r\n  long\r\n---\r\nBody"), {
    body: "Body",
    facts: {},
  });
});
