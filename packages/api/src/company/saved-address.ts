// Hermes keeps a service's credential and the address it is sent to as separate values of one form,
// and says which is a credential but not which is the address.

const ADDRESS =
  /(^|_)(URL|URI|HOST|HOSTNAME|SERVER|HOMESERVER|PROXY|ENDPOINT|DOMAIN|RELAY|ORIGIN)S?$/;
/** Where a platform listens on this server, or is reached from outside: nothing is sent there. */
const LISTENER = /WEBHOOK|HTTP_EVENTS|PUBLIC_URL|^(A2A|LINE|TEAMS)_HOST$/;

/**
 * Whether the setting `key` says where its service's credential is sent, by its name or by the web
 * address it holds. A saved credential belongs to the address it was typed for, so whoever changes
 * the address gives the credential again. A setting that only names a place in the service (a
 * channel) can hold a link too; the caller leaves those out.
 */
export function namesAddress(key: string, value = ""): boolean {
  if (LISTENER.test(key)) return false;
  return ADDRESS.test(key) || /^\s*[a-z][a-z0-9+.-]*:\/\//i.test(value);
}
