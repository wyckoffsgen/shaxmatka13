import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import SuperuserHotels from "@/pages/SuperuserHotels";

export const Route = createFileRoute("/superuser/hotels")({
  head: () => hotelPageHead("Реестр отелей — Саёхат", "Управление данными и подключением отелей."),
  component: SuperuserHotels,
});
