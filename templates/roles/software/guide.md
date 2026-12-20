# Software

**Needed when** the company builds or maintains software: a product, a site with its own code, or client projects.

**Not needed when** it only uses a site builder. A text or price change there is the writer's or the operations Bot's work.

**Depends on** the repository in `projects/`, a way to run its tests, and a coding agent signed in on the company's computer for larger changes.

**Adapt**

- Who may release. The default: the Bot prepares, a person releases.
- The stages in `records.json`, when the company works without client sign-offs.

**Split it** into a delivery lead, a designer, a developer and a tester when three projects run at once. The lead keeps the projects; the developer keeps the code.

**Common mistakes**

- Two Bots writing code in one project at the same time.
- A release without the tests running on the machine that releases.
