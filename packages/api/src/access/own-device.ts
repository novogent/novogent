import { ORPCError, type AnyProcedure } from "@orpc/server";

import { o } from "../index";

/**
 * A Bot's refusal for what an owner does on their own device, naming the app's page that has it;
 * `also` is what the Bot can do instead. It has a code of its own because a Bot reads FORBIDDEN as
 * "the person who asked is not an owner".
 */
export const ownDevice = (page: string, also = "") =>
  new ORPCError("NEEDS_OWN_DEVICE", {
    status: 403,
    message:
      "An owner does this on their own device, never a Bot, whoever asked. Ask them to open " +
      `${page} in Novogent and do it there.${also && ` ${also}`}`,
  });

type Refuse = (input: unknown) => ReturnType<typeof ownDevice> | null;
/** What each guard refuses, so a call can be judged without being made. */
const guards = new WeakMap<object, Refuse>();

/**
 * Refuses a Bot's own call and sends the owner to `page`, where `$botId` is the Bot the call names;
 * with `when`, only a call whose input it holds for. The answer to a card a Bot opened with
 * `request_secret` runs with the owner's sign-in and passes.
 */
export function onOwnDevice(
  page: string,
  { also, when = () => true }: { also?: string; when?: (input: unknown) => boolean } = {},
) {
  const refuse: Refuse = (input) => {
    if (!when(input)) return null;
    const botId =
      typeof input === "object" && input !== null ? Reflect.get(input, "botId") : undefined;
    return ownDevice(page.replace("$botId", typeof botId === "string" ? botId : "<bot>"), also);
  };
  const guard = o.middleware(async ({ context, next }, input: unknown) => {
    const refused = context.bot ? refuse(input) : null;
    if (refused) throw refused;
    return next();
  });
  guards.set(guard, refuse);
  return guard;
}

/**
 * The refusal a Bot's call of `procedure` with `input` ends in, for whoever would ask a person to
 * allow that call first; null when no guard of `onOwnDevice` stops it.
 */
export function ownDeviceRefusal(procedure: AnyProcedure, input: unknown): ReturnType<Refuse> {
  for (const each of procedure["~orpc"].middlewares) {
    const refused = guards.get(each)?.(input);
    if (refused) return refused;
  }
  return null;
}
