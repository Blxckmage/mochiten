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
