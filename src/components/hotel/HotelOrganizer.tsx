import { useState } from "react";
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
  useSortable,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowUp, Building2, GripVertical, Network, Save } from "lucide-react";
import { useHotels, type HotelRecord } from "@/contexts/HotelsContext";
import { moveHotelPlacement, type HotelPlacement } from "@/lib/hotel-organization";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

function HotelRow({
  hotel,
  placement,
  groups,
  onMove,
  onStep,
  first,
  last,
}: {
  hotel: HotelRecord;
  placement: HotelPlacement;
  groups: string[];
  onMove: (chain: string) => void;
  onStep: (direction: number) => void;
  first: boolean;
  last: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: hotel.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 transition-shadow hover:shadow-md ${isDragging ? "opacity-30" : ""}`}
    >
      <Button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        variant="ghost"
        size="icon"
        className="h-8 w-8 shrink-0 touch-none cursor-grab active:cursor-grabbing"
        aria-label={`Переместить ${hotel.name}`}
        title="Переместить отель"
      >
        <GripVertical className="h-4 w-4" />
      </Button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{hotel.name || "Без названия"}</p>
        <p className="truncate text-xs text-muted-foreground">{hotel.city || "—"}</p>
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={first}
          onClick={() => onStep(-1)}
          aria-label={`Выше: ${hotel.name}`}
          title="Выше"
        >
          <ArrowUp className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={last}
          onClick={() => onStep(1)}
          aria-label={`Ниже: ${hotel.name}`}
          title="Ниже"
        >
          <ArrowDown className="h-4 w-4" />
        </Button>
      </div>
      <Select
        value={placement.chain || "__single"}
        onValueChange={(value) => onMove(value === "__single" ? "" : value)}
      >
        <SelectTrigger className="w-full sm:w-44" aria-label={`Группа: ${hotel.name}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__single">Отдельные отели</SelectItem>
          {groups.filter(Boolean).map((chain) => (
            <SelectItem key={chain} value={chain}>
              {chain}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function HotelGroup({
  chain,
  children,
  count,
}: {
  chain: string;
  children: React.ReactNode;
  count: number;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `group:${chain}`, data: { chain } });
  const reducedMotion = useReducedMotion();
  return (
    <motion.section
      layout={!reducedMotion}
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      ref={setNodeRef}
      className={`min-w-0 rounded-lg border p-3 transition-colors ${isOver ? "border-primary bg-primary/5" : "border-border bg-muted/20"}`}
    >
      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
        {chain ? (
          <Network className="h-4 w-4 text-primary" />
        ) : (
          <Building2 className="h-4 w-4 text-muted-foreground" />
        )}
        <span className="min-w-0 flex-1 break-words">{chain || "Отдельные отели"}</span>
        <span className="text-xs text-muted-foreground">{count}</span>
      </h3>
      <div className="min-h-20 space-y-2">
        {children}
        {!count && (
          <div className="flex min-h-20 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
            Нет отелей
          </div>
        )}
      </div>
    </motion.section>
  );
}

export function HotelOrganizer({ onClose }: { onClose: () => void }) {
  const { hotels, organizeHotels } = useHotels();
  const [placements, setPlacements] = useState<HotelPlacement[]>(() =>
    hotels.map(({ id, chain }) => ({ id, chain })),
  );
  const [groups] = useState(() => {
    const chains = new Map<string, string>();
    hotels.forEach(({ chain }) => {
      if (chain) chains.set(chain.toLowerCase(), chain);
    });
    return ["", ...chains.values()];
  });
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const dirty =
    JSON.stringify(placements) !== JSON.stringify(hotels.map(({ id, chain }) => ({ id, chain })));
  const activeHotel = hotels.find(({ id }) => id === activeId);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over) return;
    const target = placements.find(({ id }) => id === over.id);
    const chain = target?.chain ?? over.data.current?.chain;
    if (typeof chain !== "string") return;
    setPlacements((current) => moveHotelPlacement(current, String(active.id), chain, target?.id));
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-5xl p-0" aria-describedby={undefined}>
        <DialogHeader className="border-b px-6 py-5 pr-12">
          <DialogTitle className="flex items-center gap-2">
            <GripVertical className="h-5 w-5 text-primary" />
            Порядок отелей
          </DialogTitle>
        </DialogHeader>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={({ active }) => setActiveId(String(active.id))}
          onDragEnd={onDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <div className="grid max-h-[65dvh] grid-cols-1 items-start gap-4 overflow-y-auto px-5 py-2 lg:grid-cols-2">
            {groups.map((chain) => {
              const list = placements.filter(
                (placement) => placement.chain.toLowerCase() === chain.toLowerCase(),
              );
              return (
                <HotelGroup key={chain} chain={chain} count={list.length}>
                  <SortableContext
                    items={list.map(({ id }) => id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {list.map((placement, index) => {
                      const hotel = hotels.find(({ id }) => id === placement.id);
                      if (!hotel) return null;
                      return (
                        <HotelRow
                          key={hotel.id}
                          hotel={hotel}
                          placement={placement}
                          groups={groups}
                          first={index === 0}
                          last={index === list.length - 1}
                          onMove={(target) =>
                            setPlacements((current) =>
                              moveHotelPlacement(current, hotel.id, target),
                            )
                          }
                          onStep={(direction) => {
                            const target = list[index + direction];
                            if (!target) return;
                            setPlacements((current) => {
                              const next = [...current];
                              const a = next.findIndex(({ id }) => id === hotel.id);
                              const b = next.findIndex(({ id }) => id === target.id);
                              if (a < 0 || b < 0) return current;
                              [next[a], next[b]] = [next[b], next[a]];
                              return next;
                            });
                          }}
                        />
                      );
                    })}
                  </SortableContext>
                </HotelGroup>
              );
            })}
          </div>
          <DragOverlay>
            {activeHotel ? (
              <div className="scale-105 rotate-1 rounded-lg border border-primary bg-card p-4 text-sm font-bold shadow-2xl">
                {activeHotel.name}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
        <DialogFooter className="border-t px-5 py-4">
          <Button variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button
            disabled={!dirty}
            onClick={() => {
              organizeHotels(placements);
              toast.success("Порядок отелей обновлён");
              onClose();
            }}
          >
            <Save className="mr-2 h-4 w-4" />
            Сохранить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
