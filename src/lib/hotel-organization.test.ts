import { describe, expect, it } from "vitest";
import { applyHotelPlacements, moveHotelPlacement, withHotelAccess } from "./hotel-organization";
import { DEFAULT_HOTEL } from "@/contexts/HotelsContext";

describe("Shared hotel access", () => {
  const hotel = {
    ...DEFAULT_HOTEL,
    credentials: {
      ...DEFAULT_HOTEL.credentials,
      extras: [
        {
          id: "extra",
          role: "admin" as const,
          name: "Extra",
          username: "extra",
          password: "",
          enabled: true,
        },
      ],
    },
  };
  it("disconnects hotel and every main and extra user", () => {
    const result = withHotelAccess(hotel, false);
    expect(result.connected).toBe(false);
    expect([
      result.credentials.director.enabled,
      result.credentials.admin.enabled,
      result.credentials.manager.enabled,
      result.credentials.extras[0].enabled,
    ]).toEqual([false, false, false, false]);
  });
  it("reconnects hotel and every main and extra user", () => {
    const result = withHotelAccess(withHotelAccess(hotel, false), true);
    expect(result.connected).toBe(true);
    expect([
      result.credentials.director.enabled,
      result.credentials.admin.enabled,
      result.credentials.manager.enabled,
      result.credentials.extras[0].enabled,
    ]).toEqual([true, true, true, true]);
  });
});

describe("Hotel placement", () => {
  const placements = [
    { id: "a", chain: "" },
    { id: "b", chain: "Chain" },
    { id: "c", chain: "Chain" },
  ];
  it("moves an individual hotel into a chain before the chosen hotel", () => {
    expect(moveHotelPlacement(placements, "a", "Chain", "c")).toEqual([
      { id: "b", chain: "Chain" },
      { id: "a", chain: "Chain" },
      { id: "c", chain: "Chain" },
    ]);
  });
  it("moves a chain hotel into individual hotels", () => {
    expect(moveHotelPlacement(placements, "b", "")).toEqual([
      { id: "a", chain: "" },
      { id: "b", chain: "" },
      { id: "c", chain: "Chain" },
    ]);
  });
  it("reorders individual hotels", () => {
    expect(
      moveHotelPlacement(
        [
          { id: "a", chain: "" },
          { id: "b", chain: "" },
        ],
        "b",
        "",
        "a",
      ).map(({ id }) => id),
    ).toEqual(["b", "a"]);
  });
  it("preserves latest contact/access data and newly added hotels when committing placement", () => {
    const hotels = ["a", "b", "new"].map((id) => ({
      ...DEFAULT_HOTEL,
      id,
      phone: "latest",
      connected: false,
    }));
    const result = applyHotelPlacements(hotels, [
      { id: "b", chain: "Chain" },
      { id: "a", chain: "" },
    ]);
    expect(result.map(({ id }) => id)).toEqual(["b", "a", "new"]);
    expect(result[0]).toMatchObject({ chain: "Chain", phone: "latest", connected: false });
  });
});
