import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import {
  Building2,
  Plus,
  MapPin,
  Phone,
  Mail,
  ArrowRight,
  Link2,
  Unlink,
  Shield,
  Briefcase,
  Settings2,
  LayoutGrid,
  Network,
  ChevronDown,
  GripVertical,
} from "lucide-react";
import type { HotelRecord } from "@/contexts/HotelsContext";
import { toast } from "sonner";
import { CreateHotelDialog } from "@/components/hotel/CreateHotelDialog";
import { useHotels, type HotelInput } from "@/contexts/HotelsContext";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LogoutDialog } from "@/components/auth/LogoutDialog";
import SuperuserHotels from "@/pages/SuperuserHotels";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { moveHotelPlacement } from "@/lib/hotel-organization";

function SortableHotel({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-label="Перетащите отель"
      className={`relative touch-none cursor-grab rounded-3xl ring-2 ring-dashed ring-primary/40 active:cursor-grabbing [&_*]:pointer-events-none ${isDragging ? "opacity-30" : "animate-[wiggle_0.6s_ease-in-out_infinite]"}`}
    >
      <span className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
        <GripVertical className="h-4 w-4" />
      </span>
      {children}
    </div>
  );
}

function DropZone({
  chain,
  active,
  className,
  children,
}: {
  chain: string;
  active: boolean;
  className: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `group:${chain}`,
    data: { chain },
    disabled: !active,
  });
  return (
    <div
      ref={setNodeRef}
      className={`${className} transition-colors ${active && isOver ? "rounded-3xl bg-primary/10" : ""}`}
    >
      {children}
    </div>
  );
}

/**
 * Superuser landing page: every hotel as its own block. Opening a block scopes
 * the whole management panel to that hotel.
 */
export default function SuperuserDashboard() {
  const navigate = useNavigate();
  const {
    hotels,
    connectedHotels,
    setActiveHotelId,
    addHotel,
    updateHotel,
    setConnected,
    organizeHotels,
  } = useHotels();
  const [editing, setEditing] = useState<HotelRecord | null>(null);
  const { logout } = useAuth();
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [presetChain, setPresetChain] = useState<string | undefined>(undefined);
  const [view, setView] = useState<"hotels" | "registry">("hotels");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [arranging, setArranging] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    const placements = hotels.map(({ id, chain }) => ({ id, chain }));
    const target = placements.find(({ id }) => id === over.id);
    const chain = target?.chain ?? over.data.current?.chain;
    if (typeof chain !== "string") return;
    const moved = placements.find(({ id }) => id === active.id);
    let next = moveHotelPlacement(placements, String(active.id), chain, target?.id);
    // Dragging forward inside the same group: place after the target instead of before.
    if (target && moved && moved.chain.toLowerCase() === chain.toLowerCase()) {
      const from = placements.findIndex(({ id }) => id === active.id);
      const to = placements.findIndex(({ id }) => id === target.id);
      if (from < to) {
        next = [...placements];
        next.splice(from, 1);
        next.splice(to, 0, moved);
      }
    }
    organizeHotels(next);
    if (moved && moved.chain.toLowerCase() !== chain.toLowerCase())
      toast.success(
        chain ? `Отель перемещён в сеть «${chain}»` : "Отель перемещён в отдельные отели",
      );
  };

  const openCreate = (chain?: string) => {
    setEditing(null);
    setPresetChain(chain);
    setCreateOpen(true);
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return hotels;
    return hotels.filter((h) =>
      [h.name, h.city, h.address, h.phone, h.email].some((v) =>
        (v ?? "").toLowerCase().includes(q),
      ),
    );
  }, [hotels, query]);

  const { chains, singles } = useMemo(() => {
    const map = new Map<string, HotelRecord[]>();
    const keyOf = new Map<string, string>();
    const singles: HotelRecord[] = [];
    visible.forEach((h) => {
      if (!h.chain) return singles.push(h);
      const k = h.chain.toLowerCase();
      if (!keyOf.has(k)) keyOf.set(k, h.chain);
      const name = keyOf.get(k) ?? h.chain;
      map.set(name, [...(map.get(name) ?? []), h]);
    });
    return { chains: Array.from(map.entries()), singles };
  }, [visible]);

  const openHotel = (id: string) => {
    setActiveHotelId(id);
    navigate({ to: "/superuser/panel" });
  };

  const handleCreate = (input: HotelInput) => {
    if (editing) {
      updateHotel(editing.id, input);
      toast.success("Отель обновлён", { description: input.name });
      setEditing(null);
      return;
    }
    const rec = addHotel(input);
    toast.success("Отель создан", {
      description: `${rec.name} — добавлен на главную панель`,
    });
  };

  const openEdit = (hotel: HotelRecord) => {
    setPresetChain(undefined);
    setEditing(hotel);
    setCreateOpen(true);
  };

  /** Turn a whole chain off/on: hotel connection + every login (default and extra). */
  const setChainAccess = (list: HotelRecord[], on: boolean) => {
    // Every hotel of the chain, including ones hidden by the search box.
    const chain = list[0]?.chain.toLowerCase();
    hotels.filter((h) => h.chain.toLowerCase() === chain).forEach((h) => setConnected(h.id, on));
  };

  const renderCard = (hotel: HotelRecord, i: number) =>
    arranging ? (
      <SortableHotel key={hotel.id} id={hotel.id}>
        {renderCardBody(hotel, i)}
      </SortableHotel>
    ) : (
      renderCardBody(hotel, i)
    );

  const renderCardBody = (hotel: HotelRecord, i: number) => {
    const roles = [
      { key: "director" as const, label: "Директор", Icon: Briefcase },
      { key: "admin" as const, label: "Админ", Icon: Shield },
      { key: "manager" as const, label: "Менеджер", Icon: Settings2 },
    ].filter((r) => hotel.credentials?.[r.key]?.username);

    return (
      <motion.div
        key={hotel.id}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter") openEdit(hotel);
        }}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: Math.min(i * 0.04, 0.3) }}
        onClick={() => openEdit(hotel)}
        className="group flex cursor-pointer flex-col rounded-3xl border bg-card p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-muted">
            {hotel.logo ? (
              <img src={hotel.logo} alt="" className="h-full w-full object-cover" />
            ) : (
              <Building2 className="h-6 w-6 text-muted-foreground" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold">{hotel.name || "Без названия"}</p>
            {hotel.city ? (
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                <MapPin className="h-3 w-3" />
                {hotel.city}
              </p>
            ) : null}
          </div>
          <Badge variant={hotel.connected ? "default" : "secondary"} className="shrink-0">
            {hotel.connected ? "Подключён" : "Отключён"}
          </Badge>
        </div>

        <div className="mt-4 space-y-1.5 text-xs text-muted-foreground">
          {hotel.phone ? (
            <p className="flex items-center gap-1.5 truncate">
              <Phone className="h-3.5 w-3.5" />
              {hotel.phone}
            </p>
          ) : null}
          {hotel.email ? (
            <p className="flex items-center gap-1.5 truncate">
              <Mail className="h-3.5 w-3.5" />
              {hotel.email}
            </p>
          ) : null}
        </div>

        {roles.length ? (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {roles.map(({ key, label, Icon }) => {
              const off = !hotel.connected || hotel.credentials[key].enabled === false;
              return (
                <span
                  key={key}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${off ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}
                >
                  <Icon className="h-3 w-3" />
                  {label}
                  {off ? " · выкл" : ""}
                </span>
              );
            })}
            {hotel.credentials.extras.length ? (
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                Доп.: {hotel.credentials.extras.filter((x) => hotel.connected && x.enabled).length}/
                {hotel.credentials.extras.length} активны
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="mt-auto pt-5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openHotel(hotel.id);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground"
          >
            Открыть панель
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </motion.div>
    );
  };

  const renderAddTile = (onClick: () => void, title: string, sub: string) => (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[220px] h-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed bg-card/40 p-5 text-center transition-all hover:-translate-y-0.5 hover:border-primary hover:bg-primary/5"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Plus className="h-7 w-7" />
      </span>
      <span className="text-base font-bold">{title}</span>
      <span className="max-w-[220px] text-xs text-muted-foreground">{sub}</span>
    </button>
  );

  const stats = [
    { label: "Всего отелей", value: hotels.length, Icon: Building2 },
    { label: "Подключено", value: connectedHotels.length, Icon: Link2 },
    { label: "Отключено", value: hotels.length - connectedHotels.length, Icon: Unlink },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/40">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold leading-tight">Superuser</p>
              <p className="text-xs text-muted-foreground">Главная панель отелей</p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant={arranging ? "default" : "outline"}
              onClick={() => {
                setArranging((a) => !a);
                setQuery("");
                setView("hotels");
              }}
              aria-pressed={arranging}
              title="Порядок отелей"
            >
              <GripVertical className="mr-1.5 h-4 w-4" />
              {arranging ? "Готово" : "Порядок отелей"}
            </Button>
            <Button
              variant={view === "registry" ? "default" : "outline"}
              onClick={() => setView((v) => (v === "registry" ? "hotels" : "registry"))}
            >
              <LayoutGrid className="mr-1.5 h-4 w-4" />
              {view === "registry" ? "Главная панель" : "Реестр отелей"}
            </Button>
            <Button onClick={() => openCreate()}>
              <Plus className="mr-1.5 h-4 w-4" />
              Новый отель
            </Button>
            <Button variant="ghost" onClick={() => setLogoutOpen(true)}>
              Выйти
            </Button>
          </div>
        </div>
      </header>

      {view === "registry" ? (
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <SuperuserHotels embedded />
        </div>
      ) : (
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Отели</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Выберите отель, чтобы открыть его панель управления. Данные отелей полностью
                изолированы.
              </p>
            </div>
            <div className="w-full max-w-xs">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск отеля…"
                className="rounded-xl"
              />
            </div>
          </div>

          <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {stats.map(({ label, value, Icon }) => (
              <div
                key={label}
                className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xl font-bold leading-none">{value}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
              </div>
            ))}
          </div>

          <AnimatePresence>
            {arranging ? (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mb-6 flex items-center gap-2 rounded-2xl border border-primary/40 bg-primary/5 px-4 py-3 text-sm font-medium text-primary"
              >
                <GripVertical className="h-4 w-4" />
                Перетаскивайте отели, чтобы менять порядок или переносить их между сетями и
                отдельными отелями.
              </motion.div>
            ) : null}
          </AnimatePresence>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={({ active }) => setActiveId(String(active.id))}
            onDragEnd={onDragEnd}
            onDragCancel={() => setActiveId(null)}
          >
            {chains.map(([chainName, list], ci) => {
              const isCollapsed = collapsed[chainName] && !arranging;
              const connectedCount = list.filter((h) => h.connected).length;
              const cities = Array.from(new Set(list.map((h) => h.city).filter(Boolean)));
              return (
                <motion.section
                  key={chainName}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(ci * 0.06, 0.3) }}
                  className="mb-8 overflow-hidden rounded-[2rem] border-2 border-primary/25 bg-card/60 shadow-sm"
                >
                  <div className="relative flex flex-wrap items-center gap-3 overflow-hidden bg-primary px-5 py-4 text-primary-foreground">
                    <span className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0_18px,rgb(255_255_255/0.07)_18px_36px)]" />
                    <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-foreground/15">
                      <Network className="h-5 w-5" />
                    </span>
                    <div className="relative min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] opacity-75">
                        Сеть отелей
                      </p>
                      <h2 className="truncate text-xl font-bold leading-tight">{chainName}</h2>
                    </div>
                    <div className="relative flex flex-wrap gap-1.5 text-xs font-medium">
                      <span className="rounded-full bg-primary-foreground/15 px-2.5 py-1">
                        {list.length} отел.
                      </span>
                      <span className="rounded-full bg-primary-foreground/15 px-2.5 py-1">
                        {connectedCount} подключено
                      </span>
                      {cities.length ? (
                        <span className="hidden rounded-full bg-primary-foreground/15 px-2.5 py-1 md:inline">
                          {cities.join(", ")}
                        </span>
                      ) : null}
                    </div>
                    <div className="relative ml-auto flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => openCreate(chainName)}>
                        <Plus className="mr-1 h-4 w-4" />
                        Отель в сеть
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const target = connectedCount !== list.length;
                          setChainAccess(list, target);
                          toast.success(
                            target
                              ? "Все отели сети и их пользователи подключены"
                              : "Все отели сети и их пользователи отключены",
                          );
                        }}
                      >
                        {connectedCount !== list.length ? (
                          <Link2 className="mr-1 h-4 w-4" />
                        ) : (
                          <Unlink className="mr-1 h-4 w-4" />
                        )}
                        {connectedCount !== list.length ? "Подключить все" : "Отключить все"}
                      </Button>
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-9 w-9"
                        onClick={() => setCollapsed((p) => ({ ...p, [chainName]: !p[chainName] }))}
                        aria-label="Свернуть"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform ${isCollapsed ? "-rotate-90" : ""}`}
                        />
                      </Button>
                    </div>
                  </div>
                  <AnimatePresence initial={false}>
                    {!isCollapsed ? (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                      >
                        <SortableContext
                          items={list.map(({ id }) => id)}
                          strategy={rectSortingStrategy}
                        >
                          <DropZone
                            chain={chainName}
                            active={arranging}
                            className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-4 border-l-4 border-primary/40 p-4 sm:p-5"
                          >
                            {list.map((hotel, i) => renderCard(hotel, i))}
                            {!arranging &&
                              renderAddTile(
                                () => openCreate(chainName),
                                "Добавить отель",
                                `Новый отель в сети «${chainName}»`,
                              )}
                          </DropZone>
                        </SortableContext>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </motion.section>
              );
            })}

            {chains.length && (singles.length || arranging) ? (
              <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
                <Building2 className="h-5 w-5 text-primary" />
                Отдельные отели
              </h2>
            ) : null}
            <SortableContext items={singles.map(({ id }) => id)} strategy={rectSortingStrategy}>
              <DropZone
                chain=""
                active={arranging}
                className={`grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-4 ${arranging ? "min-h-[160px] rounded-3xl border-2 border-dashed border-primary/30 p-4" : ""}`}
              >
                {singles.map((hotel, i) => renderCard(hotel, i))}
                {!arranging &&
                  renderAddTile(
                    () => openCreate(),
                    "Создать отель",
                    "Отдельный отель или сеть отелей",
                  )}
                {arranging && !singles.length ? (
                  <p className="col-span-full self-center text-center text-sm text-muted-foreground">
                    Перетащите сюда отель, чтобы сделать его отдельным
                  </p>
                ) : null}
              </DropZone>
            </SortableContext>
            <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(0.2,0.8,0.2,1)" }}>
              {activeId
                ? (() => {
                    const h = hotels.find(({ id }) => id === activeId);
                    return h ? (
                      <div className="rotate-2 scale-105 rounded-3xl shadow-2xl ring-2 ring-primary">
                        {renderCardBody(h, 0)}
                      </div>
                    ) : null;
                  })()
                : null}
            </DragOverlay>
          </DndContext>
        </main>
      )}

      <CreateHotelDialog
        open={createOpen}
        onOpenChange={(o) => {
          setCreateOpen(o);
          if (!o) setEditing(null);
        }}
        hotel={editing}
        onSubmit={handleCreate}
        presetChain={presetChain}
        existingChains={chains.map(([c]) => c)}
      />
      <LogoutDialog
        open={logoutOpen}
        onCancel={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false);
          logout();
          navigate({ to: "/login", replace: true });
        }}
      />
    </div>
  );
}
