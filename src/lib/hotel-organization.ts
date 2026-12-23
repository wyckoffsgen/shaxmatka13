import type { HotelInput, HotelRecord } from "@/contexts/HotelsContext";

export interface HotelPlacement {
  id: string;
  chain: string;
}

/** Only organization changes are applied; newer contact/access edits survive. */
export function applyHotelPlacements(
  hotels: HotelRecord[],
  placements: HotelPlacement[],
): HotelRecord[] {
  const byId = new Map(hotels.map((hotel) => [hotel.id, hotel]));
  const seen = new Set<string>();
  const ordered: HotelRecord[] = [];
  for (const placement of placements) {
    const hotel = byId.get(placement.id);
    if (!hotel || seen.has(hotel.id)) continue;
    seen.add(hotel.id);
    ordered.push({ ...hotel, chain: placement.chain.trim() });
  }
  return [...ordered, ...hotels.filter((hotel) => !seen.has(hotel.id))];
}

export function moveHotelPlacement(
  placements: HotelPlacement[],
  id: string,
  chain: string,
  beforeId?: string,
): HotelPlacement[] {
  const hotel = placements.find((placement) => placement.id === id);
  if (!hotel || beforeId === id) return placements;
  const remaining = placements.filter((placement) => placement.id !== id);
  const target = beforeId ? remaining.findIndex((placement) => placement.id === beforeId) : -1;
  const lastInGroup = remaining.reduce(
    (last, placement, index) =>
      placement.chain.toLowerCase() === chain.toLowerCase() ? index : last,
    -1,
  );
  const index = target >= 0 ? target : lastInGroup >= 0 ? lastInGroup + 1 : remaining.length;
  remaining.splice(index, 0, { ...hotel, chain });
  return remaining;
}

export function withHotelAccess<T extends HotelInput>(hotel: T, enabled: boolean): T {
  const credentials = hotel.credentials;
  if (!credentials) return { ...hotel, connected: enabled };
  return {
    ...hotel,
    connected: enabled,
    credentials: {
      director: { ...credentials.director, enabled },
      admin: { ...credentials.admin, enabled },
      manager: { ...credentials.manager, enabled },
      extras: credentials.extras.map((credential) => ({ ...credential, enabled })),
    },
  };
}
