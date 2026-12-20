# Novogent eyes for small screens

A Bot's eyes for a microcontroller with a display: the same expressions as the face in the app,
drawn by a C++11 library of its own. It draws eyes only. The head, the skins, touch and 3D stay in
the browser engine (`../src/engine/`). No Novogent screen or service uses this library; it is for
firmware that shows a Bot on a device.

None of the boards here has been tested on physical hardware. The tests below run on a computer.

## Parts

| Folder              | Holds                                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/NovogentEyes/` | the library: `NovogentEyes.h` (the eyes), `NovogentEyesGaze.h` (follows one target a sensor reports) and the sampled movements; two example sketches |
| `examples/arduino/` | firmware for 61 board and screen settings, driven by lines over the serial port                                                                      |
| `platformio.ini`    | one environment per board, with its pinned drivers                                                                                                   |
| `tests/`, `tools/`  | the engine's test, a frame renderer and the script that samples the movements                                                                        |

## Use

```cpp
#include <NovogentEyes.h>

novogent::Eyes eyes;
uint8_t pixels[4800];  // 240 x 160, one bit per pixel, rows padded to whole bytes
novogent::EyesConfig config;

void setup() { eyes.begin(config, pixels, sizeof pixels, millis()); }

void loop() {
  if (eyes.update(millis())) {
    // send pixels to the display driver
  }
}
```

The program gives the library a clock, a buffer and the events; the library allocates nothing and
never waits. `play(name, now)` returns false for an unknown name and leaves the face as it was. An
expression that ends goes back to `idle`; waiting, `input`, `listening`, `speaking` and `sleep` last
until something else plays. `setVoiceLevel()` moves the eyes with a voice, `lookAt()` turns them,
and `lookAt(0, 0)` lets them look around again.

To show a Bot's work, play the action its state has in the app:

| State                | Action         |
| -------------------- | -------------- |
| idle                 | `idle`         |
| typing               | `input`        |
| listening            | `listening`    |
| thinking             | `waiting-spin` |
| working              | `waiting-wave` |
| waiting for a person | `wary`         |
| speaking             | `speaking`     |
| done                 | `success`      |
| error                | `failure`      |
| offline              | `sleep`        |

## Build and check

[PlatformIO](https://platformio.org) builds the firmware; it is not a dependency of this repository.

```sh
pio run --project-dir packages/avatar/embedded --environment esp32-s3-st7789
pnpm --filter @novogent/avatar test:embedded    # builds the library for this computer and tests it
pnpm --filter @novogent/avatar motion:embedded  # samples the movements again; add --check to compare
```

`test:embedded` needs a C++ compiler (`g++`, or the one `CXX` names). `motion:embedded` plays the
browser engine, so run it after an expression in `../src/engine/` changes; it needs the Chromium
`pnpm smoke:browsers` reports.

## Your own wiring

Pins, size, colours and timing are build settings that start with `EYES_`, each with its default in
`examples/arduino/boards.h` and `examples/arduino/main.cpp`. Put your own in
`examples/arduino/eyes_settings.h`, which both read when it exists, and build one of the `custom-*`
environments. `tools/settings-cases.txt` has a working set for each driver, and
`tools/build-with-settings.sh <case>` builds one of them.
