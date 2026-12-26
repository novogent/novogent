import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { workPlaceValueSchema } from "./work-place.ts";

// What a person's desktop app and the server say to each other about work on that computer (ADR-031).

/** 16 random bytes the desktop app makes for one workspace; they name one of a person's computers. */
export const computerIdSchema = z.string().regex(/^[0-9a-f]{32}$/);

/** The computer a message was sent from: a mark its app gave for this one message (32 random bytes). */
export const sentFromSchema = z.strictObject({
  computer: computerIdSchema,
  mark: z.string().regex(/^[0-9a-f]{64}$/),
});
export type SentFrom = z.infer<typeof sentFromSchema>;

export const openDeviceLinkInput = z.strictObject({
  computer: computerIdSchema,
  os: z.enum(["macos", "windows", "linux"]),
  arch: z.enum(["arm64", "x64"]),
});
export type OpenDeviceLink = z.infer<typeof openDeviceLinkInput>;

const asked = z.string().min(1).max(200);

/** What the server sends on `devices.link`. The rule comes first, and again every 10 s. */
export const deviceMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("rule"),
    value: workPlaceValueSchema,
    /**
     * The Hermes the workspace's own Bots live in, as the SHA-256 of `<computer>:<its ID>`, by which
     * an app sees that the Bots already run where it does. Left out while the server does not know it.
     */
    home: z.string().optional(),
  }),
  /** Whether the app gave this mark, for this Bot and conversation; `topic` null is the main one. */
  z.object({
    type: z.literal("confirm"),
    id: asked,
    mark: z.string(),
    botId: botIdSchema,
    topic: z.string().nullable(),
  }),
  z.object({
    type: z.literal("request"),
    id: asked,
    method: z.enum(["device.authorize", "device.exec", "device.cancel", "device.release"]),
    params: z.record(z.string(), z.unknown()),
    botId: botIdSchema,
    topic: z.string().nullable(),
    /** The SHA-256 of the mark whose turn asks, which a grant is bound to. */
    turn: z.string(),
  }),
  /** The turn of a mark is over, or never came: nothing more is asked for it. */
  z.object({ type: z.literal("over"), turn: z.string() }),
]);
export type DeviceMessage = z.infer<typeof deviceMessageSchema>;

/** The person's switch for a Bot on one of their computers, which only that computer's app says. */
export const botAllowedInput = z.strictObject({
  computer: computerIdSchema,
  botId: botIdSchema,
  allowed: z.boolean(),
});

/** The app's answer to a `confirm` or a `request`; the method decides what `result` must hold. */
export const deviceAnswerInput = z.union([
  z.strictObject({ id: asked, result: z.record(z.string(), z.unknown()) }),
  z.strictObject({
    id: asked,
    error: z.strictObject({ code: z.int(), message: z.string().max(500) }),
  }),
]);
export type DeviceAnswer = z.infer<typeof deviceAnswerInput>;
