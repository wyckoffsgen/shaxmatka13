import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import Index from "@/pages/Index";

export const Route = createFileRoute("/superuser/panel")({
  head: () =>
    hotelPageHead(
      "Панель отеля — Саёхат",
      "Управление номерами и бронированиями выбранного отеля.",
    ),
  component: Index,
});
