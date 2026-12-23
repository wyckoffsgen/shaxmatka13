import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import SuperuserAdmins from "@/pages/SuperuserAdmins";

export const Route = createFileRoute("/superuser/admins")({
  head: () => hotelPageHead("Сотрудники — Саёхат", "Управление сотрудниками выбранного отеля."),
  component: () => (
    <ProtectedRoute allow={["superuser", "admin", "manager"]}>
      <SuperuserAdmins />
    </ProtectedRoute>
  ),
});
