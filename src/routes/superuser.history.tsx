import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import SuperuserHistory from "@/pages/SuperuserHistory";

export const Route = createFileRoute("/superuser/history")({
  head: () =>
    hotelPageHead("История действий — Саёхат", "Журнал действий сотрудников выбранного отеля."),
  component: () => (
    <ProtectedRoute allow={["superuser", "manager"]}>
      <SuperuserHistory />
    </ProtectedRoute>
  ),
});
