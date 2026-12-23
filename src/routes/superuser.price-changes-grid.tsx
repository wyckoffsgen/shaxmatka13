import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { PricingGridPage } from "@/components/pricing/PricingGridPage";

export const Route = createFileRoute("/superuser/price-changes-grid")({
  head: () =>
    hotelPageHead(
      "Сетка цен — Саёхат",
      "Визуальный график временных правил цен и пересечений по номерам.",
    ),
  validateSearch: (search: Record<string, unknown>) => ({
    rule: typeof search.rule === "string" ? search.rule : undefined,
  }),
  component: () => <PricingGridPage />,
});
