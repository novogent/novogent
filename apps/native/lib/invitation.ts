/** The invitation in a pasted link such as `https://novogent.company.com/login?invite=…`. */
export function invitationIn(text: string): string | undefined {
  const link = text.trim();
  if (!URL.canParse(link)) return undefined;
  const token = new URL(link).searchParams.get("invite");
  return token && token.length <= 200 ? token : undefined;
}

/** Invitations of this run of the app by workspace; a token is a way in and is never stored. */
const kept = new Map<string, string>();

export const invitationOf = (id: string): string | undefined => kept.get(id);

export function keepInvitation(id: string, token: string | undefined): void {
  if (token) kept.set(id, token);
  else kept.delete(id);
}
