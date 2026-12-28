/** Position after the last card shown: its date and id. Opaque to the browser. */
export interface Cursor { at: Date; id: string }

export const encodeCursor = ({ at, id }: Cursor) => Buffer.from(`${at.getTime()}.${id}`).toString("base64url");

/** null for anything that is not a cursor we issued. */
export function decodeCursor(value: string): Cursor | null {
  const match = /^(\d{12,14})\.([0-9a-f-]{36})$/.exec(Buffer.from(value, "base64url").toString());
  return match ? { at: new Date(Number(match[1])), id: match[2] } : null;
}
