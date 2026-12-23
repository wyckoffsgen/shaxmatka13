import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import SuperuserGuests from "@/pages/SuperuserGuests";

export const Route = createFileRoute("/superuser/guests")({
  head: () => hotelPageHead("Гости — Саёхат", "Информация о гостях выбранного отеля."),
  component: () => (
    <ProtectedRoute allow={["superuser"]}>
      <SuperuserGuests />
    </ProtectedRoute>
  ),
});
