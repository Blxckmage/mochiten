import { describe, it, expect } from 'vitest';
import { nextWind } from './hand';

describe('Board Rotation - Compass Seat Mapping', () => {
  describe('getDisplayIndex function logic', () => {
    // This tests the rotation logic used in Compass.tsx
    // getDisplayIndex = (gameIndex - playerSeatIndex + 4) % 4
    
    it('should map game indices correctly when player is East (seat 1)', () => {
      const playerSeat = '1'; // East
      const playerSeatIndex = Number(playerSeat) - 1; // 0
      
      // With East player, board should show:
      // bottom (display 0) = player's seat (game 0)
      // right (display 1) = South (game 1)
      // top (display 2) = West (game 2)
      // left (display 3) = North (game 3)
      
      const getDisplayIndex = (gameIndex: number) => 
        (gameIndex - playerSeatIndex + 4) % 4;
      
      expect(getDisplayIndex(0)).toBe(0); // East at bottom
      expect(getDisplayIndex(1)).toBe(1); // South at right
      expect(getDisplayIndex(2)).toBe(2); // West at top
      expect(getDisplayIndex(3)).toBe(3); // North at left
    });

    it('should map game indices correctly when player is South (seat 2)', () => {
      const playerSeat = '2'; // South
      const playerSeatIndex = Number(playerSeat) - 1; // 1
      
      // With South player, board should rotate 1 position left:
      // bottom (display 0) = player's seat (game 1)
      // right (display 1) = West (game 2)
      // top (display 2) = North (game 3)
      // left (display 3) = East (game 0)
      
      const getDisplayIndex = (gameIndex: number) => 
        (gameIndex - playerSeatIndex + 4) % 4;
      
      expect(getDisplayIndex(0)).toBe(3); // East at left
      expect(getDisplayIndex(1)).toBe(0); // South at bottom
      expect(getDisplayIndex(2)).toBe(1); // West at right
      expect(getDisplayIndex(3)).toBe(2); // North at top
    });

    it('should map game indices correctly when player is West (seat 3)', () => {
      const playerSeat = '3'; // West
      const playerSeatIndex = Number(playerSeat) - 1; // 2
      
      // With West player, board should rotate 2 positions:
      // bottom (display 0) = player's seat (game 2)
      // right (display 1) = North (game 3)
      // top (display 2) = East (game 0)
      // left (display 3) = South (game 1)
      
      const getDisplayIndex = (gameIndex: number) => 
        (gameIndex - playerSeatIndex + 4) % 4;
      
      expect(getDisplayIndex(0)).toBe(2); // East at top
      expect(getDisplayIndex(1)).toBe(3); // South at left
      expect(getDisplayIndex(2)).toBe(0); // West at bottom
      expect(getDisplayIndex(3)).toBe(1); // North at right
    });

    it('should map game indices correctly when player is North (seat 4)', () => {
      const playerSeat = '4'; // North
      const playerSeatIndex = Number(playerSeat) - 1; // 3
      
      // With North player, board should rotate 3 positions (or 1 right):
      // bottom (display 0) = player's seat (game 3)
      // right (display 1) = East (game 0)
      // top (display 2) = South (game 1)
      // left (display 3) = West (game 2)
      
      const getDisplayIndex = (gameIndex: number) => 
        (gameIndex - playerSeatIndex + 4) % 4;
      
      expect(getDisplayIndex(0)).toBe(1); // East at right
      expect(getDisplayIndex(1)).toBe(2); // South at top
      expect(getDisplayIndex(2)).toBe(3); // West at left
      expect(getDisplayIndex(3)).toBe(0); // North at bottom
    });

    it('should always show player at bottom position (index 0)', () => {
      const winds = ['1', '2', '3', '4'] as const;
      
      for (const playerSeat of winds) {
        const playerSeatIndex = Number(playerSeat) - 1;
        const getDisplayIndex = (gameIndex: number) => 
          (gameIndex - playerSeatIndex + 4) % 4;
        
        // The player's own seat (playerSeatIndex in game) should always map to display 0 (bottom)
        expect(getDisplayIndex(playerSeatIndex)).toBe(0);
      }
    });
  });

  describe('Wind progression', () => {
    it('should correctly calculate next wind for each seat', () => {
      // East (1) -> South (2) -> West (3) -> North (4) -> East (1)
      expect(nextWind('1', 1, false)).toBe('2');
      expect(nextWind('2', 1, false)).toBe('3');
      expect(nextWind('3', 1, false)).toBe('4');
      expect(nextWind('4', 1, false)).toBe('1');
    });

    it('should wrap around correctly for negative offsets', () => {
      expect(nextWind('1', -1, false)).toBe('4');
      expect(nextWind('2', -1, false)).toBe('1');
    });

    it('should handle multi-step offsets', () => {
      expect(nextWind('1', 2, false)).toBe('3');
      expect(nextWind('1', 3, false)).toBe('4');
    });
  });
});
