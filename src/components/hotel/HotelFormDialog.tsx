import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Building2, Upload, Trash2, Check } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { LOGO_TYPES, readLogo, storeLogo } from "@/lib/logo";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { HotelInput, HotelRecord } from "@/contexts/HotelsContext";

const EMPTY: HotelInput = {
  name: "",
  city: "",
  address: "",
  phone: "",
  email: "",
  site: "",
  logo: "",
  connected: true,
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hotel?: HotelRecord | null;
  onSubmit: (input: Partial<HotelInput>) => void;
}

type FieldDef = {
  key: keyof Omit<HotelInput, "logo" | "connected" | "credentials">;
  label: string;
  placeholder: string;
  type?: string;
  full?: boolean;
  required?: boolean;
};

const FIELDS: FieldDef[] = [
  { key: "name", label: "Название отеля", placeholder: "Отель Саёхат", full: true, required: true },
  { key: "city", label: "Город", placeholder: "Ташкент" },
  { key: "address", label: "Адрес", placeholder: "ул. Амира Темура, 1" },
  { key: "phone", label: "Телефон", placeholder: "+998 71 000-00-00", type: "tel" },
  { key: "email", label: "E-mail", placeholder: "info@hotel.uz", type: "email" },
  { key: "site", label: "Сайт", placeholder: "https://hotel.uz", full: true },
];

export function HotelFormDialog({ open, onOpenChange, hotel, onSubmit }: Props) {
  const [draft, setDraft] = useState<HotelInput>(EMPTY);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const isEdit = !!hotel;
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(hotel ? { ...EMPTY, ...hotel } : EMPTY);
  }, [open, hotel]);

  const onLogoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readLogo(file, (logo) => setDraft((p) => ({ ...p, logo })));
    e.target.value = "";
  };

  const valid = draft.name.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92dvh] overflow-y-auto rounded-3xl p-0">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!valid || saving) return;
            setSaving(true);
            try {
              // Only this window's fields are sent, so access and chain are never overwritten.
              const { name, city, address, phone, email, site } = draft;
              const logo = hotel ? await storeLogo(hotel.id, draft.logo) : draft.logo;
              onSubmit({ name, city, address, phone, email, site, logo });
              onOpenChange(false);
            } catch (error) {
              console.error(error);
              toast.error("Не удалось загрузить логотип");
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="bg-gradient-to-r from-[hsl(265_85%_55%)] to-[hsl(280_85%_60%)] px-5 py-5 sm:px-6 text-white">
            <DialogHeader className="text-left">
              <DialogTitle className="flex items-center gap-2 text-lg font-black text-white">
                <Building2 className="h-5 w-5" />
                {isEdit ? "Редактировать отель" : "Добавить отель"}
              </DialogTitle>
              <DialogDescription className="text-white/80">
                {isEdit
                  ? "Измените данные отеля. Изменения увидят все пользователи."
                  : "Новый отель появится в списке и, если подключён, в панели директора."}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="grid gap-5 p-5 sm:p-6 md:grid-cols-[180px_1fr]">
            <div className="rounded-2xl border border-border bg-muted/30 p-3">
              <Label className="text-[10px] font-black uppercase tracking-[0.14em] text-muted-foreground">
                Логотип
              </Label>
              <div className="mt-2 flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-background">
                {draft.logo ? (
                  <img src={draft.logo} alt="Logo" className="h-full w-full object-contain" />
                ) : (
                  <Building2 className="h-10 w-10 text-muted-foreground/40" />
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept={LOGO_TYPES}
                className="hidden"
                onChange={onLogoChange}
              />
              <div className="mt-3 flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="flex-1 gap-1.5"
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" /> Загрузить
                </Button>
                {draft.logo && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="px-2"
                    onClick={() => setDraft((p) => ({ ...p, logo: "" }))}
                    aria-label="Удалить логотип"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map(({ key, label, placeholder, type, full, required }) => (
                <div key={key} className={full ? "sm:col-span-2" : ""}>
                  <Label
                    htmlFor={`hotel-${key}`}
                    className="text-[10px] font-black uppercase tracking-[0.14em] text-muted-foreground"
                  >
                    {label}
                    {required && <span className="text-destructive"> *</span>}
                  </Label>
                  <div className="mt-1.5">
                    <Input
                      id={`hotel-${key}`}
                      type={type ?? "text"}
                      value={draft[key]}
                      placeholder={placeholder}
                      required={required}
                      onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                      className="h-11 rounded-xl"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <DialogFooter className="gap-2 border-t border-border bg-muted/20 px-5 py-4 sm:px-6">
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl"
              onClick={() => onOpenChange(false)}
            >
              Отмена
            </Button>
            <Button
              type="submit"
              disabled={!valid || saving}
              className="h-11 gap-1.5 rounded-xl bg-gradient-to-r from-[hsl(265_85%_55%)] to-[hsl(280_85%_60%)] text-white shadow-md shadow-purple-500/30"
            >
              <Check className="h-4 w-4" /> {isEdit ? "Сохранить" : "Добавить отель"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
