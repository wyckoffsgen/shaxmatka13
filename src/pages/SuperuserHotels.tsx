import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import {
  Building2,
  MapPin,
  Phone,
  Mail,
  Globe,
  Pencil,
  Trash2,
  Link2,
  Unlink,
  Briefcase,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import { HotelNavbar } from "@/components/hotel/HotelNavbar";
import { HotelFormDialog } from "@/components/hotel/HotelFormDialog";
import { useHotels, type HotelRecord, type HotelInput } from "@/contexts/HotelsContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

type Filter = "all" | "connected" | "disconnected";

export default function SuperuserHotels({ embedded = false }: { embedded?: boolean } = {}) {
  const navigate = useNavigate();
  const {
    hotels,
    connectedHotels,
    activeHotel,
    setActiveHotelId,
    updateHotel,
    removeHotel,
    setConnected,
    ready,
  } = useHotels();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HotelRecord | null>(null);
  const [toDelete, setToDelete] = useState<HotelRecord | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hotels.filter((h) => {
      if (filter === "connected" && !h.connected) return false;
      if (filter === "disconnected" && h.connected) return false;
      if (!q) return true;
      return [h.name, h.chain, h.city, h.address, h.phone, h.email, h.site].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [hotels, query, filter]);

  const handleSubmit = (input: Partial<HotelInput>) => {
    if (!editing) return;
    updateHotel(editing.id, input);
    toast.success("Отель обновлён", { description: input.name });
    setEditing(null);
  };

  const openDirector = (id: string) => {
    setActiveHotelId(id);
    navigate({ to: "/director" });
  };

  const stats = [
    { label: "Всего отелей", value: hotels.length, tone: "hsl(262 83% 58%)", Icon: Building2 },
    { label: "Подключено", value: connectedHotels.length, tone: "hsl(142 71% 45%)", Icon: Link2 },
    {
      label: "Отключено",
      value: hotels.length - connectedHotels.length,
      tone: "hsl(38 92% 50%)",
      Icon: Unlink,
    },
  ];

  return (
    <div className={embedded ? "" : "min-h-screen bg-background"}>
      {!embedded && <HotelNavbar totalRooms={0} viewMode="timeline" onViewModeChange={() => {}} />}

      <main
        className={
          embedded
            ? "w-full pb-8"
            : "mx-auto w-full max-w-6xl px-3 pb-24 pt-5 sm:px-6 sm:pt-8 lg:px-8"
        }
      >
        {/* Header */}
        <div className="mb-5 flex flex-col gap-4 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {!embedded && (
              <button
                type="button"
                onClick={() => navigate({ to: "/director" })}
                className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Панель директора
              </button>
            )}
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[hsl(265_85%_55%)]">
              Administration
            </p>
            <h1 className="mt-1 flex items-center gap-2 font-display text-2xl font-black tracking-tight text-foreground sm:text-3xl">
              <Building2 className="h-6 w-6 text-[hsl(265_85%_55%)] sm:h-7 sm:w-7" />
              Отели
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Добавляйте отели и управляйте их подключением к панели директора.
            </p>
          </div>
        </div>

        {/* Stats */}
        <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-4">
          {stats.map(({ label, value, tone, Icon }) => (
            <div
              key={label}
              className="flex items-center gap-2.5 rounded-2xl border border-border bg-card p-3 shadow-sm sm:gap-4 sm:p-4"
            >
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11"
                style={{ background: `${tone}18`, color: tone }}
              >
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-wide text-muted-foreground sm:text-xs">
                  {label}
                </p>
                <p className="text-xl font-black tabular-nums text-foreground sm:text-2xl">
                  {value}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Toolbar */}
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex-1">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по названию, сети, городу…"
              className="h-11 rounded-xl"
            />
          </div>
          <div className="flex gap-1 rounded-xl border border-border bg-muted/40 p-1">
            {(
              [
                ["all", "Все"],
                ["connected", "Подключены"],
                ["disconnected", "Отключены"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold transition-all sm:flex-none ${
                  filter === key
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* List */}
        {!ready ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-2xl border border-border bg-muted/40"
              />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
            <Building2 className="h-10 w-10 text-muted-foreground/40" />
            <p className="mt-3 text-sm font-bold text-foreground">Отели не найдены</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Измените фильтр или добавьте новый отель.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence initial={false}>
              {visible.map((h) => {
                const isActive = activeHotel.id === h.id;
                return (
                  <motion.article
                    key={h.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow hover:shadow-lg ${
                      h.connected ? "border-border" : "border-dashed border-border opacity-80"
                    }`}
                  >
                    <div className="flex items-start gap-3 p-4">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[hsl(265_85%_55%)] to-[hsl(280_85%_60%)] text-white shadow-md shadow-purple-500/25">
                        {h.logo ? (
                          <img src={h.logo} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Building2 className="h-6 w-6" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="truncate text-base font-black text-foreground">
                            {h.name || "Без названия"}
                          </h2>
                          {isActive && (
                            <Badge className="gap-1 border-0 bg-emerald-500/15 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" /> Активен
                            </Badge>
                          )}
                        </div>
                        {(h.city || h.address) && (
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                            <MapPin className="h-3 w-3 shrink-0" />
                            {[h.city, h.address].filter(Boolean).join(", ")}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col gap-1.5 px-4 pb-3 text-xs text-muted-foreground">
                      {h.phone && (
                        <p className="flex items-center gap-1.5">
                          <Phone className="h-3 w-3 shrink-0" />
                          {h.phone}
                        </p>
                      )}
                      {h.email && (
                        <p className="flex items-center gap-1.5 truncate">
                          <Mail className="h-3 w-3 shrink-0" />
                          {h.email}
                        </p>
                      )}
                      {h.site && (
                        <p className="flex items-center gap-1.5 truncate">
                          <Globe className="h-3 w-3 shrink-0" />
                          {h.site}
                        </p>
                      )}
                      {!h.phone && !h.email && !h.site && (
                        <p className="italic">Контакты не указаны</p>
                      )}
                    </div>

                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-border bg-muted/30 px-3 py-2.5">
                      <label className="flex cursor-pointer items-center gap-2">
                        <Switch
                          checked={h.connected}
                          onCheckedChange={(v) => setConnected(h.id, v)}
                        />
                        <span
                          className={`text-[11px] font-bold ${h.connected ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}
                        >
                          {h.connected ? "Подключён" : "Отключён"}
                        </span>
                      </label>
                      <div className="flex items-center gap-0.5">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 rounded-lg"
                          title="Открыть в панели директора"
                          aria-label="Открыть в панели директора"
                          disabled={!h.connected}
                          onClick={() => openDirector(h.id)}
                        >
                          <Briefcase className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 rounded-lg"
                          title="Редактировать"
                          aria-label="Редактировать"
                          onClick={() => {
                            setEditing(h);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 rounded-lg text-destructive hover:text-destructive"
                          title="Удалить"
                          aria-label="Удалить"
                          onClick={() => setToDelete(h)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </main>

      <HotelFormDialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
        hotel={editing}
        onSubmit={handleSubmit}
      />

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить отель?</AlertDialogTitle>
            <AlertDialogDescription>
              «{toDelete?.name}» будет удалён из списка и исчезнет из панели директора. Это действие
              нельзя отменить.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Отмена</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (toDelete) {
                  removeHotel(toDelete.id);
                  toast.success("Отель удалён", { description: toDelete.name });
                }
                setToDelete(null);
              }}
            >
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
