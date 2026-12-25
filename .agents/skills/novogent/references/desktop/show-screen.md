# Show the screen

A person takes a picture of a part of the screen for a message. The button in a message box, the Go menu and the global `CommandOrControl+Shift+2` (`+Alt` in a development run) start it. No Bot and no API procedure can.

## Pieces

| Piece | What it does |
| --- | --- |
| [main/screen/index.ts](../../../../../apps/desktop/src/main/screen/index.ts) | `Screens`: asks the system, hides the app's windows, holds every screen as a still picture and opens the app's own page `novogent-shell://screen` over each, with its own session and preload. |
| [main/screen/step.ts](../../../../../apps/desktop/src/main/screen/step.ts) | `ScreenStep`: one run at a time, which brings the app's windows back however it ends. |
| [screen/](../../../../../apps/desktop/src/screen/), [preload/screen.ts](../../../../../apps/desktop/src/preload/screen.ts), [shared/screen.ts](../../../../../apps/desktop/src/shared/screen.ts) | The page: corners by pointer or keyboard, the marks and the finished PNG. |
| [shown-screen.ts](../../../../../apps/web/src/components/chat/shown-screen.ts) | The web side: puts the picture into a message box as an attachment. |

## Behavior

- **Taking.** The person takes an area with the pointer or with Enter at two corners, the whole screen, or a window from a list, because the system tells no program where another one's windows stand. They mark it with boxes and arrows or blur parts of it. A blurred part keeps only the average colour of a few fields, so nothing in it can be read back.
- **Where it goes.** The PNG goes unsent into the message box whose button was pressed, or into quick chat for the shortcut and the menu. An unsent one goes along when the person changes the chat there.
- **Ending.** Escape, a changed screen, a crash, a lock or a system that does not answer brings the windows back with nothing added.
- **What the page learns.** It asks only after a press the main process saw (`takePress`) and gets only the finished picture, never the screen or the list of windows.
- **Consent.** On a Mac the app says once what for before the system asks, and a later refusal leads to the system settings; a permission given there counts from the app's next start. On Wayland the system's own chooser gives the picture.

## Open

No run is recorded on any system. The Mac's question, windows over full-screen apps, several screens with different scales and the Wayland chooser are unverified. No system tells the app which of its windows stood behind another program's, so after the shortcut over another program they may come back in front of it.
