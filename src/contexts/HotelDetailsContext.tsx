import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useSharedState } from "@/lib/hotel-sync";
import { useHotels } from "@/contexts/HotelsContext";

export interface HotelDetails {
  logo: string; // data URL or empty
  hotelName: string;
  companyName: string;
  inn: string;
  raschetnyiSchet: string;
  telephone: string;
  site: string;
  email: string;
}

const DEFAULTS: HotelDetails = {
  logo: "",
  hotelName: "",
  companyName: "",
  inn: "",
  raschetnyiSchet: "",
  telephone: "",
  site: "",
  email: "",
};

interface Ctx {
  details: HotelDetails;
  setDetails: (patch: Partial<HotelDetails>) => void;
  reset: () => void;
}

const HotelDetailsContext = createContext<Ctx | null>(null);

export function HotelDetailsProvider({ children }: { children: ReactNode }) {
  const { data: details, setData: setState } = useSharedState<HotelDetails>(
    "hotel-details",
    DEFAULTS,
  );

  // Shared fields (logo, name, phone, site, e-mail) live on the hotel record
  // itself, so the create/edit hotel window and Hotel details stay identical.
  const { activeHotel, updateHotel } = useHotels();
  const merged = useMemo<HotelDetails>(
    () => ({
      ...DEFAULTS,
      ...details,
      logo: activeHotel.logo,
      hotelName: activeHotel.name,
      telephone: activeHotel.phone,
      site: activeHotel.site,
      email: activeHotel.email,
    }),
    [details, activeHotel],
  );

  const setDetails = useCallback(
    (patch: Partial<HotelDetails>) => {
      // The logo lives only on the hotel record.
      setState((prev) => ({ ...DEFAULTS, ...prev, ...patch, logo: "" }));
      const hp: Record<string, string> = {};
      if (patch.logo !== undefined) hp.logo = patch.logo;
      if (patch.hotelName !== undefined) hp.name = patch.hotelName;
      if (patch.telephone !== undefined) hp.phone = patch.telephone;
      if (patch.site !== undefined) hp.site = patch.site;
      if (patch.email !== undefined) hp.email = patch.email;
      if (Object.keys(hp).length) updateHotel(activeHotel.id, hp);
    },
    [setState, updateHotel, activeHotel.id],
  );

  const reset = useCallback(() => {
    setState(DEFAULTS);
    updateHotel(activeHotel.id, { logo: "", name: "", phone: "", site: "", email: "" });
  }, [setState, updateHotel, activeHotel.id]);

  const value = useMemo(
    () => ({ details: merged, setDetails, reset }),
    [merged, setDetails, reset],
  );
  return <HotelDetailsContext.Provider value={value}>{children}</HotelDetailsContext.Provider>;
}

export function useHotelDetails() {
  const ctx = useContext(HotelDetailsContext);
  if (!ctx) throw new Error("useHotelDetails must be used within HotelDetailsProvider");
  return ctx;
}
