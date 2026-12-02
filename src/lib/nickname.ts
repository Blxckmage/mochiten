// The Nickname is a device-local label, not an account. One key is shared by
// the join dialog (which writes it) and the Room repository (which sends it in
// hello), so it survives a reload on the same device. It is only ever used to
// label presence and the Pen holder; it is never consulted for permissions and
// is never associated with a Seat.
export const NICKNAME_STORAGE_KEY = "nickname";

export function readDeviceNickname(): string | undefined {
  return globalThis.localStorage?.getItem(NICKNAME_STORAGE_KEY) ?? undefined;
}
