import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () =>
    hotelPageHead("Саёхат — управление отелями", "Вход в систему управления отелями Саёхат."),
  component: IndexRedirect,
});

function IndexRedirect() {
  return <Navigate to="/login" replace />;
}
