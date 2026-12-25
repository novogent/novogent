/**
 * One thing a release brought: its title and description as translation keys, and the app page
 * it lives on, if one.
 */
export interface ReleaseNote {
  id: string;
  title: string;
  body: string;
  page: string | null;
}

export interface Release {
  version: string;
  notes: readonly ReleaseNote[];
}

/**
 * Novogent's releases, newest first: the first entry is the running version, whose notes a release
 * adds with its version bump (a test holds the two together).
 */
export const RELEASES: readonly Release[] = [
  {
    version: "0.0.8",
    notes: [
      {
        id: "decide-alone",
        title: "settings.whatsNew.notes.decideAlone.title",
        body: "settings.whatsNew.notes.decideAlone.body",
        page: "/company/policy",
      },
      {
        id: "sends-outside",
        title: "settings.whatsNew.notes.sendsOutside.title",
        body: "settings.whatsNew.notes.sendsOutside.body",
        page: "/company/policy",
      },
      {
        id: "people-rights",
        title: "settings.whatsNew.notes.peopleRights.title",
        body: "settings.whatsNew.notes.peopleRights.body",
        page: "/people",
      },
      {
        id: "fresh-data",
        title: "settings.whatsNew.notes.freshData.title",
        body: "settings.whatsNew.notes.freshData.body",
        page: "/company/data",
      },
      {
        id: "routine-checked",
        title: "settings.whatsNew.notes.routineChecked.title",
        body: "settings.whatsNew.notes.routineChecked.body",
        page: null,
      },
      {
        id: "sign-in-code",
        title: "settings.whatsNew.notes.signInCode.title",
        body: "settings.whatsNew.notes.signInCode.body",
        page: "/settings/security",
      },
      {
        id: "own-layout",
        title: "settings.whatsNew.notes.ownLayout.title",
        body: "settings.whatsNew.notes.ownLayout.body",
        page: "/settings/profile",
      },
      {
        id: "menu-bar-panel",
        title: "settings.whatsNew.notes.menuBarPanel.title",
        body: "settings.whatsNew.notes.menuBarPanel.body",
        page: null,
      },
    ],
  },
  {
    version: "0.0.7",
    notes: [
      {
        id: "security-updates",
        title: "settings.whatsNew.notes.securityUpdates.title",
        body: "settings.whatsNew.notes.securityUpdates.body",
        page: "/settings/server",
      },
      {
        id: "bots-call",
        title: "settings.whatsNew.notes.botsCall.title",
        body: "settings.whatsNew.notes.botsCall.body",
        page: "/settings/notifications",
      },
      {
        id: "setup-in-chat",
        title: "settings.whatsNew.notes.setupInChat.title",
        body: "settings.whatsNew.notes.setupInChat.body",
        page: null,
      },
      {
        id: "designed-cards",
        title: "settings.whatsNew.notes.designedCards.title",
        body: "settings.whatsNew.notes.designedCards.body",
        page: "/company/views",
      },
      {
        id: "cards-everywhere",
        title: "settings.whatsNew.notes.cardsEverywhere.title",
        body: "settings.whatsNew.notes.cardsEverywhere.body",
        page: null,
      },
      {
        id: "replies-stay",
        title: "settings.whatsNew.notes.repliesStay.title",
        body: "settings.whatsNew.notes.repliesStay.body",
        page: null,
      },
      {
        id: "on-a-mac",
        title: "settings.whatsNew.notes.onAMac.title",
        body: "settings.whatsNew.notes.onAMac.body",
        page: null,
      },
    ],
  },
  {
    version: "0.0.6",
    notes: [
      {
        id: "pull-to-refresh",
        title: "settings.whatsNew.notes.pullToRefresh.title",
        body: "settings.whatsNew.notes.pullToRefresh.body",
        page: null,
      },
      {
        id: "pages-after-update",
        title: "settings.whatsNew.notes.pagesAfterUpdate.title",
        body: "settings.whatsNew.notes.pagesAfterUpdate.body",
        page: null,
      },
      {
        id: "memory-cap",
        title: "settings.whatsNew.notes.memoryCap.title",
        body: "settings.whatsNew.notes.memoryCap.body",
        page: "/settings/memory",
      },
    ],
  },
  {
    version: "0.0.5",
    notes: [
      {
        id: "note-places",
        title: "settings.whatsNew.notes.notePlaces.title",
        body: "settings.whatsNew.notes.notePlaces.body",
        page: "/settings/notifications",
      },
      {
        id: "memory-format",
        title: "settings.whatsNew.notes.memoryFormat.title",
        body: "settings.whatsNew.notes.memoryFormat.body",
        page: "/settings/memory",
      },
    ],
  },
  {
    version: "0.0.4",
    notes: [
      {
        id: "making-bot",
        title: "settings.whatsNew.notes.makingBot.title",
        body: "settings.whatsNew.notes.makingBot.body",
        page: "/bots/new",
      },
      {
        id: "language-look",
        title: "settings.whatsNew.notes.languageLook.title",
        body: "settings.whatsNew.notes.languageLook.body",
        page: "/settings/profile",
      },
      {
        id: "live-chat",
        title: "settings.whatsNew.notes.liveChat.title",
        body: "settings.whatsNew.notes.liveChat.body",
        page: null,
      },
    ],
  },
  {
    version: "0.0.3",
    notes: [
      {
        id: "pause-all",
        title: "settings.whatsNew.notes.pauseAll.title",
        body: "settings.whatsNew.notes.pauseAll.body",
        page: null,
      },
      {
        id: "for-you",
        title: "settings.whatsNew.notes.forYou.title",
        body: "settings.whatsNew.notes.forYou.body",
        page: "/waiting",
      },
      {
        id: "views",
        title: "settings.whatsNew.notes.views.title",
        body: "settings.whatsNew.notes.views.body",
        page: "/company/views",
      },
      {
        id: "calls",
        title: "settings.whatsNew.notes.calls.title",
        body: "settings.whatsNew.notes.calls.body",
        page: null,
      },
      {
        id: "plan-budget",
        title: "settings.whatsNew.notes.planBudget.title",
        body: "settings.whatsNew.notes.planBudget.body",
        page: "/company/budget",
      },
      {
        id: "restore-backup",
        title: "settings.whatsNew.notes.restoreBackup.title",
        body: "settings.whatsNew.notes.restoreBackup.body",
        page: "/settings/backups",
      },
    ],
  },
  {
    version: "0.0.1",
    notes: [
      {
        id: "usage-history",
        title: "settings.whatsNew.notes.usageHistory.title",
        body: "settings.whatsNew.notes.usageHistory.body",
        page: "/company/usage",
      },
      {
        id: "page-links",
        title: "settings.whatsNew.notes.pageLinks.title",
        body: "settings.whatsNew.notes.pageLinks.body",
        page: null,
      },
      {
        id: "reviews",
        title: "settings.whatsNew.notes.reviews.title",
        body: "settings.whatsNew.notes.reviews.body",
        page: "/company/decisions",
      },
      {
        id: "tasks-line",
        title: "settings.whatsNew.notes.tasksLine.title",
        body: "settings.whatsNew.notes.tasksLine.body",
        page: "/board",
      },
      {
        id: "learning",
        title: "settings.whatsNew.notes.learning.title",
        body: "settings.whatsNew.notes.learning.body",
        page: null,
      },
      {
        id: "file-panel",
        title: "settings.whatsNew.notes.filePanel.title",
        body: "settings.whatsNew.notes.filePanel.body",
        page: null,
      },
    ],
  },
];

/** Orders two `major.minor.patch` versions: negative when `a` is older. */
export function compareVersions(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const step = (left[index] ?? 0) - (right[index] ?? 0);
    if (step !== 0) return step;
  }
  return 0;
}

/**
 * What a person reads after an update: the releases after the one they last read, up to the
 * running one, newest first. `mark` says the running version should be recorded as read without
 * showing anything: on a first visit, or when the releases in between brought no notes.
 */
export function whatsNewFor(
  current: string,
  seen: string | null,
  releases: readonly Release[] = RELEASES,
): { releases: Release[]; mark: boolean } {
  if (seen === null) return { releases: [], mark: true };
  if (compareVersions(seen, current) >= 0) return { releases: [], mark: false };
  const unread = releases.filter(
    (release) =>
      release.notes.length > 0 &&
      compareVersions(release.version, seen) > 0 &&
      compareVersions(release.version, current) <= 0,
  );
  return { releases: unread, mark: unread.length === 0 };
}
