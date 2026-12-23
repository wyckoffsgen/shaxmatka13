import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import HotelDetailsPage from "@/pages/HotelDetailsPage";

export const Route = createFileRoute("/superuser/hotel-details")({
  head: () =>
    hotelPageHead(
      "Реквизиты отеля — Саёхат",
      "Контакты и реквизиты выбранного отеля для квитанций.",
    ),
  component: () => <HotelDetailsPage />,
});
