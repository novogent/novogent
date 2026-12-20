// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
#pragma once
// Display adapters for the reference firmware. Exactly one board is selected
// by a build flag in platformio.ini. Each block provides:
//   WIDTH, HEIGHT  framebuffer size in pixels (the core draws into this mask)
//   ROUND          true for circular panels (pixels outside the circle stay off)
//   OFFSET_Y       rows above the framebuffer on the panel (Adafruit SPI panels)
//   displayBegin() power, bus and panel initialization; false on failure
//   displayPresent(eyes) sends the 1-bit mask (MSB first, rows padded to bytes)
// Pin numbers come from each manufacturer's documentation and example code, or
// for a few boards from the Arduino_GFX, ESPHome and xiaozhi-esp32 board
// lists; none of these boards has been tested on real hardware yet.
//
// Only the block for your board is compiled. To keep just that one, delete
// the other blocks here and their [env:...] sections in platformio.ini; the
// eyes library itself is the same for every board.

#include <Arduino.h>
#include <NovogentEyes.h>

// Your own settings (README.md, "Your own wiring"), if present next to main.cpp.
#if defined(__has_include)
#if __has_include("eyes_settings.h")
#include "eyes_settings.h"
#endif
#endif

// Eye and panel colours as 0xRRGGBB, drawn in RGB565 on colour panels.
#ifndef EYES_INK_RGB
#define EYES_INK_RGB 0xFFFFFF
#endif
#ifndef EYES_BACKGROUND_RGB
#define EYES_BACKGROUND_RGB 0x000000
#endif
constexpr uint16_t rgb565(uint32_t rgb) {
  return static_cast<uint16_t>(((rgb >> 8) & 0xF800) | ((rgb >> 5) & 0x07E0) | ((rgb >> 3) & 0x001F));
}
constexpr uint16_t INK = rgb565(EYES_INK_RGB), BACKGROUND = rgb565(EYES_BACKGROUND_RGB);

// EYES_TURN turns the picture in quarter turns, for a module mounted turned:
// the eyes stay upright. An odd value swaps the framebuffer's width and
// height on panels that are not square.
#ifndef EYES_TURN
#define EYES_TURN 0
#endif
// EYES_MOUNT_TURN is the same for boards whose screen is fitted turned (set in
// platformio.ini or eyes_settings.h).
#ifndef EYES_MOUNT_TURN
#define EYES_MOUNT_TURN 0
#endif
#define EYES_ALL_TURNS ((EYES_TURN) + (EYES_MOUNT_TURN))
#define EYES_W(w, h) ((EYES_ALL_TURNS & 1) ? (h) : (w))
#define EYES_H(w, h) ((EYES_ALL_TURNS & 1) ? (w) : (h))
#define EYES_ROT(r) (((r) + EYES_ALL_TURNS) & 3)
// The 240 x 240 reference module draws a 240 x 160 strip unless this is 1.
#ifndef EYES_FULL_PANEL
#define EYES_FULL_PANEL 0
#endif

// Pins of a separate display module. The defaults are the reference wiring:
// SPI modules on an ESP32-S3-DevKitC, I2C OLEDs on an ESP32 DevKit. Your own
// wiring sets them in eyes_settings.h; -1 means not connected.
#ifndef EYES_PIN_SCK
#define EYES_PIN_SCK 12
#endif
#ifndef EYES_PIN_MOSI
#define EYES_PIN_MOSI 11
#endif
#ifndef EYES_PIN_CS
#define EYES_PIN_CS 10
#endif
#ifndef EYES_PIN_DC
#define EYES_PIN_DC 9
#endif
#ifndef EYES_PIN_RST
#define EYES_PIN_RST 8
#endif
#ifndef EYES_PIN_BL
#define EYES_PIN_BL -1 // backlight on 3V3
#endif
#ifndef EYES_BL_ON
#define EYES_BL_ON HIGH // LOW for a backlight that lights when its pin is low
#endif
#ifndef EYES_PIN_SDA
#define EYES_PIN_SDA 21
#endif
#ifndef EYES_PIN_SCL
#define EYES_PIN_SCL 22
#endif
#ifndef EYES_I2C_ADDRESS
#define EYES_I2C_ADDRESS 0x3C
#endif
inline void backlightOn(int pin, int level = EYES_BL_ON) {
  if (pin < 0) return;
  pinMode(pin, OUTPUT);
  digitalWrite(pin, level);
}

// Custom hardware (custom-* builds): eyes_settings.h names the driver, and
// with it which block below is compiled.
#define EYES_DRIVER_ST7789 1
#define EYES_DRIVER_ST7735 2
#define EYES_DRIVER_GC9A01 3
#define EYES_DRIVER_ILI9341 4
#define EYES_DRIVER_ST7796 5
#define EYES_DRIVER_ILI9488 6
#define EYES_DRIVER_SSD1306 7
#define EYES_DRIVER_SH1106 8
#if defined(EYES_BOARD_CUSTOM)
#ifndef EYES_CUSTOM_DRIVER
#define EYES_CUSTOM_DRIVER EYES_DRIVER_ST7789
#endif
#if EYES_CUSTOM_DRIVER == EYES_DRIVER_SH1106
#define EYES_BOARD_SH1106
#elif EYES_CUSTOM_DRIVER != EYES_DRIVER_SSD1306
#define EYES_BOARD_CUSTOM_TFT
#endif
#endif

#if defined(EYES_TFT) || defined(EYES_BOARD_GC9A01) || defined(EYES_BOARD_WAVESHARE_ROUND_128) || \
    defined(EYES_BOARD_CYD) || defined(EYES_BOARD_T_DISPLAY) || defined(EYES_BOARD_ST7789) || \
    defined(EYES_BOARD_ST7735) || defined(EYES_BOARD_XIAO_ROUND) || defined(EYES_BOARD_ILI9341) || \
    defined(EYES_BOARD_LCKFB_SZP) || defined(EYES_BOARD_ATK_DNESP32S3) || defined(EYES_BOARD_PICO_LCD) || \
    defined(EYES_BOARD_RP2040_ROUND)
#define EYES_ADAFRUIT_SPITFT
#include <SPI.h>
#endif
#if defined(EYES_BOARD_T_DISPLAY_S3) || defined(EYES_BOARD_ILI9488) || defined(EYES_BOARD_S3_BOX_3) || \
    defined(EYES_BOARD_AMOLED_175) || defined(EYES_BOARD_T_RGB) || defined(EYES_BOARD_GUITION_4848) || \
    defined(EYES_BOARD_ST7796) || defined(EYES_BOARD_SUNTON_3248) || defined(EYES_BOARD_JC3636) || \
    defined(EYES_BOARD_AXS15231B) || defined(EYES_BOARD_T_AMOLED_191) || \
    defined(EYES_BOARD_T_QT) || defined(EYES_BOARD_CUSTOM_TFT)
#define EYES_ARDUINO_GFX
#include <Arduino_GFX_Library.h>
#endif

// ---------------------------------------------------------------------------
#if defined(EYES_TFT)
// Original reference: ST7789 240 x 240 module, 240 x 160 eyes centred.
#include <Adafruit_ST7789.h>
#if defined(EYES_ESP32_S3)
constexpr int TFT_CS = EYES_PIN_CS, TFT_DC = EYES_PIN_DC, TFT_RST = EYES_PIN_RST;
#elif defined(EYES_STM32_NUCLEO)
// NUCLEO-F411RE Arduino header: CS D10 (PB6), DC D9 (PC7), RST D8 (PA9).
constexpr int TFT_CS = D10, TFT_DC = D9, TFT_RST = D8;
#else
constexpr int TFT_CS = 17, TFT_DC = 20, TFT_RST = 21;
#endif
Adafruit_ST7789 display(&SPI, TFT_CS, TFT_DC, TFT_RST);
constexpr uint16_t WIDTH = 240, HEIGHT = EYES_FULL_PANEL ? 240 : 160, OFFSET_Y = EYES_FULL_PANEL ? 0 : 40;
constexpr bool ROUND = false;
bool displayBegin() {
#if defined(EYES_ESP32_S3)
  backlightOn(EYES_PIN_BL);
  SPI.begin(EYES_PIN_SCK, -1, EYES_PIN_MOSI, TFT_CS); // SCK, MISO (unused), MOSI, CS
#else
  // Pico: SCK GP18, MOSI GP19. NUCLEO: SCK D13 (PA5), MOSI D11 (PA7).
  SPI.begin();
#endif
  display.init(240, 240);
  display.setRotation(EYES_ROT(0));
  display.setSPISpeed(24000000);
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_ST7789)
// Generic ST7789 module on an ESP32-S3-DevKitC, same wiring as the original
// reference, and boards with an ST7789 on plain SPI whose pins are set in
// platformio.ini. EYES_PANEL_W / EYES_PANEL_H give the framebuffer; a turned
// build also gives the panel's native size and EYES_ROTATION.
#include <Adafruit_ST7789.h>
#if !defined(EYES_ROTATION)
#define EYES_ROTATION 0
#define EYES_NATIVE_W EYES_PANEL_W
#define EYES_NATIVE_H EYES_PANEL_H
#endif
#ifndef EYES_SPI_MODE
#define EYES_SPI_MODE SPI_MODE0 // SPI_MODE3 when the panel has no CS pin
#endif
#ifndef EYES_SPI_HZ
#define EYES_SPI_HZ 40000000
#endif
Adafruit_ST7789 display(&SPI, EYES_PIN_CS, EYES_PIN_DC, EYES_PIN_RST);
constexpr uint16_t WIDTH = EYES_W(EYES_PANEL_W, EYES_PANEL_H), HEIGHT = EYES_H(EYES_PANEL_W, EYES_PANEL_H), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  backlightOn(EYES_PIN_BL);
  SPI.begin(EYES_PIN_SCK, -1, EYES_PIN_MOSI, EYES_PIN_CS);
  display.init(EYES_NATIVE_W, EYES_NATIVE_H, EYES_SPI_MODE);
  display.setRotation(EYES_ROT(EYES_ROTATION));
  display.setSPISpeed(EYES_SPI_HZ);
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_ST7735)
// Generic ST7735 module on an ESP32-S3-DevKitC, same wiring as the ST7789
// modules. EYES_ST7735_TAB picks Adafruit's init variant: INITR_BLACKTAB for
// 1.8" 128 x 160 boards, INITR_MINI160x80 for 0.96" 80 x 160 strips.
#include <Adafruit_ST7735.h>
#if !defined(EYES_ROTATION)
#define EYES_ROTATION 0
#endif
Adafruit_ST7735 display(&SPI, EYES_PIN_CS, EYES_PIN_DC, EYES_PIN_RST);
constexpr uint16_t WIDTH = EYES_W(EYES_PANEL_W, EYES_PANEL_H), HEIGHT = EYES_H(EYES_PANEL_W, EYES_PANEL_H), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  backlightOn(EYES_PIN_BL);
  SPI.begin(EYES_PIN_SCK, -1, EYES_PIN_MOSI, EYES_PIN_CS);
  display.initR(EYES_ST7735_TAB);
  display.setRotation(EYES_ROT(EYES_ROTATION));
  display.setSPISpeed(27000000);
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_XIAO_ROUND)
// Seeed Round Display for XIAO on a XIAO ESP32S3: GC9A01, CS D1, DC D3,
// backlight D6, SPI on the XIAO's default SCK/MOSI pins (D8/D10).
#include <Adafruit_GC9A01A.h>
Adafruit_GC9A01A display(&SPI, D3, D1, -1);
constexpr uint16_t WIDTH = EYES_W(240, 240), HEIGHT = EYES_H(240, 240), OFFSET_Y = 0;
constexpr bool ROUND = true;
bool displayBegin() {
  pinMode(D6, OUTPUT); digitalWrite(D6, HIGH);
  SPI.begin();
  display.begin(40000000);
  display.setRotation(EYES_ROT(0));
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_GC9A01)
// Generic GC9A01 1.28" round module on an ESP32-S3-DevKitC, and boards with a
// GC9A01 on plain SPI whose pins are set in platformio.ini.
#include <Adafruit_GC9A01A.h>
#ifndef EYES_ROTATION
#define EYES_ROTATION 0
#endif
Adafruit_GC9A01A display(&SPI, EYES_PIN_DC, EYES_PIN_CS, EYES_PIN_RST);
constexpr uint16_t WIDTH = EYES_W(240, 240), HEIGHT = EYES_H(240, 240), OFFSET_Y = 0;
constexpr bool ROUND = true;
bool displayBegin() {
  backlightOn(EYES_PIN_BL);
  SPI.begin(EYES_PIN_SCK, -1, EYES_PIN_MOSI, EYES_PIN_CS);
  display.begin(40000000);
  display.setRotation(EYES_ROT(EYES_ROTATION));
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_WAVESHARE_ROUND_128)
// Waveshare ESP32-S3-Touch-LCD-1.28: GC9A01 on the board's own SPI pins.
#include <Adafruit_GC9A01A.h>
constexpr int TFT_SCK = 10, TFT_MOSI = 11, TFT_MISO = 12, TFT_CS = 9, TFT_DC = 8, TFT_RST = 14, TFT_BL = 2;
Adafruit_GC9A01A display(&SPI, TFT_DC, TFT_CS, TFT_RST);
constexpr uint16_t WIDTH = EYES_W(240, 240), HEIGHT = EYES_H(240, 240), OFFSET_Y = 0;
constexpr bool ROUND = true;
bool displayBegin() {
  pinMode(TFT_BL, OUTPUT); digitalWrite(TFT_BL, HIGH);
  SPI.begin(TFT_SCK, TFT_MISO, TFT_MOSI, TFT_CS);
  display.begin(40000000);
  display.setRotation(EYES_ROT(0));
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_CYD)
// ESP32-2432S028 "Cheap Yellow Display": ILI9341 on HSPI, reset tied to EN.
#include <Adafruit_ILI9341.h>
constexpr int TFT_SCK = 14, TFT_MISO = 12, TFT_MOSI = 13, TFT_CS = 15, TFT_DC = 2, TFT_BL = 21;
SPIClass hspi(HSPI);
Adafruit_ILI9341 display(&hspi, TFT_DC, TFT_CS, -1);
constexpr uint16_t WIDTH = EYES_W(320, 240), HEIGHT = EYES_H(320, 240), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  pinMode(TFT_BL, OUTPUT); digitalWrite(TFT_BL, HIGH);
  hspi.begin(TFT_SCK, TFT_MISO, TFT_MOSI, TFT_CS);
  display.begin(40000000);
  display.setRotation(EYES_ROT(1)); // landscape, 320 x 240
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_T_DISPLAY)
// LilyGO T-Display (ESP32): ST7789 1.14" 135 x 240, used landscape.
#include <Adafruit_ST7789.h>
constexpr int TFT_SCK = 18, TFT_MOSI = 19, TFT_CS = 5, TFT_DC = 16, TFT_RST = 23, TFT_BL = 4;
Adafruit_ST7789 display(&SPI, TFT_CS, TFT_DC, TFT_RST);
constexpr uint16_t WIDTH = EYES_W(240, 135), HEIGHT = EYES_H(240, 135), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  pinMode(TFT_BL, OUTPUT); digitalWrite(TFT_BL, HIGH);
  SPI.begin(TFT_SCK, -1, TFT_MOSI, TFT_CS);
  display.init(135, 240);
  display.setRotation(EYES_ROT(1)); // landscape, 240 x 135
  display.setSPISpeed(40000000);
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_T_DISPLAY_S3)
// LilyGO T-Display-S3: ST7789 170 x 320 on an 8-bit parallel bus, used landscape.
constexpr int EYES_LCD_POWER = 15, EYES_LCD_BL = 38;
Arduino_DataBus* bus = new Arduino_ESP32PAR8Q(7 /* DC */, 6 /* CS */, 8 /* WR */, 9 /* RD */,
    39, 40, 41, 42, 45, 46, 47, 48 /* D0-D7 */);
Arduino_GFX* display = new Arduino_ST7789(bus, 5 /* RST */, EYES_ROT(1) /* landscape */, true /* IPS */,
    170, 320, 35, 0, 35, 0 /* column/row offsets */);
constexpr uint16_t WIDTH = EYES_W(320, 170), HEIGHT = EYES_H(320, 170), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  pinMode(EYES_LCD_POWER, OUTPUT); digitalWrite(EYES_LCD_POWER, HIGH);
  pinMode(EYES_LCD_BL, OUTPUT); digitalWrite(EYES_LCD_BL, HIGH);
  if (!display->begin()) return false;
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_ILI9488)
// Generic 3.5" ILI9488 480 x 320 SPI module on an ESP32-S3-DevKitC (same
// wiring as the ST7789 modules). Over SPI the ILI9488 takes 18-bit colour.
Arduino_DataBus* bus = new Arduino_ESP32SPI(EYES_PIN_DC, EYES_PIN_CS, EYES_PIN_SCK, EYES_PIN_MOSI, GFX_NOT_DEFINED /* MISO */);
Arduino_GFX* display = new Arduino_ILI9488_18bit(bus, EYES_PIN_RST, EYES_ROT(1) /* landscape */, false /* IPS */);
constexpr uint16_t WIDTH = EYES_W(480, 320), HEIGHT = EYES_H(480, 320), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  backlightOn(EYES_PIN_BL);
  if (!display->begin()) return false;
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_S3_BOX_3)
// Espressif ESP32-S3-BOX-3: ILI9342C 320 x 240 (pins from esp-bsp).
constexpr int BOX_BL = 47, BOX_RST = 48;
Arduino_DataBus* bus = new Arduino_ESP32SPI(4 /* DC */, 5 /* CS */, 7 /* SCK */, 6 /* MOSI */, GFX_NOT_DEFINED /* MISO */);
Arduino_GFX* display = new Arduino_ILI9342(bus, GFX_NOT_DEFINED /* RST */, EYES_ROT(0) /* rotation */);
constexpr uint16_t WIDTH = EYES_W(320, 240), HEIGHT = EYES_H(320, 240), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  // Reset is active high on this board (esp-bsp), so Arduino_GFX, which leaves
  // the pin high, would hold the panel in reset.
  pinMode(BOX_RST, OUTPUT);
  digitalWrite(BOX_RST, HIGH); delay(10);
  digitalWrite(BOX_RST, LOW); delay(120);
  pinMode(BOX_BL, OUTPUT); digitalWrite(BOX_BL, HIGH);
  if (!display->begin()) return false;
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_AMOLED_175)
// Waveshare ESP32-S3-Touch-AMOLED-1.75: CO5300 466 x 466 on quad SPI. Pins
// from the ESPHome device page, column offset from Waveshare's examples.
Arduino_DataBus* bus = new Arduino_ESP32QSPI(12 /* CS */, 38 /* SCK */, 4 /* D0 */, 5 /* D1 */, 6 /* D2 */, 7 /* D3 */);
Arduino_GFX* display = new Arduino_CO5300(bus, 39 /* RST */, EYES_ROT(0) /* rotation */, false /* IPS */, 466, 466,
    6 /* column offset */, 0, 0, 0);
constexpr uint16_t WIDTH = EYES_W(466, 466), HEIGHT = EYES_H(466, 466), OFFSET_Y = 0;
constexpr bool ROUND = true;
bool displayBegin() {
  if (!display->begin()) return false;
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_T_RGB)
// LilyGO T-RGB 2.1" round: ST7701S 480 x 480 RGB panel, initialised over an
// XL9535 I/O expander. Configuration from Arduino_GFX's LILYGO_T_RGB device.
#include <Wire.h>
constexpr int TRGB_BL = 46;
Arduino_DataBus* bus = new Arduino_XL9535SWSPI(8 /* SDA */, 48 /* SCL */, 2 /* XL PWD */, 3 /* XL CS */, 5 /* XL SCK */, 4 /* XL MOSI */);
Arduino_ESP32RGBPanel* rgbpanel = new Arduino_ESP32RGBPanel(
    45 /* DE */, 41 /* VSYNC */, 47 /* HSYNC */, 42 /* PCLK */,
    21, 18, 17, 16, 15 /* R0-R4 */, 14, 13, 12, 11, 10, 9 /* G0-G5 */, 7, 6, 5, 3, 2 /* B0-B4 */,
    1, 50, 1, 30 /* hsync polarity, front porch, pulse, back porch */,
    1, 20, 1, 30 /* vsync polarity, front porch, pulse, back porch */, 1 /* pclk_active_neg */);
Arduino_GFX* display = new Arduino_RGB_Display(480, 480, rgbpanel, EYES_ROT(0) /* rotation */, true /* auto flush */,
    bus, GFX_NOT_DEFINED /* RST */, st7701_type4_init_operations, sizeof(st7701_type4_init_operations));
constexpr uint16_t WIDTH = EYES_W(480, 480), HEIGHT = EYES_H(480, 480), OFFSET_Y = 0;
constexpr bool ROUND = true;
bool displayBegin() {
  Wire.begin(8, 48, 800000L);
  if (!display->begin()) return false;
  pinMode(TRGB_BL, OUTPUT); digitalWrite(TRGB_BL, HIGH);
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_GUITION_4848)
// Guition ESP32-4848S040 4" 86-box panel: ST7701S 480 x 480 RGB panel,
// initialised over software SPI. Configuration from Arduino_GFX's
// ESP32_4848S040_86BOX_GUITION device.
constexpr int GUITION_BL = 38;
Arduino_DataBus* bus = new Arduino_SWSPI(GFX_NOT_DEFINED /* DC */, 39 /* CS */, 48 /* SCK */, 47 /* MOSI */, GFX_NOT_DEFINED /* MISO */);
Arduino_ESP32RGBPanel* rgbpanel = new Arduino_ESP32RGBPanel(
    18 /* DE */, 17 /* VSYNC */, 16 /* HSYNC */, 21 /* PCLK */,
    11, 12, 13, 14, 0 /* R0-R4 */, 8, 20, 3, 46, 9, 10 /* G0-G5 */, 4, 5, 6, 7, 15 /* B0-B4 */,
    1, 10, 8, 50 /* hsync polarity, front porch, pulse, back porch */,
    1, 10, 8, 20 /* vsync polarity, front porch, pulse, back porch */);
Arduino_GFX* display = new Arduino_RGB_Display(480, 480, rgbpanel, EYES_ROT(1) /* rotation */, true /* auto flush */,
    bus, GFX_NOT_DEFINED /* RST */, st7701_type9_init_operations, sizeof(st7701_type9_init_operations));
constexpr uint16_t WIDTH = EYES_W(480, 480), HEIGHT = EYES_H(480, 480), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  if (!display->begin()) return false;
  pinMode(GUITION_BL, OUTPUT); digitalWrite(GUITION_BL, HIGH);
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_ILI9341)
// Generic ILI9341 2.4" / 2.8" 240 x 320 SPI module on an ESP32-S3-DevKitC,
// same wiring as the ST7789 modules, used landscape.
#include <Adafruit_ILI9341.h>
Adafruit_ILI9341 display(&SPI, EYES_PIN_DC, EYES_PIN_CS, EYES_PIN_RST);
constexpr uint16_t WIDTH = EYES_W(320, 240), HEIGHT = EYES_H(320, 240), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  backlightOn(EYES_PIN_BL);
  SPI.begin(EYES_PIN_SCK, -1, EYES_PIN_MOSI, EYES_PIN_CS);
  display.begin(40000000);
  display.setRotation(EYES_ROT(1)); // landscape, 320 x 240
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_LCKFB_SZP)
// 立创·实战派 ESP32-S3 (LCSC szpi-esp32s3): ST7789 2.0" 320 x 240 IPS on SPI
// (SCK 41, MOSI 40, DC 39). The panel's CS is pin 0 of a PCA9557 I/O
// expander (I2C SDA 1, SCL 2, address 0x19), so it is held low and the bus
// runs in SPI mode 2 as in the LCKFB examples. Backlight GPIO 42, lit when low.
#include <Adafruit_ST7789.h>
#include <Wire.h>
Adafruit_ST7789 display(&SPI, -1 /* CS on the expander */, 39 /* DC */, -1 /* RST */);
constexpr uint16_t WIDTH = EYES_W(320, 240), HEIGHT = EYES_H(320, 240), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  Wire.begin(1, 2);
  Wire.beginTransmission(0x19); Wire.write(0x01); Wire.write(0x00); // outputs low: LCD CS on, amplifier off
  if (Wire.endTransmission() != 0) return false;
  Wire.beginTransmission(0x19); Wire.write(0x03); Wire.write(0xF8); // pins 0-2 are outputs
  if (Wire.endTransmission() != 0) return false;
  backlightOn(42, LOW);
  SPI.begin(41, -1, 40, -1);
  display.init(240, 320, SPI_MODE2);
  display.setRotation(EYES_ROT(3)); // landscape, as the LCKFB and xiaozhi firmware
  display.setSPISpeed(40000000);
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_ATK_DNESP32S3)
// ALIENTEK (正点原子) DNESP32S3 with its SPI LCD: ST7789 320 x 240 on SPI
// (SCK 12, MOSI 11, DC 40, CS 21). The backlight is pin 8 of an XL9555 I/O
// expander (I2C SDA 41, SCL 42, address 0x20). Setup from the xiaozhi-esp32
// board file for this board.
#include <Adafruit_ST7789.h>
#include <Wire.h>
Adafruit_ST7789 display(&SPI, 21 /* CS */, 40 /* DC */, -1 /* RST */);
constexpr uint16_t WIDTH = EYES_W(320, 240), HEIGHT = EYES_H(320, 240), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool xl9555Write(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(0x20); Wire.write(reg); Wire.write(value);
  return Wire.endTransmission() == 0;
}
bool displayBegin() {
  Wire.begin(41, 42);
  // Directions as in the vendor setup; then backlight (P1.0) on, speaker (P0.2) off.
  if (!xl9555Write(0x06, 0x03) || !xl9555Write(0x07, 0xF0)) return false;
  xl9555Write(0x02, 0xFB);
  xl9555Write(0x03, 0xFF);
  SPI.begin(12, -1, 11, 21);
  display.init(240, 320);
  display.setRotation(EYES_ROT(3)); // landscape, as the xiaozhi firmware
  display.setSPISpeed(40000000);
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_PICO_LCD)
// Waveshare Pico-LCD-1.3 (240 x 240) or Pico-LCD-1.14 (240 x 135, used
// landscape) plugged onto a Raspberry Pi Pico: ST7789 on SPI1 (CLK GP10,
// DIN GP11, CS GP9, DC GP8, RST GP12, backlight GP13).
#include <Adafruit_ST7789.h>
arduino::MbedSPI lcdSpi(NC, p11 /* DIN */, p10 /* CLK */);
Adafruit_ST7789 display(&lcdSpi, 9 /* CS */, 8 /* DC */, 12 /* RST */);
constexpr uint16_t WIDTH = EYES_W(EYES_PANEL_W, EYES_PANEL_H), HEIGHT = EYES_H(EYES_PANEL_W, EYES_PANEL_H), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  backlightOn(13);
  display.init(EYES_PANEL_W == EYES_PANEL_H ? 240 : 135, 240);
  display.setRotation(EYES_ROT(3)); // as Waveshare's horizontal scan
  display.setSPISpeed(40000000);
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_RP2040_ROUND)
// Waveshare RP2040-LCD-1.28: GC9A01 round on SPI1 (SCK GP10, MOSI GP11,
// CS GP9, DC GP8, RST GP12, backlight GP25). Pins from Arduino_GFX's
// WAVESHARE_RP2040_LCD_1_28 device and the Waveshare wiki.
#include <Adafruit_GC9A01A.h>
arduino::MbedSPI lcdSpi(NC, p11 /* MOSI */, p10 /* SCK */);
Adafruit_GC9A01A display(&lcdSpi, 8 /* DC */, 9 /* CS */, 12 /* RST */);
constexpr uint16_t WIDTH = EYES_W(240, 240), HEIGHT = EYES_H(240, 240), OFFSET_Y = 0;
constexpr bool ROUND = true;
bool displayBegin() {
  backlightOn(25);
  display.begin(40000000);
  display.setRotation(EYES_ROT(0));
  display.fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_ST7796)
// Generic ST7796S 3.5" / 4.0" 320 x 480 SPI module on an ESP32-S3-DevKitC,
// same wiring as the ST7789 modules, used landscape.
Arduino_DataBus* bus = new Arduino_ESP32SPI(EYES_PIN_DC, EYES_PIN_CS, EYES_PIN_SCK, EYES_PIN_MOSI, GFX_NOT_DEFINED /* MISO */);
Arduino_GFX* display = new Arduino_ST7796(bus, EYES_PIN_RST, EYES_ROT(1) /* landscape */, false /* IPS */);
constexpr uint16_t WIDTH = EYES_W(480, 320), HEIGHT = EYES_H(480, 320), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  backlightOn(EYES_PIN_BL);
  if (!display->begin(40000000)) return false;
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_SUNTON_3248)
// Sunton ESP32-3248S035 3.5" (classic ESP32): ST7796 320 x 480 on VSPI,
// used landscape. Configuration from Arduino_GFX's ESP32_3248S035 device.
Arduino_DataBus* bus = new Arduino_ESP32SPI(2 /* DC */, 15 /* CS */, 14 /* SCK */, 13 /* MOSI */, 12 /* MISO */, VSPI);
Arduino_GFX* display = new Arduino_ST7796(bus, GFX_NOT_DEFINED /* RST */, EYES_ROT(1) /* landscape */);
constexpr uint16_t WIDTH = EYES_W(480, 320), HEIGHT = EYES_H(480, 320), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  if (!display->begin()) return false;
  backlightOn(27);
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_JC3636)
// Guition JC3636W518 1.8" round: ST77916 360 x 360 on quad SPI. Configuration
// from Arduino_GFX's JC3636W518 device.
Arduino_DataBus* bus = new Arduino_ESP32QSPI(10 /* CS */, 9 /* SCK */, 11 /* D0 */, 12 /* D1 */, 13 /* D2 */, 14 /* D3 */);
Arduino_GFX* display = new Arduino_ST77916(bus, 47 /* RST */, EYES_ROT(0), true /* IPS */, 360, 360);
constexpr uint16_t WIDTH = EYES_W(360, 360), HEIGHT = EYES_H(360, 360), OFFSET_Y = 0;
constexpr bool ROUND = true;
bool displayBegin() {
  if (!display->begin()) return false;
  backlightOn(15);
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_AXS15231B)
// AXS15231B on quad SPI: Guition JC3248W535 3.5" 320 x 480 or LilyGO
// T-Display-S3-Long 180 x 640, both used landscape. The panel takes whole
// frames, so the picture goes through a canvas in PSRAM. Configurations from
// Arduino_GFX's JC3248W535 and LILYGO_T_Display_S3_LONG devices.
#if defined(EYES_JC3248W535)
constexpr int16_t NATIVE_W = 320, NATIVE_H = 480;
constexpr int AXS_BL = 1;
Arduino_DataBus* bus = new Arduino_ESP32QSPI(45 /* CS */, 47 /* SCK */, 21 /* D0 */, 48 /* D1 */, 40 /* D2 */, 39 /* D3 */);
Arduino_GFX* panel = new Arduino_AXS15231B(bus, GFX_NOT_DEFINED /* RST */, 0, false /* IPS */, NATIVE_W, NATIVE_H);
#else
// 640 px is wider than the eyes go (512), so they are drawn at half size and
// every pixel is sent as 2 x 2.
#define EYES_PIXEL_SCALE 2
constexpr int16_t NATIVE_W = 180, NATIVE_H = 640;
constexpr int AXS_BL = 1;
Arduino_DataBus* bus = new Arduino_ESP32QSPI(12 /* CS */, 17 /* SCK */, 13 /* D0 */, 18 /* D1 */, 21 /* D2 */, 14 /* D3 */);
Arduino_GFX* panel = new Arduino_AXS15231B(bus, 47 /* RST */, 0, false /* IPS */, NATIVE_W, NATIVE_H);
#endif
#ifndef EYES_PIXEL_SCALE
#define EYES_PIXEL_SCALE 1
#endif
Arduino_Canvas* display = new Arduino_Canvas(NATIVE_W, NATIVE_H, panel, 0, 0, 0);
constexpr uint16_t WIDTH = EYES_W(NATIVE_H, NATIVE_W) / EYES_PIXEL_SCALE, HEIGHT = EYES_H(NATIVE_H, NATIVE_W) / EYES_PIXEL_SCALE, OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  if (!display->begin()) return false;
  display->setRotation(EYES_ROT(1)); // landscape
  backlightOn(AXS_BL);
  display->fillScreen(BACKGROUND);
  display->flush();
  return true;
}
#define EYES_CANVAS

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_T_AMOLED_191)
// LilyGO T-Display-S3 AMOLED 1.91": RM67162 240 x 536 on quad SPI, used
// landscape. Configuration from Arduino_GFX's LILYGO_T_Display_S3_AMOLED device.
// 536 px is wider than the eyes go (512): they are drawn at half size and
// every pixel is sent as 2 x 2.
#define EYES_PIXEL_SCALE 2
Arduino_DataBus* bus = new Arduino_ESP32QSPI(6 /* CS */, 47 /* SCK */, 18 /* D0 */, 7 /* D1 */, 48 /* D2 */, 5 /* D3 */);
Arduino_GFX* display = new Arduino_RM67162(bus, 17 /* RST */, EYES_ROT(1) /* landscape */);
constexpr uint16_t WIDTH = EYES_W(536, 240) / 2, HEIGHT = EYES_H(536, 240) / 2, OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  if (!display->begin()) return false;
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_T_QT)
// LilyGO T-QT Pro: GC9107 0.85" 128 x 128 on SPI, backlight GPIO 10 lit when
// low. Configuration from Arduino_GFX's LILYGO_T_QT device.
Arduino_DataBus* bus = new Arduino_ESP32SPI(6 /* DC */, 5 /* CS */, 3 /* SCK */, 2 /* MOSI */, GFX_NOT_DEFINED /* MISO */);
Arduino_GFX* display = new Arduino_GC9107(bus, 1 /* RST */, EYES_ROT(0), true /* IPS */);
constexpr uint16_t WIDTH = EYES_W(128, 128), HEIGHT = EYES_H(128, 128), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
  backlightOn(10, LOW);
  if (!display->begin()) return false;
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_CUSTOM_TFT)
// Your own colour screen: driver, size, rotation and pins come from eyes_settings.h. Without
// that file this builds the reference ST7789 240 x 240 wiring.
#ifndef EYES_PANEL_W
#define EYES_PANEL_W 240 // panel size in its own (portrait) orientation
#endif
#ifndef EYES_PANEL_H
#define EYES_PANEL_H 240
#endif
#ifndef EYES_ROTATION
#define EYES_ROTATION 0 // 1 or 3 for landscape
#endif
#ifndef EYES_COL_OFFSET
#define EYES_COL_OFFSET 0
#endif
#ifndef EYES_ROW_OFFSET
#define EYES_ROW_OFFSET 0
#endif
#ifndef EYES_PANEL_IPS
#define EYES_PANEL_IPS 1 // 0 if the colours come out inverted
#endif
#ifndef EYES_SPI_HZ
#define EYES_SPI_HZ 40000000
#endif
Arduino_DataBus* bus = new Arduino_ESP32SPI(EYES_PIN_DC, EYES_PIN_CS, EYES_PIN_SCK, EYES_PIN_MOSI, GFX_NOT_DEFINED /* MISO */);
#if EYES_CUSTOM_DRIVER == EYES_DRIVER_ST7789
Arduino_GFX* display = new Arduino_ST7789(bus, EYES_PIN_RST, EYES_ROT(EYES_ROTATION), EYES_PANEL_IPS, EYES_PANEL_W, EYES_PANEL_H,
    EYES_COL_OFFSET, EYES_ROW_OFFSET, EYES_COL_OFFSET, EYES_ROW_OFFSET);
#elif EYES_CUSTOM_DRIVER == EYES_DRIVER_ST7735
Arduino_GFX* display = new Arduino_ST7735(bus, EYES_PIN_RST, EYES_ROT(EYES_ROTATION), EYES_PANEL_IPS, EYES_PANEL_W, EYES_PANEL_H,
    EYES_COL_OFFSET, EYES_ROW_OFFSET, EYES_COL_OFFSET, EYES_ROW_OFFSET);
#elif EYES_CUSTOM_DRIVER == EYES_DRIVER_GC9A01
Arduino_GFX* display = new Arduino_GC9A01(bus, EYES_PIN_RST, EYES_ROT(EYES_ROTATION), EYES_PANEL_IPS, EYES_PANEL_W, EYES_PANEL_H,
    EYES_COL_OFFSET, EYES_ROW_OFFSET, EYES_COL_OFFSET, EYES_ROW_OFFSET);
#elif EYES_CUSTOM_DRIVER == EYES_DRIVER_ILI9341
Arduino_GFX* display = new Arduino_ILI9341(bus, EYES_PIN_RST, EYES_ROT(EYES_ROTATION), EYES_PANEL_IPS);
#elif EYES_CUSTOM_DRIVER == EYES_DRIVER_ST7796
Arduino_GFX* display = new Arduino_ST7796(bus, EYES_PIN_RST, EYES_ROT(EYES_ROTATION), EYES_PANEL_IPS, EYES_PANEL_W, EYES_PANEL_H,
    EYES_COL_OFFSET, EYES_ROW_OFFSET, EYES_COL_OFFSET, EYES_ROW_OFFSET);
#elif EYES_CUSTOM_DRIVER == EYES_DRIVER_ILI9488
Arduino_GFX* display = new Arduino_ILI9488_18bit(bus, EYES_PIN_RST, EYES_ROT(EYES_ROTATION), EYES_PANEL_IPS);
#else
#error "EYES_CUSTOM_DRIVER: use EYES_DRIVER_ST7789, _ST7735, _GC9A01, _ILI9341, _ST7796 or _ILI9488"
#endif
constexpr bool TURNED = ((EYES_ROTATION) + EYES_ALL_TURNS) & 1;
constexpr uint16_t WIDTH = TURNED ? EYES_PANEL_H : EYES_PANEL_W, HEIGHT = TURNED ? EYES_PANEL_W : EYES_PANEL_H, OFFSET_Y = 0;
#if defined(EYES_PANEL_ROUND)
constexpr bool ROUND = true;
#else
constexpr bool ROUND = false;
#endif
bool displayBegin() {
  backlightOn(EYES_PIN_BL);
  if (!display->begin(EYES_SPI_HZ)) return false;
  display->fillScreen(BACKGROUND);
  return true;
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_M5)
// M5Stack boards through M5Unified, which knows each board's pins. The build
// flag gives the framebuffer size; the display is turned to match it.
#include <M5Unified.h>
constexpr uint16_t WIDTH = EYES_W(EYES_PANEL_W, EYES_PANEL_H), HEIGHT = EYES_H(EYES_PANEL_W, EYES_PANEL_H), OFFSET_Y = 0;
#if defined(EYES_PANEL_ROUND)
constexpr bool ROUND = true;
#else
constexpr bool ROUND = false;
#endif
bool displayBegin() {
  M5.begin();
  M5.Display.setRotation(EYES_ROT(M5.Display.getRotation()));
  if (M5.Display.width() != WIDTH) M5.Display.setRotation(M5.Display.getRotation() ^ 1);
  if (M5.Display.width() != WIDTH || M5.Display.height() != HEIGHT) return false;
  M5.Display.fillScreen(BACKGROUND);
  return true;
}
void displayPresent(const novogent::Eyes& eyes) {
  M5.Display.drawBitmap(0, 0, eyes.data(), WIDTH, HEIGHT, INK, BACKGROUND);
}

// ---------------------------------------------------------------------------
#elif defined(EYES_BOARD_SH1106)
// SH1106 1.3" 128 x 64 OLED on I2C (ESP32 default pins 21/22).
#include <Wire.h>
#include <Adafruit_SH110X.h>
Adafruit_SH1106G display(128, 64, &Wire, -1);
constexpr uint16_t WIDTH = EYES_W(128, 64), HEIGHT = EYES_H(128, 64), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
#if defined(ARDUINO_ARCH_MBED)
  Wire.begin(); // Pico: SDA GP4, SCL GP5
#else
  Wire.begin(EYES_PIN_SDA, EYES_PIN_SCL);
#endif
  if (!display.begin(EYES_I2C_ADDRESS, true)) return false;
  display.setRotation(EYES_ROT(0));
  Wire.setClock(400000);
  return true;
}
void displayPresent(const novogent::Eyes& eyes) {
  display.clearDisplay();
  display.drawBitmap(0, 0, eyes.data(), WIDTH, HEIGHT, SH110X_WHITE);
  display.display();
}

// ---------------------------------------------------------------------------
#else
// SSD1306 OLED on I2C (ESP32 pins 21/22 unless set otherwise; Black Pill PB7
// SDA, PB6 SCL; Pico GP4 SDA, GP5 SCL). EYES_PANEL_H selects the
// 0.96" 128 x 64 (default, original reference) or the 0.91" 128 x 32 panel.
#include <Wire.h>
#include <Adafruit_SSD1306.h>
#if !defined(EYES_PANEL_H)
#define EYES_PANEL_H 64
#endif
Adafruit_SSD1306 display(128, EYES_PANEL_H, &Wire, -1);
constexpr uint16_t WIDTH = EYES_W(128, EYES_PANEL_H), HEIGHT = EYES_H(128, EYES_PANEL_H), OFFSET_Y = 0;
constexpr bool ROUND = false;
bool displayBegin() {
#if defined(EYES_STM32_BLACKPILL)
  Wire.setSDA(PB7); Wire.setSCL(PB6); // Black Pill I2C1
  Wire.begin();
#elif defined(ARDUINO_ARCH_MBED)
  Wire.begin(); // Pico: SDA GP4, SCL GP5
#else
  Wire.begin(EYES_PIN_SDA, EYES_PIN_SCL);
#endif
  if (!display.begin(SSD1306_SWITCHCAPVCC, EYES_I2C_ADDRESS)) return false;
  display.setRotation(EYES_ROT(0));
  Wire.setClock(400000);
  return true;
}
void displayPresent(const novogent::Eyes& eyes) {
  display.clearDisplay();
  display.drawBitmap(0, 0, eyes.data(), WIDTH, HEIGHT, SSD1306_WHITE);
  display.display();
}
#endif

#if defined(EYES_ARDUINO_GFX)
// Stream RGB565 rows through Arduino_GFX, one at a time (into the canvas, then
// out in one go, on panels that take whole frames). The CO5300 and RM67162
// only take windows that start on an even row and span an even number of them.
// EYES_PIXEL_SCALE 2 sends every framebuffer pixel as 2 x 2 panel pixels.
#if defined(EYES_BOARD_AMOLED_175) || defined(EYES_BOARD_T_AMOLED_191)
constexpr uint16_t ROW_STEP = 2;
#else
constexpr uint16_t ROW_STEP = 1;
#endif
#ifndef EYES_PIXEL_SCALE
#define EYES_PIXEL_SCALE 1
#endif
constexpr uint16_t PANEL_W = WIDTH * EYES_PIXEL_SCALE, PANEL_H = HEIGHT * EYES_PIXEL_SCALE;
uint16_t rowPixels[PANEL_W * ROW_STEP];
void displayPresent(const novogent::Eyes& eyes) {
  for (uint16_t y = 0; y < PANEL_H; y += ROW_STEP) {
    for (uint16_t row = 0; row < ROW_STEP; ++row) {
      const uint8_t* source = eyes.data() + ((y + row) / EYES_PIXEL_SCALE) * eyes.stride();
      uint16_t* target = rowPixels + row * PANEL_W;
      for (uint16_t x = 0; x < PANEL_W; ++x) {
        const uint16_t sx = x / EYES_PIXEL_SCALE;
        target[x] = source[sx >> 3] & (0x80u >> (sx & 7)) ? INK : BACKGROUND;
      }
    }
    display->draw16bitRGBBitmap(0, y, rowPixels, PANEL_W, ROW_STEP);
  }
#if defined(EYES_CANVAS)
  display->flush();
#endif
}
#endif

#if defined(EYES_ADAFRUIT_SPITFT)
// Stream one RGB565 row at a time: no full-screen 16-bit framebuffer needed.
uint16_t rowPixels[WIDTH];
void displayPresent(const novogent::Eyes& eyes) {
  display.startWrite();
  display.setAddrWindow(0, OFFSET_Y, WIDTH, HEIGHT);
  for (uint16_t y = 0; y < HEIGHT; ++y) {
    const uint8_t* source = eyes.data() + y * eyes.stride();
    for (uint16_t x = 0; x < WIDTH; ++x) {
      rowPixels[x] = source[x >> 3] & (0x80u >> (x & 7)) ? INK : BACKGROUND;
    }
    display.writePixels(rowPixels, WIDTH, true);
  }
  display.endWrite();
}
#endif
