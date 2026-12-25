/**
 * The servers of mail services that let a program sign in with a password, by the end of their
 * addresses. Outlook.com is missing on purpose: it takes no password from a program.
 */
const SERVICES: readonly (readonly [imap: string, smtp: string, ends: readonly string[]])[] = [
  ["imap.gmail.com", "smtp.gmail.com", ["gmail.com", "googlemail.com"]],
  ["imap.mail.me.com", "smtp.mail.me.com", ["icloud.com", "me.com", "mac.com"]],
  ["imap.mail.yahoo.com", "smtp.mail.yahoo.com", ["yahoo.com", "ymail.com"]],
  ["imap.yandex.com", "smtp.yandex.com", ["yandex.com", "yandex.com.tr", "yandex.ru"]],
  ["imap.fastmail.com", "smtp.fastmail.com", ["fastmail.com", "fastmail.fm"]],
];

/** The servers behind a mailbox of a known service; null where only its owner can name them. */
export function mailServers(mailbox: string): { imap: string; smtp: string } | null {
  const end = mailbox.trim().toLowerCase().split("@")[1];
  const service = SERVICES.find(([, , ends]) => end !== undefined && ends.includes(end));
  return service ? { imap: service[0], smtp: service[1] } : null;
}

const escaped = (text: string) =>
  text.replace(/[\\;,]/g, (sign) => `\\${sign}`).replace(/\s+/g, " ");

/** A Bot's address as a contact card, which phones and computers add to their contacts. */
export const mailContact = (name: string, address: string): string =>
  [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:;${escaped(name)};;;`,
    `FN:${escaped(name)}`,
    `EMAIL;TYPE=INTERNET:${escaped(address)}`,
    "END:VCARD",
    "",
  ].join("\r\n");
