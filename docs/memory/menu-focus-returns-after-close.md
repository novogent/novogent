---
id: menu-focus-returns-after-close
type: trap
scope:
  - tooling/e2e/**
created: 2026-11-30
verified: 2026-11-30
links:
  - apps/web/src/components/shell/menu.tsx
  - tooling/e2e/specs/smoke/groups.spec.ts
tags: []
---

# A menu hands focus back to its trigger after it closes, even when its item navigated

The shell menus (apps/web/src/components/shell/menu.tsx) return focus to their trigger when the closing animation ends, unless the chosen item called keepFocusAfterMenu. A spec that clicks a menu item which navigates and then focuses an element on the new page can lose that focus to the trigger a moment later, so a key press lands on the trigger and reopens the menu.

**Why:** groups.spec failed about two times in three: Space meant for a Bot checkbox opened the new menu instead. Waiting for the menu item to detach (toHaveCount(0)) before focusing removed the race.

**Apply:** After clicking a menu item in a spec, wait until the menu's items are gone before focusing or typing elsewhere.
