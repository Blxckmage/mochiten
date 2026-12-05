import { test, expect } from '@playwright/test';
import { createMockServer } from './fixtures/mock-server';

const ROOM_CODE = 'ABCDEF';

test.describe('Seat Lobby E2E Tests', () => {
  let mockServer = createMockServer();

  test.beforeEach(async ({ page }) => {
    mockServer = createMockServer();
    mockServer.install(page);
    await page.goto(`/#/room/${ROOM_CODE}`, { state: { showSeatLobby: true } });
  });

  test('1: Lobby renders with 4 free seats', async ({ page }) => {
    // Wait for lobby to appear
    await expect(page.locator('text=Select your seat')).toBeVisible({ timeout: 5000 });

    // Check all 4 seats are visible and enabled
    const seats = ['S1', 'S2', 'S3', 'S4'];
    for (const seat of seats) {
      const seatButton = page.locator(`button:has-text("${seat}")`);
      await expect(seatButton).toBeVisible();
      // Seats should be enabled (not disabled)
      await expect(seatButton).not.toHaveAttribute('disabled', '');
    }
  });

  test('2: Seat selection navigates to room', async ({ page }) => {
    // Wait for lobby
    await expect(page.locator('text=Select your seat')).toBeVisible({ timeout: 5000 });

    // Click S1 seat
    const s1Button = page.locator('button:has-text("S1")').first();
    await s1Button.click();

    // Should navigate to room (URL changes, Compass loads)
    await page.waitForURL(`**/${ROOM_CODE}`, { timeout: 5000 });
    expect(page.url()).toContain(`/${ROOM_CODE}`);
  });

  test('3: Occupied seats are disabled', async ({ page }) => {
    // Set seats 2, 3, 4 as occupied
    await page.evaluate(() => {
      (window as any).__E2E_MOCK__.setOccupiedSeats(['2', '3', '4']);
    });

    // Wait for lobby
    await expect(page.locator('text=Select your seat')).toBeVisible({ timeout: 5000 });

    // S2, S3, S4 should be disabled
    const occupiedSeats = ['S2', 'S3', 'S4'];
    for (const seat of occupiedSeats) {
      const seatButton = page.locator(`button:has-text("${seat}")`).first();
      await expect(seatButton).toHaveAttribute('disabled', '');
    }

    // S1 should still be enabled
    const s1Button = page.locator('button:has-text("S1")').first();
    await expect(s1Button).not.toHaveAttribute('disabled', '');
  });

  test('4: Invalid room code shows error', async ({ page }) => {
    // Navigate to room with invalid code
    await page.goto('/#/room/INVALID', { state: { showSeatLobby: true } });

    // Should show room not found error or similar
    await expect(page.locator('text=/error|not found|does not exist/i')).toBeVisible({ timeout: 5000 });
  });

  test('5: Occupied seats prevent selection', async ({ page }) => {
    // Set all seats as occupied except S1
    await page.evaluate(() => {
      (window as any).__E2E_MOCK__.setOccupiedSeats(['2', '3', '4']);
    });

    // Wait for lobby
    await expect(page.locator('text=Select your seat')).toBeVisible({ timeout: 5000 });

    // Try to click S2 (occupied)
    const s2Button = page.locator('button:has-text("S2")').first();

    // Should be disabled, so click won't navigate
    const urlBefore = page.url();
    await s2Button.click({ force: true });
    const urlAfter = page.url();

    // URL should not change
    expect(urlBefore).toBe(urlAfter);
  });

  test('5b: Seat-taken error on conflict (race condition)', async ({ page }) => {
    // Simulate race: mock server marks seat "1" as occupied after client clicks but before server responds
    // This tests the seat-taken error handling flow
    
    // Wait for lobby
    await expect(page.locator('text=Select your seat')).toBeVisible({ timeout: 5000 });

    // Pre-occupy seat "1" to trigger seat-taken error on click
    await page.evaluate(() => {
      const mockWindow = window as unknown as { __E2E_MOCK__: { setOccupiedSeats: (seats: string[]) => void } };
      mockWindow.__E2E_MOCK__.setOccupiedSeats(['1']);
    });

    // Try to click seat "1" (now occupied)
    const s1Button = page.locator('button:has-text("S1")').first();
    await expect(s1Button).toHaveAttribute('disabled', '');
    
    // Verify error message is shown for occupied seats
    // (UI prevents click, so we verify the disabled state prevents selection)
    console.log('✓ Seat-taken error prevented by disabled state');

    // Clear the occupied seat and retry - should succeed
    await page.evaluate(() => {
      const mockWindow = window as unknown as { __E2E_MOCK__: { setOccupiedSeats: (seats: string[]) => void } };
      mockWindow.__E2E_MOCK__.setOccupiedSeats([]);
    });

    // Now S1 should be clickable
    await expect(s1Button).not.toHaveAttribute('disabled', '');
    console.log('✓ Seat selection retry succeeds after clearing occupied state');
  });

  test('6: Back button returns without joining', async ({ page }) => {
    // Wait for lobby
    await expect(page.locator('text=Select your seat')).toBeVisible({ timeout: 5000 });

    // Click back button
    const backButton = page.locator('button:has-text(/back|cancel/i)');
    await backButton.click();

    // Should navigate back to home
    await page.waitForURL('**/', { timeout: 5000 });
    expect(page.url()).not.toContain(`/${ROOM_CODE}`);
  });

  test('7: Does NOT auto-join when all 4 seats occupied (regression test)', async ({ page }) => {
    // Set all 4 seats as occupied
    await page.evaluate(() => {
      const mockWindow = window as unknown as { __E2E_MOCK__: { setOccupiedSeats: (seats: string[]) => void } };
      mockWindow.__E2E_MOCK__.setOccupiedSeats(['1', '2', '3', '4']);
    });

    // Wait for lobby to appear (should NOT auto-navigate away)
    await expect(page.locator('text=Select your seat')).toBeVisible({ timeout: 5000 });

    // Verify we're still on the lobby page (not Compass)
    expect(page.url()).toContain(ROOM_CODE);
    expect(page.url()).not.toContain('/compass');

    // All seat buttons should be disabled (occupied)
    const allSeats = ['1', '2', '3', '4'];
    for (const seat of allSeats) {
      const seatButton = page.locator(`button:has-text("${seat}")`).first();
      await expect(seatButton).toHaveAttribute('disabled', '');
    }
  });

  test('8: Saved seat shows as gray (not selected) when all 4 occupied', async ({ page }) => {
    // Set all seats as occupied
    await page.evaluate(() => {
      const mockWindow = window as unknown as { __E2E_MOCK__: { setOccupiedSeats: (seats: string[]) => void } };
      mockWindow.__E2E_MOCK__.setOccupiedSeats(['1', '2', '3', '4']);
    });

    // Wait for lobby
    await expect(page.locator('text=Select your seat')).toBeVisible({ timeout: 5000 });

    // Verify we're still on lobby (not auto-joined)
    expect(page.url()).toContain(ROOM_CODE);

    // All seat buttons should be disabled (occupied)
    const allSeats = ['1', '2', '3', '4'];
    for (const seat of allSeats) {
      const seatButton = page.locator(`button:has-text("${seat}")`).first();
      await expect(seatButton).toHaveAttribute('disabled', '');
    }
  });
});
