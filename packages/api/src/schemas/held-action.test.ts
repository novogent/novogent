import assert from "node:assert/strict";
import { test } from "node:test";

import { copyKeyOf, heldActionOf, shellWords } from "./held-action.ts";

const terminal = (command: string) => ({ tool: "terminal", args: { command } });

test("a held calendar call is an invitation with its time, its guests and whether they get mail", () => {
  assert.deepEqual(
    heldActionOf({
      tool: "mcp__calendar__create_event",
      args: {
        summary: "Review",
        start: { dateTime: "2026-03-01T14:00:00", timeZone: "Europe/Istanbul" },
        end: { dateTime: "2026-03-01T15:00:00+03:00" },
        attendees: [{ email: "a@example.com" }, "b@example.com"],
        sendUpdates: "all",
        reminders: { useDefault: false },
      },
    }),
    {
      kind: "invitation",
      title: "Review",
      start: { at: Date.UTC(2026, 2, 1, 11) },
      end: { at: Date.UTC(2026, 2, 1, 12) },
      place: null,
      guests: ["a@example.com", "b@example.com"],
      calendar: null,
      details: null,
      tells: "all",
      more: [{ name: "reminders use default", value: false }],
    },
  );
  const typed = heldActionOf(
    terminal(
      '$GAPI calendar create --summary "Lunch" --start 2026-03-01T12:00 --end 2026-03-01T13:00:00Z --attendees "a@example.com,b@example.com"',
    ),
  );
  assert.ok(typed?.kind === "invitation");
  assert.deepEqual(typed.start, { text: "2026-03-01T12:00" }, "a time without a zone stays text");
  assert.equal(typed.tells, null);
});

test("an end in its own zone keeps it, and an attached file shows its name and its address", () => {
  const flight = heldActionOf({
    tool: "mcp__calendar__create_event",
    args: {
      summary: "Flight",
      start: "2026-03-01T12:00:00",
      end: "2026-03-01T14:00:00",
      timeZone: "Europe/Istanbul",
      endTimeZone: "Europe/Berlin",
    },
  });
  assert.ok(flight?.kind === "invitation");
  assert.deepEqual(flight.end, { at: Date.UTC(2026, 2, 1, 13) });
  const url = "https://files.example.test/x";
  const file = (attachment: unknown) =>
    heldActionOf({
      tool: "mcp__mail__send_email",
      args: { to: "a@example.com", subject: "Hi", body: "Yes", attachments: [attachment] },
    });
  const mail = file({ filename: "a.pdf", url });
  assert.deepEqual(mail?.kind === "mail" && mail.files, [`a.pdf · ${url}`]);
  assert.equal(file({ content: "eA==" }), null, "a file nobody can name keeps the call's text");
});

test("a mail keeps every argument, and a command the shell would change has no drawing", () => {
  const mail = heldActionOf(
    terminal(
      'python google_api.py gmail send --to a@example.com --subject "Hi" --body "Yes" --cc c@d.co',
    ),
  );
  assert.ok(mail?.kind === "mail");
  assert.deepEqual(
    [mail.to, mail.cc, mail.subject, mail.body],
    [["a@example.com"], ["c@d.co"], "Hi", "Yes"],
  );
  assert.equal(
    heldActionOf(terminal('$GAPI gmail send --to a@b.co --subject "Hi" --body "$(cat x)"')),
    null,
  );
  assert.equal(heldActionOf(terminal("himalaya template send < mail.txt")), null);
  assert.equal(shellWords("a | b"), null);
  assert.equal(heldActionOf({ tool: "mcp__crm__send_quote", args: { id: "q1" } }), null);
});

test("two calls are copies only when nothing but the one recipient differs", () => {
  const mail = (to: string | string[], body = "Hello") =>
    copyKeyOf({ tool: "mcp__mail__send_email", args: { to, subject: "News", body } });
  assert.equal(mail("a@example.com"), mail("b@example.com"));
  assert.notEqual(mail("a@example.com"), mail("b@example.com", "Hi"));
  assert.equal(mail(["a@example.com", "b@example.com"]), null);
});
