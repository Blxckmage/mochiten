# #19: Stored nickname + seat (required nickname, no post-create change)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The device remembers its required Nickname and chosen Seat across reloads, leaves, and rejoins — no "Phone N" fallback, and a Nickname cannot change after a Room is created.

**Architecture:** Three layers of storage, each doing one job:
1. `localStorage` + `useLocalStorage` hook — the durable device store for Nickname and Seat.
2. `useLocalStorage` hook reads at render time (this is how `NewCompassDialog`/`JoinRoomDialog` already pick up a saved label), so a reload re-shows the same Nickname and Seat.
3. `Remote` room server — the seat + nickname state for the shared Room; **Seat is server-authoritative** and is delivered on join/leave, so a rejoin lands on the same seat.

Where a file or key is absent, this plan says so explicitly and uses `n/a`.

**Spec:** GitHub issue #19 (pin=link+section, authority=wins):

- Nickname field appears on join dialog, required, must be non-blank.
- Selected seat stored per device in localStorage.
- On rejoin, device lands on the same seat and shows same nickname.
- Nickname cannot be changed after room created.

**Global Constraints**

- Nickname is a device-local label: required, stored per device, immutable after room creation. It is not an account, not a Seat, and never carries a permission (GLOSSARY.md, `Nickname`).
- A Seat is one of three (sanma) or four (yonma) player positions, each with a wind and a score (GLOSSARY.md, `Seat`).
- Nickname cannot change after room creation.
- `useLocalStorage` is the established pattern for device-local durable values (`src/hooks/useLocalStorage.ts`).
- Tests: `vitest run` and `npm run build` must stay green after each change.
- UI copy in `public/locales/en/translation.json` (and `ja`/`weeb`) lives beside the app; strings are referenced by i18n key, not hardcoded.

**Review Focus**

- A device with no saved Nickname still joins with a fallback (it must not be blank).
- A device that saved a Nickname before #19 joins and never loses it.
- A Nickname typed in one dialog does not leak into the other dialog's form.
- Seat value from localStorage is a single `string` (written by the app itself); no object shape is assumed beyond what the app has already stored — unknown shapes are ignored, not treated as a seat.

## Task 1: Store the chosen seat in localStorage

**Files:**
- Create: `src/lib/seat.ts`
- Test: `src/lib/seat.test.ts`

**Interfaces:**
- Produces: `readDeviceSeat(): string | null` and `writeDeviceSeat(seat: string | null): void` — the single persisted-key interface for the chosen seat. Both dialogs consume these; no other module should read or write the seat key directly.

**Steps:**
- [ ] **Step 1: Write the failing test**
  - File: `src/lib/seat.test.ts`
  - Code:
    ```ts
    import { describe, expect, it, vi } from "vitest";
    import { readDeviceSeat, writeDeviceSeat } from "./seat";

    describe("readDeviceSeat / writeDeviceSeat", () => {
      it("writes a seat and reads it back", () => {
        const setItem = vi.fn();
        const getItem = vi.fn(() => "2");
        vi.stubGlobal("localStorage", { getItem, setItem, removeItem: vi.fn() });
        writeDeviceSeat("2");
        expect(setItem).toHaveBeenCalledWith("mochiten.seat", "2");
        expect(readDeviceSeat()).toBe("2");
      });

      it("returns null when the key is absent", () => {
        const getItem = vi.fn(() => null);
        vi.stubGlobal("localStorage", { getItem, setItem: vi.fn(), removeItem: vi.fn() });
        expect(readDeviceSeat()).toBeNull();
      });

      it("trims whitespace and returns null for a blank value", () => {
        const getItem = vi.fn(() => "  ");
        vi.stubGlobal("localStorage", { getItem, setItem: vi.fn(), removeItem: vi.fn() });
        writeDeviceSeat("  ");
        expect(getItem).not.toHaveBeenCalledWith("mochiten.seat");
        expect(readDeviceSeat()).toBeNull();
      });
    });
    ```
  - Run: `npx vitest run src/lib/seat.test.ts`
  - Expected: FAIL — `src/lib/seat.ts` does not exist.

- [ ] **Step 2: Implement `src/lib/seat.ts`**
  - Interface:
    ```ts
    export function readDeviceSeat(): string | null
    export function writeDeviceSeat(seat: string | null): void
    ```
  - Implementation notes:
    - Key is `mochiten.seat` (distinct from the existing `nickname` key, so a pre-#19 nickname value can never collide with a seat).
    - `writeDeviceSeat` only writes when `seat` is non-null and non-blank (whitespace trimmed). Otherwise it does nothing.
    - Both functions read `globalThis.localStorage`; tests inject a fake via `vi.stubGlobal` (the same pattern as `remote.test.ts`'s `rememberNickname`).

- [ ] **Step 3: Run test to verify it passes**
  - Run: `npx vitest run src/lib/seat.test.ts`
  - Expected: PASS.

- [ ] **Step 4: Commit**
  - ```bash
    git add src/lib/seat.ts src/lib/seat.test.ts
    git commit -m "feat: add device seat storage in localStorage"
    ```

## Task 2: Persist the chosen seat in both dialogs (submit + re-show)

**Files:**
- Modify: `src/components/home/NewCompassDialog.tsx`
- Modify: `src/components/home/JoinRoomDialog.tsx`

**Interfaces:**
- Consumes: `Wind` type, `newCompassSettings.sanma` (NewCompassDialog), `useLocalStorage`, `readDeviceSeat` / `writeDeviceSeat`.
- Produces: a `seat` state in each dialog, initialised from the persisted value, written on submit, and used as the `bottomWind` of the created Game.

**Steps:**
- [ ] **Step 1: Read the seat from storage when the dialog opens**
  - Each dialog adds:
    ```ts
    const [seat, setSeat] = useState<Wind>(readDeviceSeat() ?? "1");
    ```
  - `readDeviceSeat()` is the only read; the `useState` initializer makes the dialog re-show the same seat on reload.

- [ ] **Step 2: Write the seat when the user picks one**
  - NewCompassDialog: the `WindSelect` `onChange` already calls `setNewCompassBottomWind(w)`. Add a `useEffect` that writes the seat whenever the wind changes:
    ```ts
    useEffect(() => {
      writeDeviceSeat(newCompassBottomWind);
    }, [newCompassBottomWind]);
    ```
    This is the mirror of the Nickname write in the submit handler and survives a user changing wind mid-dialog.
  - JoinRoomDialog: the seat UI is replaced by the seat picker (Task 4, #22). The write lives in the seat picker's `onChange`, not here.

- [ ] **Step 3: Do not clear the seat on leave**
  - Neither `Close` nor a navigation to `/compass` removes the seat key. Leaving a Room is a navigation (browser back / the Compass's leave button), so storage persists by design; the `useEffect` keeps the seat current whenever it changes.

- [ ] **Step 4: Run the affected tests**
  - Run: `npx vitest run src/components/home src/lib`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - ```bash
    git add src/components/home src/lib
    git commit -m "feat: persist and re-show the chosen seat across reloads"
    ```

## Task 3: Verify the required Nickname and no-change-after-create rules

**Files:**
- Verify: `src/components/home/JoinRoomDialog.tsx`
- Verify: `src/components/home/NewCompassDialog.tsx`
- Verify: `src/lib/nickname.ts`
- Verify: `src/data/remote.ts`

**Interfaces:**
- Consumes: `readDeviceNickname`, `useLocalStorage(NICKNAME_STORAGE_KEY)`, `isRoomCode`, `NICKNAME_STORAGE_KEY`.
- Produces: a non-blank Nickname from storage; the Nickname is written by both dialogs but **only before a Room is created**.

**Steps:**
- [ ] **Step 1: Confirm the join dialog is already required**
  - `src/components/home/JoinRoomDialog.tsx` already has:
    ```ts
    const label = nickname?.trim();
    if (!label) {
      setInvalid(true);
      return;
    }
    setNickname(label);
    ```
    So no "Phone N" fallback exists in code — the dialog only accepts a non-blank label. The comment on line 16 ("A Nickname is a device-local label... it must be set") is the spec; no code change is needed here.

- [ ] **Step 2: Confirm the new-room dialog is already required and immutable**
  - `src/components/home/NewCompassDialog.tsx` already has, in the `room` branch:
    ```ts
    const label = nickname?.trim();
    if (!label) {
      setCreationFailed(true);
      return;
    }
    setNickname(label);
    ```
    The Nickname is written **once**, in the submit handler, only when `room` is true. There is no "save nickname" action anywhere after `createRoom` returns, so the no-change-after-create rule holds by construction.
  - Verify there is no other `setNickname` call site in `NewCompassDialog` (grep for `setNickname`).

- [ ] **Step 3: Confirm the nickname read/write layer has no fallback**
  - `src/lib/nickname.ts` currently reads the nickname key and returns `undefined` when absent. The `remote.ts` `connect()` sends that value when truthy; when it is absent the device sends no nickname, and the server's `labelFor` rejects a blank/missing nickname with an error (see `src/data/remote.ts` `process`). This is the correct strict behavior for #19: a device with no saved nickname cannot join until it sets one in the join dialog.

- [ ] **Step 4: Run the presence/nickname tests**
  - Run: `npx vitest run src/data/remote.test.ts src/data/dexie/db.test.ts`
  - Expected: PASS. These pin "no Nickname → server error" and "Nickname is a label only".

- [ ] **Step 5: Commit**
  - ```bash
    git add -A
    git commit -m "fix(#19): required Nickname, no Phone N fallback"
    ```

## Task 4: Remote server-side strictness (no synthetic Phone N)

**Files:**
- Modify: `src/data/remote.ts` (comment cleanup only)

**Interfaces:**
- Consumes: `readDeviceNickname`, `ROOM_PROTOCOL_VERSION`.
- Produces: a joining Client's `hello` carries the saved nickname from storage when present; no fallback nickname is ever constructed.

**Steps:**
- [ ] **Step 1: Leave `remote.ts` `connect()` as-is, tighten the comment**
  - The current `connect()`:
    ```ts
    const nickname = readDeviceNickname();
    send({
      t: "hello",
      protocol: ROOM_PROTOCOL_VERSION,
      ...(nickname ? { nickname } : {}),
    });
    ```
    This is correct: the device sends its saved nickname from localStorage. Do not remove the nickname field — the server's `labelFor` in `handleRoomMessage` requires a non-blank nickname, so a device that sends no nickname is refused. The only change is the stale comment ("Blank keeps 'Phone N'"), which I'll replace with a note that the nickname is now required and device-remembered.
  - No functional change to the `hello` message is required for #19.

- [ ] **Step 2: Run the full remote suite**
  - Run: `npx vitest run src/data/remote.test.ts`
  - Expected: PASS.

- [ ] **Step 3: Commit**
  - ```bash
    git add src/data/remote.ts
    git commit -m "docs: clarify required nickname on hello"
    ```

## Task 5: Verification

**Files:**
- None (run the existing suite + build).

**Steps:**
- [ ] **Step 1: Run the full suite**
  - Run: `npx vitest run`
  - Expected: PASS.

- [ ] **Step 2: Type-check and build**
  - Run: `npm run build`
  - Expected: PASS.

- [ ] **Step 3: Commit and open the PR**
  - ```bash
    git add -A
    git commit -m "fix(#19): store and restore device Nickname and Seat"
    gh pr create --title "fix(#19): stored nickname + seat" --body "..."
    ```
