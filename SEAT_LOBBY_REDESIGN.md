# Spec: Redesign SeatLobby into a Real Pre-Game Lobby

## Problem Statement

Currently, when a Client joins or creates a Room, they see a minimal "seat picker" dialog with only 4 buttons. This creates several UX and architectural problems:

1. **No visibility into room state**: After picking a seat, users don't see their name appear, don't know if other Clients are joining, and have no feedback that their action succeeded.

2. **Room code is inaccessible**: The Room Code is generated but never shown. New Clients joining can't see the code to share it with others.

3. **Incomplete join flow**: The join/create flow is fragmented:
   - `showSeatLobby` flag passed via navigation state (fragile)
   - `proposedSeat` tracked in Room component (should be SeatLobby's concern)
   - localStorage read in TWO places independently (duplication and auto-join bugs)
   - No clear handoff between "picking a seat" and "ready to play"

4. **Reload breaks the flow**: Reloading in the lobby navigates to Compass even though only 1-3 Clients are seated (should stay in lobby).

5. **No "waiting for players" feedback**: No indication of join progress or when the game can start.

## Solution

Transform SeatLobby from a "seat picker dialog" into a complete "pre-game lobby" component that:

- Displays the Room Code prominently (copyable)
- Shows all 4 Seats with current occupant names (or empty placeholders)
- Displays join progress (1/4, 2/4, 3/4, 4/4 Clients seated)
- Shows "waiting for N more players" message
- Provides a "Start Game" button (enabled only when all 4 Seats are filled)
- Owns all seat selection logic (no `proposedSeat` in Room)
- Persists Nickname to localStorage (for future joins), not auto-joining behavior
- Handles real-time updates as other Clients join via the Room's presence data

Simplify Room component to:
- Show SeatLobby if any Seat is empty
- Show Compass if all 4 Seats are occupied
- Let SeatLobby own the join/seat-selection flow entirely

## User Stories

1. As a Client creating a new Room, I want to see the Room Code displayed prominently, so that I can share it verbally or visually with other players.

2. As a Client who just joined a Room, I want to see the Room Code, so that I can confirm I'm in the correct Room.

3. As a Client, I want to see which Seats are occupied and by whom (by Nickname), so that I know which Seats are available for me to pick.

4. As a Client, I want to see empty Seats marked clearly (not just blank), so that I understand they're available for me to claim.

5. As a Client, I want to see how many players have joined (1/4, 2/4, etc.), so that I know if the game is ready to start or still waiting.

6. As a Client, I want to see real-time updates as other Clients join, so that I have confidence that the other players are actually joining.

7. As a Client who picked a Seat, I want to see my Nickname appear in that Seat, so that I know my selection was successful.

8. As a Client, I want to see a "waiting for X more players" message, so that I understand the game won't start until all Seats are filled.

9. As a Client who is the first to join, I want to be able to click "Start Game" only after all 4 Seats are filled, so that I don't accidentally start before everyone is ready.

10. As a Client, I want to see a disabled "Start Game" button that explains why it's disabled (e.g., "waiting for 2 more"), so that I know what action is needed.

11. As a Client, I want to pick any available Seat by clicking it, so that I can choose my preferred position.

12. As a Client, I want to change my Seat choice if I misclicked, so that I can correct my choice before the game starts.

13. As a Client, I want to see my saved Nickname pre-filled (if I joined before), so that I don't have to re-type it.

14. As a Client, I want my Nickname saved after I confirm, so that it appears on future joins.

15. As a Client who reloads the page while in the lobby, I want to stay in the lobby (not jump to Compass), so that the page refresh doesn't break my join flow.

16. As a Client who reloads and finds the Room already has 4 Seats filled, I want to be shown Compass (not an error), so that I can still watch the game.

17. As a Client, I want to see if my preferred Seat is taken, so that I can pick an alternative.

18. As a Client, I want a clear error message if I pick a Seat that was just taken, so that I know to pick another.

19. As a Client, I want to go back and re-join without entering the Room Code again (back button in lobby), so that I can easily fix a Seat choice mistake.

20. As a Viewer (someone not yet seated), I want to be able to see the game board (Compass) while waiting to pick my Seat, so that I can follow the game before joining.

## Implementation Decisions

### 1. SeatLobby Component Owns Entire Join Flow
- SeatLobby is now responsible for: showing room code, displaying seat state, managing seat selection, showing join progress, and triggering navigation to Compass
- Room component no longer tracks `proposedSeat` or manages seat selection — it only decides which view to show
- SeatLobby calls a new callback: `onGameReady()` (instead of `onSeatSelected()`) when all 4 Seats are occupied and user clicks "Start Game"

### 2. Clear Responsibility Boundary
- **SeatLobby owns**: seat selection, localStorage persistence of nickname+preferred seat
- **Room owns**: deciding "show SeatLobby or Compass?", server connection, game lifecycle
- Decision rule: `if (all 4 seats occupied) { show Compass } else { show SeatLobby }`

### 3. Remove `showSeatLobby` Navigation Flag
- Currently: `showSeatLobby` is passed via `location.state` during navigation
- New model: Room component checks server state directly — if `seatAssignments.length < 4`, show SeatLobby
- This makes the decision server-authoritative and reload-safe

### 4. Remove `proposedSeat` from Room State
- Currently: Room tracks `proposedSeat` and passes it to `remoteRepository` to filter the connection
- New model: SeatLobby waits for user to pick and confirm a seat; Room connects on mount (see decision #7)
- This eliminates the localStorage duplication bug (SeatLobby and Room both reading localStorage)

### 5. localStorage Persistence: Nickname + Preferred Seat Only
Store only:
```
{
  deviceNickname: "Alice",      // Loaded from earlier in flow, stored here after confirm
  preferredSeat: "1"            // Hint for next time, not auto-join
}
```

Do NOT store "auto-join this seat" logic. The `preferredSeat` is merely a visual suggestion (highlight the button gray) when user enters lobby.

### 6. Nickname Flow: Entered Before Joining
**New user story**: Before entering a room code, user is prompted: "What's your name?" (single text input screen)
- This nickname is stored in localStorage as `deviceNickname`
- When SeatLobby mounts, it loads `deviceNickname` from localStorage and displays it
- SeatLobby does NOT have a text input for nickname (name is already committed)
- After user picks a seat and confirms, SeatLobby re-saves `deviceNickname` to ensure persistence

**Architecture**:
```typescript
// User flow:
Home screen → "Enter your name" input → Enter room code → Join room → SeatLobby (with name pre-loaded)
```

SeatLobby receives `deviceNickname` as a prop or reads from localStorage directly.

### 7. Server Connection Timing: On Room Mount
**Decision**: Room creates the server connection (repository) **on mount**, before user picks a seat.

**Rationale**: 
- This is "best practice" for real-time apps — connect early, disconnect late
- Avoids delay between "user clicks seat" and "connection starts" 
- Repository connects without a `proposedSeat` (not filtering yet)
- Once all 4 seats are occupied on the server, we show Compass anyway

**New flow**:
```
1. User joins room code → Room mounts
2. Room creates repository immediately (no proposedSeat filter)
3. SeatLobby renders, subscribes to repository state
4. User picks seat → SeatLobby calls onSeatSelected(seat)
5. Room.setProposedSeat(seat) → repository receives it
6. Server confirms seat → all 4 now seated
7. Room shows Compass
```

This means `repository` signature changes: remove `proposedSeat` from constructor, pass it dynamically later.

### 8. SeatLobby Props Interface (Complete)
```typescript
interface SeatLobbyProps {
  code: string;                                                    // Room code (for display)
  occupiedSeats: Array<{ seat: Wind; nickname: string | null }>;  // Current seat assignments
  deviceNickname: string;                                          // User's nickname (pre-loaded from localStorage)
  onSeatSelected: (seat: Wind) => void | Promise<void>;          // User picked a seat
  onGameReady: () => void;                                         // User confirmed all 4 seated, ready to start
  error?: string | null;                                           // Error from server (e.g., "seat-taken")
}
```

### 9. SeatLobby UI Layout (Refined)
Display in this order:
1. **Room Code** (big, centered, monospace, copyable button)
   - Text: "ABCDEF" with copy icon
2. **Join progress**: "2 of 4 players joined"
3. **Player name display**: "You: Alice" (shows current user's nickname)
4. **4-seat grid** showing:
   - Occupied seats: Wind symbol + Nickname (e.g., "東 Alice")
   - Empty seats: Wind symbol + placeholder (e.g., "南 ---")
   - Current user's seat: highlighted/outlined (accent color)
5. **Status message**:
   - If <4 occupied: "Waiting for X more players"
   - If 4 occupied: "Game ready! Start to begin"
6. **"Start Game" button**:
   - Disabled if <4 occupied
   - Enabled only if `occupiedSeats.length === 4` AND user is Pen holder (see decision #10)
   - Tooltip on disabled: "Waiting for X more players" or "Only host can start"
7. **Back button** (returns to previous screen, doesn't join)

### 10. "Start Game" Button: Pen Holder Only
- Only the **Pen holder** can click "Start Game" (host controls the game start)
- SeatLobby receives `isPenHolder: boolean` as a prop
- If not Pen holder: show "(Host will start when ready)" message
- When Pen holder clicks "Start Game": calls `onGameReady()` callback
- Room navigates to Compass

**Updated props**:
```typescript
interface SeatLobbyProps {
  code: string;
  occupiedSeats: Array<{ seat: Wind; nickname: string | null }>;
  deviceNickname: string;
  isPenHolder: boolean;                                            // NEW: can user click Start Game?
  onSeatSelected: (seat: Wind) => void | Promise<void>;
  onGameReady: () => void;
  error?: string | null;
}
```

### 11. Real-Time Updates
- SeatLobby subscribes to `repository.useSeats()` and `repository.usePresence()` (already available)
- When these update, re-render seat grid automatically
- No polling needed; Room already manages WebSocket updates

### 12. Error Handling
- If user picks a Seat and server rejects it (seat taken), show error message
- Error clears when user picks a different Seat
- If Seat was taken while user is picking, show helpful message: "That seat was just taken by [nickname]. Pick another."
- Current code already handles this via `externalError` prop — reuse it

### 13. Navigation After Start
- When Pen holder clicks "Start Game" (all 4 occupied), call `onGameReady()`
- Room component navigates to `/room/${code}` without the `showSeatLobby` flag
- This triggers Compass to load

### 14. Reload Safety
- On page reload while in SeatLobby: 
  - Room queries server state via repository
  - If `seatAssignments.length < 4`: stay in SeatLobby (restore lobby state)
  - If `seatAssignments.length === 4`: navigate to Compass
  - If this client's seat was lost: show error, let them re-pick

### 15. Max Players = 4 Only
- App supports exactly 4 players per room
- If a 5th client tries to join: they get an error "Room is full" before SeatLobby
- Viewer mode is deferred (future feature)
## Testing Decisions

### Good Tests Avoid Implementation Details
- Don't test: "does `userClickedSeat` state exist?"
- Do test: "can user pick a seat and see it highlighted?"
- Don't test: "is localStorage read on mount?"
- Do test: "can user rejoin and see their previous nickname pre-filled?"
- Don't test: "when does repository connect?"
- Do test: "can multiple users join and see each other in real-time?"

### Modules to Test

**SeatLobby Component**:
- Renders room code prominently (copyable)
- Shows join progress (1/4, 2/4, etc.)
- Shows all 4 seat buttons with correct state (occupied/empty)
- Shows player nicknames in occupied seats
- User can click an empty seat and see it highlighted (selected)
- User sees error message if seat is taken
- "Start Game" button is disabled until 4/4 occupied
- "Start Game" button is disabled unless user is Pen holder
- "Start Game" button click calls `onGameReady()` callback
- Error clears when user picks a different seat
- Back button calls navigate(-1)
- Real-time updates when `occupiedSeats` prop changes
- Preferred seat is highlighted/suggested from localStorage (if available and empty)

**Room Component**:
- Shows SeatLobby if `seatAssignments.length < 4`
- Shows Compass if `seatAssignments.length === 4`
- Creates repository on mount (no proposedSeat filter)
- Calls `setProposedSeat()` when SeatLobby calls `onSeatSelected()`
- Navigates to Compass when SeatLobby calls `onGameReady()`
- Handles server "seat-taken" rejection gracefully (passes error to SeatLobby)
- Passes `isPenHolder` prop correctly to SeatLobby

**Integration Tests** (using existing `seat-lobby.integration.test.ts` pattern):
- Multiple simulated Clients can join same Room
- Each sees other Clients' seat choices in real-time
- If Seat is taken, rejection is delivered to the attempting client
- Reload of page preserves correct lobby state (<4 seats → stay in lobby, 4 seats → go to Compass)
- Pen holder can click "Start Game", others cannot
- Non-Pen holder sees "Host will start when ready" message

### Test Seams
**Primary seam**: The Room component's conditional render based on `seatAssignments.length`:
```typescript
// High-level seam: Room decides based on server state
if (seatAssignments.length === 4) show Compass
else show SeatLobby
```

This is the highest seam because it:
- Tests the entire flow from join → seat selection → navigation
- Uses real server state (via mocked repository)
- Doesn't mock SeatLobby internals
- Covers reload scenarios naturally
- Tests Pen holder logic via `isPenHolder` prop

**Secondary seams** (if needed):
- SeatLobby's `onSeatSelected` callback (can mock Room's state update)
- SeatLobby's `onGameReady` callback (can mock Room's navigation)
- Repository's `useSeats()` and `usePresence()` (already mocked in existing tests)


## Out of Scope

1. **Viewer mode** (watching the game without picking a seat) — mentioned in user stories but deferred
2. **Seat swaps after joining** (e.g., "I want to move from Seat 2 to Seat 3 after game starts") — post-MVP
3. **Spectator list** (non-seated Clients who joined) — post-MVP
4. **Nickname editing mid-game** — out of scope (nickname is set at join time)
5. **Custom Room creation UI** (e.g., choosing number of players) — out of scope, stays as-is
6. **Accessibility testing** (manual testing with screen readers) — deferred to post-launch audit

## Further Notes

### Why This Design Avoids Past Bugs

1. **No double initialization from localStorage**: Only one place (SeatLobby) now reads and stores seat/nickname preference.
2. **No auto-join**: localStorage stores preference only; actual join requires explicit button click + "Start Game" click.
3. **Reload-safe**: Room queries server state directly, not a navigation flag; reloading recomputes the view correctly.
4. **Clear separation**: Room's only job is "show SeatLobby or Compass"; SeatLobby's job is "let user join."

### Migration Path

1. Extend SeatLobby with new UI (room code, progress, start button)
2. Update SeatLobby callback to `onGameReady()` instead of `onSeatSelected()`
3. Remove `proposedSeat` state from Room; replace `showSeatLobby` flag with direct server state check
4. Update integration tests to verify new flow
5. Keep existing e2e tests; add new ones for reload scenarios

### Known Constraints

- Durable Objects on Cloudflare (per ADR) means Room state is authoritative on server
- Clients connect via WebSocket; updates are real-time but can have ~100ms latency
- SeatLobby must handle "seat taken" rejection gracefully (can't prevent race conditions entirely)

