import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import Login from "@/pages/Login";

export const Route = createFileRoute("/login")({
  head: () =>
    hotelPageHead("Вход — Саёхат", "Вход сотрудников в систему управления отелями Саёхат."),
  component: Login,
});
