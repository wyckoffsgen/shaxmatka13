import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import SuperuserBookingsHistory from "@/pages/SuperuserBookingsHistory";

export const Route = createFileRoute("/superuser/bookings-history")({
  head: () =>
    hotelPageHead("История бронирований — Саёхат", "История бронирований выбранного отеля."),
  component: () => (
    <ProtectedRoute allow={["superuser"]}>
      <SuperuserBookingsHistory />
    </ProtectedRoute>
  ),
});
