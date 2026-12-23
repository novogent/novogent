# ADR-032: The browser runs where the person chose

> Status: Proposed
> Date: 2026-12-23
> Basis: Some services link accounts by network address, device or browser, so a person needs to know which computer and which connection a site sees ([ADR-013](013-remote-access-through-the-apps.md), [ADR-031](031-a-bot-on-the-persons-computer.md))
> Evidence: Two prototypes on one Mac with made-up pages, apart from the product. Nothing is implemented

## Context

A Bot's browser runs on the computer that serves Novogent. A person who wants to work in a browser beside a Bot can do it there, over a stream, or in a browser on their own computer. The two differ in delay and in what a site sees. People connect from other countries, so the delay counts.

Baseline: a Bot's computer screen on a Linux host is shown to a person and can be taken over. No browser of Novogent runs on a person's computer.

## Decision

The person has one setting for where the browser runs, and the choice is followed exactly.

| Setting                                                       | Browser runs on                           | Sites see the connection of       |
| ------------------------------------------------------------- | ----------------------------------------- | --------------------------------- |
| Novogent's computer (default)                                 | The computer that serves Novogent         | That computer                     |
| My computer, Novogent's connection (default of "My computer") | The person's computer, in the desktop app | The computer that serves Novogent |
| My computer, my own connection                                | The person's computer, in the desktop app | The person's computer             |

- A Bot is told the setting and cannot change it. No action offers the change to a Bot, and the server refuses one that carries a Bot's identity.
- When the chosen way does not work, the browser stops and says why. It never uses another computer or connection instead.
- Each of the three has its own browser profile. Cookies, sign-ins, cache and downloads are never copied between them, because one session seen from two places links them.
- A workspace rule that keeps Bots on one computer (ADR-031) comes first: with it on, only Novogent's computer is offered.
- "My computer" exists only in the desktop app. Elsewhere the setting shows it as unavailable.
- Novogent does not disguise the device. With "My computer" a site can still recognise the computer by its screen, fonts, graphics and time zone, whatever the connection, and the setting says so. For accounts that must stay apart, the setting recommends Novogent's computer.

### What keeps Novogent's connection closed

With "My computer, Novogent's connection" all of these hold together:

- Every scheme goes to the proxy, and loopback addresses are not exempt (`<-loopback>`).
- WebRTC sends no UDP outside the proxy (`disable_non_proxied_udp`).
- The browser resolves no name itself. The switch for that (`--host-resolver-rules`) covers a whole process, so this browser runs in a process apart from the app's own windows.
- The server's end takes only the signed-in person's link. It refuses loopback, private and link-local addresses after it resolved the name, or a page could reach services inside the server's network.

## Alternatives and consequences

- **Only the stream.** Simplest, and the device a site sees stays Novogent's. Rejected as the only way, because a slow link makes scrolling poor.
- **Falling back when the chosen way fails.** Rejected: one page opened from the wrong place cannot be undone.
- **Disguising the device.** Rejected: it breaks sites, needs constant upkeep and gives a promise nobody can keep.
- Novogent's connection makes the server carry the person's browsing, with its bandwidth cost.

## Implementation and evidence

Nothing is implemented. The prototypes show what is possible.

**Stream.** Chromium's own screencast as JPEG at 1280 x 800 and quality 60, through a link with added delay. The delay is the whole round trip. Medians of 15 actions:

| Round trip | Link      | Click seen          | Key seen | Scrolling          |
| ---------- | --------- | ------------------- | -------- | ------------------ |
| 50 ms      | 20 Mbit/s | 99 ms               | 100 ms   | 26 frames a second |
| 100 ms     | 20 Mbit/s | 148 ms              | 151 ms   | 27                 |
| 150 ms     | 20 Mbit/s | 200 ms              | 201 ms   | 26                 |
| 250 ms     | 20 Mbit/s | 300 ms              | 300 ms   | 19                 |
| 100 ms     | 5 Mbit/s  | 259 ms (12 actions) | 261 ms   | 7                  |

The limit set before the test was a click seen within 250 ms at a round trip of 100 ms. Pictures fill the link while scrolling. The same scroll took about 22 Mbit/s as JPEG and 1.2 Mbit/s as H.264, without the quality made equal.

**Connection.** An Electron window with a local proxy. With the proxy alone, requests to loopback addresses, a WebSocket and WebRTC packets went around it. With the settings above none did, and no name was looked up. With the proxy off, the page did not load and nothing went out directly.

**Not verified.** A real link between countries, packet loss, Cloudflare Tunnel, a Linux host, Windows, sound, video pages, file transfer and any real service's account checks.

### Open questions

- Which video encoding serves macOS, Windows and Linux hosts. JPEG alone is not enough below about 20 Mbit/s.
- How a browser window is shown on a host without a Bot's Linux screen.
- Whether the setting belongs to the person alone or can differ for each Bot.

## Verification

Before this is Accepted as built: the stream over a real link between two countries and through Cloudflare Tunnel; the connection checks repeated in the packaged app on macOS and Windows with a packet capture; the refusal of private addresses; a Bot's try to change the setting refused; and the chosen way cut in the middle of a page load.

## Revisit conditions

Hermes offers a shared browser or a proxy of its own, or Electron can switch off name lookups for one session.
