import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import Manager from "@/pages/Manager";

export const Route = createFileRoute("/manager")({
  head: () => hotelPageHead("Менеджер — Саёхат", "Рабочая панель менеджера отеля."),
  component: ManagerRouteComponent,
});

function ManagerRouteComponent() {
  return (
    <ProtectedRoute allow={["superuser", "manager"]}>
      <Manager />
    </ProtectedRoute>
  );
}
