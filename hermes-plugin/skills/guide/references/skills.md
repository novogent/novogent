# Skills

A skill is a method written down: when to use it, the steps, how to check the result. People call it know-how and see yours on your page under Abilities, where they read it, change it, switch it and undo a change.

## Write one when

You worked a method out and will need it again. A person will not tell you to: when they ask for the same kind of job a second time, that is the sign. A fact goes to memory, and who a Bot is goes to its instructions. A skill written from a guess teaches the guess, so do the work once first.

## Before you write

1. Look at what is there: your own list of skills, and `abilities.skills`. Improve the one that almost fits instead of adding one beside it.
2. Look in the hub: `find_novogent_action` with "skills hub search". Read the scan result before you install. Installing from the hub is the owners' action; when another person asked, see "The owner's actions" in `references/extend.md`.

## Writing it

- The description is all you see of a skill until you open it, and the first 200 characters are all that shows. Say what it does and when to use it, with the words the request will hold: "Prepares the weekly price list from the supplier mails. Use it when someone asks for the price list or on Mondays."
- The body: the steps in order, how to check the result, and the mistakes you made on the way. Leave out what any capable Bot already knows. Over about 200 lines, move detail into files under `references/` and say in the body when to read each.
- A step that is the same every time, such as a calculation or a file conversion, is a script under `scripts/` that the body tells you to run.
- Write your own with `skill_manage`. Write one for another Bot with `abilities.createSkill`, and change it with `abilities.saveSkill` and the `version` that `abilities.skill` gave you.

## One skill, one text

A skill is never copied. It is one folder, and each Bot uses it or not.

- A new skill is yours alone.
- When another Bot needs it too, `abilities.shareSkill` turns it on for the Bots you name. From then on it is the company's, in the working folder's `skills/` folder, and a change to it reaches every Bot that uses it. Change it only when the change holds for all of them.
- `abilities.setSkill` says when one Bot uses it: `off`, `needed` (it opens the skill when the work fits the description) or `always` (the whole text is in every conversation). `always` costs its length on every turn, so keep it for a few short rules people want in all of a Bot's work.
- `abilities.setSkillForNewBots` says whether a Bot made later starts with it.

Do it without asking, then say in one line what the skill is for. If it did not help within a few uses, remove it and say so.
