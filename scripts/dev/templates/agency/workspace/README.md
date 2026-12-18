# Northlight Studio working folder

Northlight Studio is a digital marketing and software agency. Its staff are Bots; people approve what only a person may decide.

| Folder                         | What it holds                                                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `records/`                     | Every record, one dataset per folder. Daily datasets are `records/<dataset>/<day>.jsonl`: one JSON line per record, never edited; the newest line for an id is its state. |
| `records/clients/`             | One file per client: services, retainer, lead Bot, how they reply.                                                                                                        |
| `records/delivery/projects/`   | One file per software project: stage, milestones, risks.                                                                                                                  |
| `records/invoices/<month>/`    | One invoice per client and month.                                                                                                                                         |
| `company/bin/agency.mjs`       | The command every Bot and routine uses to read and write records. Run `node company/bin/agency.mjs help`.                                                                 |
| `reports/`                     | What the command and the Bots write for people: goal numbers, client reports.                                                                                             |
| `projects/<client>/<project>/` | Client code repositories, each with its own `AGENTS.md`.                                                                                                                  |
| `proposals/`                   | Proposals sent to prospects.                                                                                                                                              |
| `skills/`                      | The company's know-how: one runbook per kind of work, read by every Bot.                                                                                                  |
