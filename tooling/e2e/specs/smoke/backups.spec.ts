import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { expect, test } from "../../src/test.ts";

// Backups as the run's owner, on the stack's scratch installation (`NOVOGENT_HOME`): the owner turns
// them on with a recovery key shown once, the first backup runs (Hermes's own backup of the scratch
// installation's Hermes home and the stack's database), the server keeps it for download, and a
// folder it cannot write to is refused. Nothing leaves the machine. Elements are found by id, role
// and value, never by translated text.

test.describe.configure({ mode: "serial" });

const ACT = { timeout: 30_000 };

async function open(page: Page): Promise<void> {
  await page.goto("/settings/backups");
  await expect(page.locator("#backups-off, #backup-last").first()).toBeVisible({ timeout: 60_000 });
}

async function showKey(page: Page): Promise<string> {
  await page.goto("/settings/backups");
  const start = page.locator("#backups-off button, #backup-new-key").first();
  await start.click({ timeout: 60_000 });
  const key = page.locator("#backup-recovery-key output");
  await expect(key).toHaveText(/^AGE-SECRET-KEY-PQ-1[0-9A-Z]+$/, ACT);
  return (await key.textContent()) ?? "";
}

test("Settings leads the owner to backups, which are off until a recovery key exists", async ({
  page,
  capture,
}) => {
  await page.goto("/settings");
  await page.locator('a[href="/settings/backups"]').click(ACT);
  await expect(page.locator("#backups-off")).toBeVisible({ timeout: 60_000 });
  await capture("backups-off", open);
});

test("turning backups on shows the key once and makes the first backup, which downloads", async ({
  page,
  capture,
  stack,
  owner,
}, info) => {
  await showKey(page);
  const confirm = page.locator("#backup-recovery-key > button");
  await expect(confirm).toBeDisabled();
  await capture("backups-key", async (each) => void (await showKey(each)));
  await page.locator('#backup-recovery-key [role="switch"]').click(ACT);
  await confirm.click(ACT);

  // The installation record and the server's actual development home differ in smoke.
  const download = page.locator('a[href*="/api/backups/novogent-backup-"]').first();
  await expect(download).toBeVisible({ timeout: 240_000 });
  // "Back up now" returns once the backup ended.
  await expect(page.locator("#backup-last button")).toBeVisible(ACT);
  await capture("backups-on", open);
  unreached(info, "backups-running", "a backup of the scratch installation ends within seconds");

  const { cookies } = await owner.session();
  const status = (await rpc(stack, "backups/status", undefined, cookies)) as {
    on?: boolean;
    last?: { problem: string | null; name: string | null } | null;
  };
  expect(status.on).toBe(true);
  expect(status.last?.problem ?? null).toBeNull();
  const href = (await download.getAttribute("href")) ?? "";
  const file = await page.request.get(href);
  expect(file.status()).toBe(200);
  expect((await file.body()).subarray(0, 21).toString("latin1")).toBe("age-encryption.org/v1");
});

test("a folder the server cannot write to is refused and nothing changes", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  const refuse = async (each: Page) => {
    await open(each);
    const form = each.locator("#backup-folder");
    await form.locator("input").fill("/proc/novogent-backups", ACT);
    await form.locator('button[type="submit"]').click(ACT);
    await expect(form.locator('input[aria-invalid="true"]')).toHaveCount(1, ACT);
  };
  await refuse(page);
  await capture("backups-folder-refused", refuse);
  const { cookies } = await owner.session();
  const status = (await rpc(stack, "backups/status", undefined, cookies)) as { folder?: unknown };
  expect(status.folder).toBeNull();
});

test("the owner sets when backups run with any cron pattern and how many each place keeps", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  await open(page);
  const schedule = page.locator("#backup-schedule");
  const field = schedule.locator("input");
  const save = schedule.locator('button[type="submit"]');
  await schedule.locator('button[data-pattern="0 */6 * * *"]').click(ACT);
  await expect(field).toHaveValue("0 */6 * * *");
  await save.click(ACT);
  await expect(save).toBeDisabled(ACT);

  // The server checks a written pattern: a minute of 61 is refused before it can be saved.
  const refuse = async (each: Page) => {
    await open(each);
    await each.locator("#backup-schedule input").fill("61 * * * *", ACT);
    await expect(each.locator('#backup-schedule input[aria-invalid="true"]')).toHaveCount(1, ACT);
  };
  await refuse(page);
  await capture("backups-schedule-refused", refuse);
  await expect(save).toBeDisabled();
  await field.fill("30 2 * * 1-5", ACT);
  await expect(schedule.locator('input[aria-invalid="true"]')).toHaveCount(0, ACT);
  await expect(save).toBeEnabled(ACT);
  await save.click(ACT);
  await expect(save).toBeDisabled(ACT);

  const keep = page.locator("#backup-keep");
  await keep.locator("input").first().fill("45", ACT);
  await keep.locator("input").last().fill("0", ACT);
  await expect(keep.locator('button[type="submit"]')).toBeDisabled(ACT);
  await keep.locator("input").last().fill("200", ACT);
  await keep.locator('button[type="submit"]').click(ACT);
  await expect(keep.locator('button[type="submit"]')).toBeDisabled(ACT);

  const { cookies } = await owner.session();
  const status = (await rpc(stack, "backups/status", undefined, cookies)) as {
    schedule?: string;
    keep?: number;
    maxBytes?: number | null;
    next?: string | null;
  };
  expect(status.schedule).toBe("30 2 * * 1-5");
  expect(status.keep).toBe(45);
  expect(status.maxBytes).toBe(200 * 1024 ** 3);
  expect(new Date(status.next ?? 0).getMinutes()).toBe(30);
});

test("the restore section says how to restore on a server nothing restarts, and lists the backup for one", async ({
  page,
  capture,
  stack,
  owner,
}, info) => {
  // The scratch installation runs without a service, so a restore from the app has no way back up.
  const reach = async (each: Page) => {
    await open(each);
    await expect(each.locator("#backup-restore-no-service")).toBeVisible(ACT);
    await expect(each.locator("#backup-restore")).toHaveCount(0);
  };
  await reach(page);
  await capture("backups-restore-no-service", reach);
  const noService = "the scratch installation has no service that starts its server again";
  unreached(info, "backups-restore-sheet", noService);
  unreached(info, "backups-restore-running", noService);
  unreached(info, "backups-restore-done", noService);

  const { cookies } = await owner.session();
  const status = (await rpc(stack, "backups/status", undefined, cookies)) as { restore?: unknown };
  expect(status.restore).toEqual({ way: "noService", running: null, last: null });
  const listed = (await rpc(stack, "backups/restorable", undefined, cookies)) as {
    backups?: Array<{
      place: string;
      name: string;
      beforeRestore: boolean;
      complete: boolean | null;
    }>;
    unread?: string[];
  };
  expect(listed.unread).toEqual([]);
  expect(listed.backups?.[0]?.place).toBe("here");
  expect(listed.backups?.[0]?.complete).toBe(true);
  expect(listed.backups?.[0]?.name).toMatch(/^novogent-backup-\d{4}-\d{2}-\d{2}-\d{6}\.age$/);
});
