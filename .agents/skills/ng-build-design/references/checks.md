# Build design checks

The fidelity report and the mistakes to look for before calling a build done.

## Report the fidelity

| Element      | Design      | Built              | Status                                     |
| ------------ | ----------- | ------------------ | ------------------------------------------ |
| Card padding | 20px        | `p-5`              | Matches                                    |
| Title size   | 18px        | `text-title`, 20px | Rounded to token                           |
| Badge        | Filled pill | Text label         | Deviates, asked: no badge component exists |

Then list, one line each, and omit a list with nothing in it:

- **Unwired.** What renders from props until the backend exists.
- **Missing states.** What the design does not draw.
- **Domain conflicts.** Where the design breaks a rule, with the owning skill.
- **Platform and language.** Which of web and native the build covers, and whether every string exists in Turkish and English.

Close by saying where the build is running and at which widths you compared.

## Before you finish

| You notice                                                                    | Fix                                                       |
| ----------------------------------------------------------------------------- | --------------------------------------------------------- |
| "Figma isn't connected" written before any tool search                        | Search the tools for `figma` first                        |
| Values in code that appear in no Figma response, only in the screenshot       | Read them from the design context                         |
| An arbitrary utility such as `w-[343px]` or a raw hex in the diff             | Map it to a token, or ask if rounding shows               |
| A new file under the components directory for a frame that is not a component | Inline it as plain markup                                 |
| A loading or error branch the design never drew                               | Remove it, keep the default and list it as missing        |
| Files in the diff that no frame touches                                       | Revert them                                               |
| A contrast or focus change the design does not show                           | Restore the design and report the conflict with its owner |
| A comparison claimed with no screenshot of the build                          | Render each frame width, or say it is unverified          |
| Hard-coded sample data with no mention in the report                          | List it under **Unwired**                                 |
