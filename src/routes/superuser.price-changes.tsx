import { hotelPageHead } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { PriceChangesPage } from "@/components/pricing/PriceChangesPage";

export const Route = createFileRoute("/superuser/price-changes")({
  head: () =>
    hotelPageHead(
      "Изменение цен — Саёхат",
      "Управление временными правилами цен и визуальной сеткой тарифов.",
    ),
  component: () => <PriceChangesPage />,
});
