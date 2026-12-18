---
id: placement-before-means-above-in-a-column
type: feedback
scope:
  - apps/web/src/components/shell
created: 2026-12-03
verified: 2026-12-17
links: []
tags: []
---

# In a column, 'before X' places a row above X, not beside it

The wide frame's list column and the rail stack their parts vertically. A request to put something 'before' a part of such a column means a row of its own above that part, with any separator it names between the two, not a control on the same row.

**Why:** Asked for the company switcher 'before the search', an agent put a 32 px tile at the start of the search row; the right placement was a row above the search with a separator (commit ecbf697).

**Apply:** Read a placement word against the container's direction: in a column, before/after mean above/below. When the reading still allows two layouts, say which one you built in the first line of the report.
