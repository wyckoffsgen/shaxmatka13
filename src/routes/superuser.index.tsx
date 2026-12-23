import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import SuperuserDashboard from "@/pages/SuperuserDashboard";

export const Route = createFileRoute("/superuser/")({
  head: () =>
    hotelPageHead(
      "Все отели — Саёхат",
      "Управление отелями, сетями, порядком размещения и доступами сотрудников.",
    ),
  component: SuperuserDashboard,
});
