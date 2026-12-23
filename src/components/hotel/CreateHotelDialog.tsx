import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Building2,
  Upload,
  Trash2,
  MapPin,
  Phone,
  Mail,
  Globe,
  Home,
  Briefcase,
  Shield,
  Settings2,
  KeyRound,
  User,
  Network,
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  X,
  Eye,
  EyeOff,
  ChevronDown,
  Users,
  Crown,
  Link2,
  Unlink,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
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
import { Switch } from "@/components/ui/switch";
import { UnsavedCloseWarning } from "@/components/hotel/UnsavedCloseWarning";
import { withHotelAccess } from "@/lib/hotel-organization";
import {
  EMPTY_CREDENTIALS,
  listDirectors,
  useHotels,
  type ExtraCredential,
  type HotelCredentials,
  type HotelInput,
  type HotelRecord,
} from "@/contexts/HotelsContext";

const EMPTY: HotelInput = {
  name: "",
  city: "",
  address: "",
  phone: "",
  email: "",
  site: "",
  logo: "",
  connected: true,
  credentials: EMPTY_CREDENTIALS,
};

const strongPassword = (p: string) => p.length >= 12 && /[^\p{L}\p{N}\s]/u.test(p);

type RoleKey = Exclude<keyof HotelCredentials, "extras">;

const ROLE_DEFS: { key: RoleKey; label: string; hint: string; Icon: typeof Briefcase }[] = [
  { key: "director", label: "Директор", hint: "director_hotel", Icon: Briefcase },
  { key: "admin", label: "Администратор", hint: "admin_hotel", Icon: Shield },
  { key: "manager", label: "Менеджер", hint: "manager_hotel", Icon: Settings2 },
];

type FieldDef = {
  key: keyof Omit<HotelInput, "logo" | "connected" | "credentials">;
  label: string;
  placeholder: string;
  icon: typeof Building2;
  type?: string;
  full?: boolean;
  required?: boolean;
};

const FIELDS: FieldDef[] = [
  {
    key: "name",
    label: "Название отеля",
    placeholder: "Новый отель",
    icon: Building2,
    required: true,
  },
  { key: "city", label: "Город", placeholder: "Ташкент", icon: MapPin },
  { key: "address", label: "Адрес", placeholder: "ул. Амира Темура, 1", icon: Home },
  { key: "phone", label: "Телефон", placeholder: "+998 71 000-00-00", icon: Phone, type: "tel" },
  { key: "email", label: "E-mail", placeholder: "info@hotel.uz", icon: Mail, type: "email" },
  { key: "site", label: "Сайт", placeholder: "https://hotel.uz", icon: Globe },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hotel?: HotelRecord | null;
  onSubmit: (input: HotelInput) => void;
  /** Skip the type chooser and pre-fill a chain (e.g. "add hotel to chain"). */
  presetChain?: string;
  existingChains?: string[];
}

type Step = "choose" | "form";
type Kind = "single" | "chain";

/**
 * Creates (or edits) a hotel together with its own initial role credentials.
 * Superuser stays a global role and is intentionally not editable here.
 */
export function CreateHotelDialog({
  open,
  onOpenChange,
  hotel,
  onSubmit,
  presetChain,
  existingChains = [],
}: Props) {
  const [draft, setDraft] = useState<HotelInput>(EMPTY);
  const [step, setStep] = useState<Step>("choose");
  const [kind, setKind] = useState<Kind>("single");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const isEdit = !!hotel;
  const [saving, setSaving] = useState(false);
  const { hotels: allHotels } = useHotels();
  const [openRoles, setOpenRoles] = useState<Record<string, boolean>>({});
  const [accessOpen, setAccessOpen] = useState(false);
  const [allDirectorsOpen, setAllDirectorsOpen] = useState(false);
  const [showPw, setShowPw] = useState<Record<string, boolean>>({});

  const [ask, setAsk] = useState<{ title: string; message: string; run: () => void } | null>(null);
  const [closing, setClosing] = useState(false);
  const snapshot = useRef("");
  const requestClose = () => {
    if (saving) return;
    if (step === "form" && JSON.stringify(draft) !== snapshot.current) setClosing(true);
    else onOpenChange(false);
  };
  const askDelete = (who: string, run: () => void) =>
    setAsk({
      title: "Удалить пользователя?",
      message: `${who}: вход будет удалён после нажатия «${isEdit ? "Сохранить" : "Создать отель"}».`,
      run,
    });

  const creds = draft.credentials ?? EMPTY_CREDENTIALS;
  const extras = creds.extras ?? [];
  const allEnabled =
    draft.connected &&
    ROLE_DEFS.every(({ key }) => creds[key].enabled) &&
    extras.every((extra) => extra.enabled);

  const setExtras = (fn: (list: ExtraCredential[]) => ExtraCredential[]) =>
    setDraft((p) => {
      const c = p.credentials ?? EMPTY_CREDENTIALS;
      return { ...p, credentials: { ...c, extras: fn(c.extras ?? []) } };
    });
  const addExtra = (role: RoleKey) => {
    setOpenRoles((p) => ({ ...p, [role]: true }));
    setExtras((l) => [
      ...l,
      {
        id: `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        role,
        name: "",
        username: "",
        password: "",
        enabled: true,
      },
    ]);
  };
  const patchExtra = (id: string, patch: Partial<ExtraCredential>) =>
    setExtras((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const removeExtra = (id: string) => setExtras((l) => l.filter((x) => x.id !== id));

  // Every login in this form, for access toggles and duplicate checks.
  const allLogins = [
    ...ROLE_DEFS.map((r) => ({
      id: r.key,
      role: r.key,
      name: r.label,
      username: creds[r.key].username,
      enabled: creds[r.key].enabled !== false,
      main: true,
    })),
    ...extras.map((x) => ({
      id: x.id,
      role: x.role,
      name: x.name || ROLE_DEFS.find((r) => r.key === x.role)!.label,
      username: x.username,
      enabled: x.enabled,
      main: false,
    })),
  ].filter((l) => l.username.trim());
  const toggleLogin = (id: string, main: boolean, enabled: boolean) => {
    if (main) setCred(id as RoleKey, { enabled });
    else patchExtra(id, { enabled });
  };

  // Usernames must be unique across all hotels so sign-in is unambiguous.
  const takenElsewhere = new Set<string>(["superuser", "director", "admin", "manager"]);
  for (const h of allHotels) {
    if (hotel && h.id === hotel.id) continue;
    for (const r of ROLE_DEFS)
      if (h.credentials[r.key].username) takenElsewhere.add(h.credentials[r.key].username);
    for (const x of h.credentials.extras) if (x.username) takenElsewhere.add(x.username);
  }
  const counts = new Map<string, number>();
  for (const l of allLogins) {
    const u = l.username.trim().toLowerCase();
    counts.set(u, (counts.get(u) ?? 0) + 1);
  }
  const isDup = (u: string) => {
    const k = u.trim().toLowerCase();
    return !!k && (takenElsewhere.has(k) || (counts.get(k) ?? 0) > 1);
  };
  const hasDup = allLogins.some((l) => isDup(l.username));

  const group = kind === "chain" ? (draft.chain ?? "").trim().toLowerCase() : "";
  // Only directors of the same chain (or, for an individual hotel, of individual
  // hotels), including the directors being typed into this form.
  const selfId = hotel?.id ?? "__new__";
  const self = {
    ...draft,
    id: selfId,
    name: draft.name.trim() || "Этот отель",
    chain: (draft.chain ?? "").trim(),
    credentials: creds,
  } as HotelRecord;
  const directors = listDirectors([...allHotels.filter((h) => h.id !== selfId), self]).filter(
    (d) =>
      !d.system &&
      (d.hotelId === selfId ||
        ((kind === "single" || !!group) && d.chain.trim().toLowerCase() === group)),
  );
  const access = draft.directorAccess ?? [];
  const isOwn = (d: { hotelId: string }) => d.hotelId === selfId;
  const granted = access.filter(
    // An existing grant to the built-in director is kept.
    (u) => u === "director" || directors.some((d) => d.username === u && !isOwn(d)),
  );
  const shownDirectors = kind === "chain" || allDirectorsOpen ? directors : directors.slice(0, 4);
  // A new hotel needs director, admin and manager; every login needs a password.
  const configuredLogins = [...ROLE_DEFS.map((r) => creds[r.key]), ...extras].filter((c) =>
    c.username.trim(),
  );
  const missingPassword = configuredLogins.some((c) => !c.password && !c.hasPassword);
  const weakPassword = configuredLogins.some((c) => c.password && !strongPassword(c.password));
  // Staff are optional, but a password or name without a login would be lost.
  const missingLogin =
    ROLE_DEFS.some((r) => !creds[r.key].username.trim() && creds[r.key].password) ||
    extras.some((x) => !x.username.trim() && (x.password || x.name.trim()));
  const toggleDirector = (u: string, on: boolean) =>
    setDraft((p) => {
      const cur = new Set(p.directorAccess ?? []);
      if (on) cur.add(u);
      else cur.delete(u);
      return { ...p, directorAccess: Array.from(cur) };
    });

  useEffect(() => {
    if (!open) return;
    const next: HotelInput =
      hotel
        ? {
            ...EMPTY,
            ...hotel,
            credentials: hotel.credentials ?? EMPTY_CREDENTIALS,
            directorAccess: hotel.directorAccess ?? [],
          }
        : { ...EMPTY, credentials: EMPTY_CREDENTIALS, chain: presetChain ?? "" };
    setDraft(next);
    snapshot.current = JSON.stringify(next);
    setAsk(null);
    setClosing(false);
    setShowPw({});
    if (hotel) {
      setKind(hotel.chain ? "chain" : "single");
      setStep("form");
    } else if (presetChain) {
      setKind("chain");
      setStep("form");
    } else {
      setKind("single");
      setStep("choose");
    }
    setOpenRoles({});
    setAccessOpen(false);
    setAllDirectorsOpen(false);
  }, [open, hotel, presetChain]);

  const pickKind = (k: Kind) => {
    setKind(k);
    setDraft((p) => ({ ...p, chain: k === "chain" ? (p.chain ?? "") : "" }));
    setStep("form");
  };

  const setCred = (
    role: RoleKey,
    patch: Partial<{ username: string; password: string; enabled: boolean; hasPassword: boolean }>,
  ) => {
    setDraft((p) => ({
      ...p,
      credentials: {
        ...(p.credentials ?? EMPTY_CREDENTIALS),
        [role]: { ...(p.credentials ?? EMPTY_CREDENTIALS)[role], ...patch },
      },
    }));
  };

  const onLogoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readLogo(file, (logo) => setDraft((p) => ({ ...p, logo })));
    e.target.value = "";
  };

  const valid =
    draft.name.trim().length > 0 &&
    (kind === "single" || (draft.chain ?? "").trim().length > 0) &&
    !hasDup &&
    !missingPassword &&
    !weakPassword &&
    !missingLogin;

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : requestClose())}>
      <DialogContent className="w-[96vw] max-w-6xl max-h-[92dvh] overflow-y-auto rounded-3xl p-0"
        onInteractOutside={(e) => {
          if (ask || closing) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (ask || closing) e.preventDefault();
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {step === "choose" ? (
            <motion.div
              key="choose"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.25 }}
              className="p-6 sm:p-8"
            >
              <DialogHeader className="space-y-1 text-center sm:text-center">
                <DialogTitle className="text-2xl font-bold tracking-tight">
                  Что создаём?
                </DialogTitle>
                <DialogDescription>
                  Выберите формат: отдельный отель или сеть отелей под одним брендом.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  {
                    k: "single" as const,
                    title: "Отдельный отель",
                    desc: "Один независимый отель со своим рабочим пространством.",
                    Icon: Building2,
                  },
                  {
                    k: "chain" as const,
                    title: "Сеть отелей",
                    desc: "Несколько отелей, объединённых под общим названием сети.",
                    Icon: Network,
                  },
                ].map(({ k, title, desc, Icon }, i) => (
                  <motion.button
                    key={k}
                    type="button"
                    onClick={() => pickKind(k)}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: 0.08 + i * 0.08,
                      type: "spring",
                      stiffness: 260,
                      damping: 22,
                    }}
                    whileHover={{ y: -6 }}
                    whileTap={{ scale: 0.97 }}
                    className="group relative flex flex-col items-start overflow-hidden rounded-3xl border-2 bg-card p-6 text-left shadow-sm transition-colors hover:border-primary hover:shadow-xl"
                  >
                    <span className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/10 transition-transform duration-500 group-hover:scale-[2.2]" />
                    <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      {k === "chain" ? (
                        <span className="relative">
                          <Building2 className="h-7 w-7" />
                          <Building2 className="absolute -right-3 -top-2 h-4 w-4 opacity-70" />
                        </span>
                      ) : (
                        <Icon className="h-7 w-7" />
                      )}
                    </span>
                    <span className="relative mt-5 text-lg font-bold">{title}</span>
                    <span className="relative mt-1 text-sm text-muted-foreground">{desc}</span>
                    <span className="relative mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                      Выбрать
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.25 }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!valid || saving) return;
                setSaving(true);
                try {
                  const id =
                    hotel?.id ??
                    `htl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
                  const logo = await storeLogo(id, draft.logo);
                  onSubmit({ ...draft, id, logo, directorAccess: granted });
                  onOpenChange(false);
                } catch (error) {
                  console.error(error);
                  toast.error("Не удалось загрузить логотип");
                } finally {
                  setSaving(false);
                }
              }}
            >
              <DialogHeader className="space-y-1 border-b px-6 py-5">
                <DialogTitle className="flex items-center gap-2 text-xl font-bold">
                  <Building2 className="h-5 w-5 text-primary" />
                  {isEdit ? "Изменить отель" : kind === "chain" ? "Отель в сети" : "Новый отель"}
                </DialogTitle>
                <DialogDescription>
                  {isEdit
                    ? "Обновите данные отеля и доступы его сотрудников."
                    : "Отель получает собственное изолированное рабочее пространство: номера, брони, гости и сотрудники не пересекаются с другими отелями."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6 px-6 py-5">
                {kind === "chain" ? (
                  <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4">
                    <Label
                      htmlFor="hotel-chain"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold"
                    >
                      <Network className="h-3.5 w-3.5 text-primary" />
                      Название сети отелей <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="hotel-chain"
                      value={draft.chain ?? ""}
                      placeholder="Например: Hilton Uzbekistan"
                      onChange={(e) => setDraft((p) => ({ ...p, chain: e.target.value }))}
                      className="rounded-xl bg-background"
                    />
                    {existingChains.length ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {existingChains.map((c) => {
                          const active =
                            (draft.chain ?? "").trim().toLowerCase() === c.toLowerCase();
                          return (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setDraft((p) => ({ ...p, chain: c }))}
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:border-primary"}`}
                            >
                              {active ? <Check className="h-3 w-3" /> : null}
                              {c}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                    <p className="mt-2 text-xs text-muted-foreground">
                      Отели с одинаковым названием сети объединяются в одну группу.
                    </p>
                  </div>
                ) : null}
                {/* Logo */}
                <div className="flex items-center gap-4">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-muted">
                    {draft.logo ? (
                      <img src={draft.logo} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Building2 className="h-8 w-8 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept={LOGO_TYPES}
                      className="hidden"
                      onChange={onLogoChange}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileRef.current?.click()}
                    >
                      <Upload className="mr-1.5 h-4 w-4" />
                      Логотип
                    </Button>
                    {draft.logo ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDraft((p) => ({ ...p, logo: "" }))}
                      >
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        Убрать
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Details */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {FIELDS.map(({ key, label, placeholder, icon: Icon, type, full, required }) => (
                    <div key={key} className={full ? "sm:col-span-2 lg:col-span-3" : undefined}>
                      <Label
                        htmlFor={`hotel-${key}`}
                        className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold"
                      >
                        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                        {label}
                        {required ? <span className="text-destructive">*</span> : null}
                      </Label>
                      <Input
                        id={`hotel-${key}`}
                        type={type ?? "text"}
                        value={draft[key]}
                        placeholder={placeholder}
                        onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                        className="rounded-xl px-2.5"
                      />
                    </div>
                  ))}
                </div>

                {/* Credentials */}
                <div className="space-y-3 rounded-2xl border bg-muted/30 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <KeyRound className="h-4 w-4 text-primary" />
                    <p className="text-sm font-semibold">Роли и доступы отеля</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="ml-auto gap-1.5"
                      onClick={() => setDraft((current) => withHotelAccess(current, !allEnabled))}
                    >
                      {allEnabled ? <Unlink className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
                      {allEnabled ? "Отключить всех" : "Подключить всех"}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Эти логины работают только в этом отеле. Роль superuser остаётся глобальной.
                  </p>
                  {ROLE_DEFS.map(({ key, label, hint, Icon }) => {
                    const roleExtras = extras.filter((x) => x.role === key);
                    const isOpen = !!openRoles[key];
                    const mainUser = creds[key].username;
                    return (
                      <div
                        key={key}
                        className={`rounded-xl border bg-card/60 p-2.5 ${creds[key].enabled === false ? "opacity-60" : ""}`}
                      >
                        <div className="mb-2 flex items-center gap-1.5 text-sm font-medium">
                          <Icon className="h-4 w-4 text-muted-foreground" />
                          <span className="truncate">{label}</span>
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                            По умолчанию
                          </span>
                          <div className="ml-auto flex items-center gap-2">
                            <span className="text-[11px] text-muted-foreground">
                              {creds[key].enabled === false ? "Вход запрещён" : "Вход разрешён"}
                            </span>
                            <Switch
                              checked={creds[key].enabled !== false}
                              onCheckedChange={(v) => setCred(key, { enabled: v })}
                              aria-label={`Доступ: ${label}`}
                            />
                            {mainUser ? (
                              <button
                                type="button"
                                onClick={() =>
                                  askDelete(`${label} ${mainUser}`, () =>
                                    setCred(key, { username: "", password: "", hasPassword: false }),
                                  )
                                }
                                className="text-muted-foreground hover:text-destructive"
                                aria-label={`Удалить: ${label}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                roleExtras.length
                                  ? setOpenRoles((p) => ({ ...p, [key]: !p[key] }))
                                  : addExtra(key)
                              }
                              className="flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-lg bg-primary/10 px-1.5 text-xs font-bold text-primary transition hover:bg-primary hover:text-primary-foreground"
                              title={`Дополнительные пользователи: ${label}`}
                              aria-label={`Добавить пользователя: ${label}`}
                            >
                              <Plus
                                className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-45" : ""}`}
                              />
                              {roleExtras.length ? <span>{roleExtras.length}</span> : null}
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <span className="mb-1 inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                              <User className="h-3 w-3" /> Логин
                            </span>
                            <Input
                              value={mainUser}
                              placeholder={hint}
                              autoComplete="off"
                              onChange={(e) => setCred(key, { username: e.target.value })}
                              className={`rounded-xl bg-card ${isDup(mainUser) ? "border-destructive" : ""}`}
                            />
                          </div>
                          <div>
                            <span className="mb-1 inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                              <KeyRound className="h-3 w-3" /> Пароль
                            </span>
                            <div className="relative">
                            <Input
                              type={showPw[key] ? "text" : "password"}
                              value={creds[key].password}
                              placeholder={
                                creds[key].hasPassword ? "•••••••• сохранён · новый заменит" : "Пароль"
                              }
                              autoComplete="new-password"
                              maxLength={128}
                              onChange={(e) => setCred(key, { password: e.target.value })}
                              className="rounded-xl bg-card pr-9"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPw((p) => ({ ...p, [key]: !p[key] }))}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
                              aria-label={showPw[key] ? "Скрыть пароль" : "Показать пароль"}
                            >
                              {showPw[key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                            </div>
                          </div>
                        </div>
                        {isDup(mainUser) ? (
                          <p className="mt-1 text-[11px] text-destructive">Этот логин уже занят.</p>
                        ) : null}

                        <AnimatePresence initial={false}>
                          {isOpen ? (
                            <motion.div
                              key="extras"
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.22 }}
                              className="overflow-hidden"
                            >
                              <div className="mt-2.5 space-y-2 border-t pt-2.5">
                                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                                  Дополнительные пользователи · {label}
                                </p>
                                {roleExtras.length === 0 ? (
                                  <p className="text-xs text-muted-foreground">Пока никого нет.</p>
                                ) : null}
                                {roleExtras.map((x) => (
                                  <motion.div
                                    key={x.id}
                                    layout
                                    initial={{ opacity: 0, y: -6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className={`grid grid-cols-1 gap-2 rounded-xl border bg-background p-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end ${x.enabled ? "" : "opacity-60"}`}
                                  >
                                    <div>
                                      <span className="mb-1 inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                        <User className="h-3 w-3" /> Имя
                                      </span>
                                      <Input
                                        value={x.name}
                                        placeholder="Имя"
                                        onChange={(e) => patchExtra(x.id, { name: e.target.value })}
                                        className="h-9 rounded-lg bg-card"
                                      />
                                    </div>
                                    <div>
                                      <span className="mb-1 inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                        <User className="h-3 w-3" /> Логин
                                      </span>
                                      <Input
                                        value={x.username}
                                        placeholder="Логин"
                                        autoComplete="off"
                                        onChange={(e) =>
                                          patchExtra(x.id, { username: e.target.value })
                                        }
                                        className={`h-9 rounded-lg bg-card ${isDup(x.username) ? "border-destructive" : ""}`}
                                      />
                                    </div>
                                    <div>
                                      <span className="mb-1 inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                        <KeyRound className="h-3 w-3" /> Пароль
                                      </span>
                                      <div className="relative">
                                        <Input
                                          type={showPw[x.id] ? "text" : "password"}
                                          value={x.password}
                                          placeholder={
                                            x.hasPassword ? "•••••• (оставьте пустым)" : "Пароль"
                                          }
                                          autoComplete="new-password"
                                          onChange={(e) =>
                                            patchExtra(x.id, { password: e.target.value.slice(0, 128) })
                                          }
                                          className="h-9 rounded-lg bg-card pr-9"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setShowPw((p) => ({ ...p, [x.id]: !p[x.id] }))
                                          }
                                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                          aria-label="Показать пароль"
                                        >
                                          {showPw[x.id] ? (
                                            <EyeOff className="h-3.5 w-3.5" />
                                          ) : (
                                            <Eye className="h-3.5 w-3.5" />
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-end gap-2">
                                      <Switch
                                        checked={x.enabled}
                                        onCheckedChange={(v) => patchExtra(x.id, { enabled: v })}
                                        aria-label="Доступ включён"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          askDelete(`${label} ${x.username || x.name}`, () =>
                                            removeExtra(x.id),
                                          )
                                        }
                                        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                                        aria-label="Удалить пользователя"
                                      >
                                        <X className="h-4 w-4" />
                                      </button>
                                    </div>
                                    {isDup(x.username) ? (
                                      <p className="text-[11px] text-destructive sm:col-span-4">
                                        Этот логин уже занят.
                                      </p>
                                    ) : null}
                                  </motion.div>
                                ))}
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="w-full rounded-lg border-dashed"
                                  onClick={() => addExtra(key)}
                                >
                                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Добавить:{" "}
                                  {label.toLowerCase()}
                                </Button>
                              </div>
                            </motion.div>
                          ) : null}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>

                {/* Staff access */}
                <div className="overflow-hidden rounded-2xl border">
                  <button
                    type="button"
                    onClick={() => setAccessOpen((v) => !v)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-muted/40"
                  >
                    <div>
                      <p className="text-sm font-semibold">Доступы сотрудников</p>
                      <p className="text-xs text-muted-foreground">
                        Управление доступом сотрудников ·{" "}
                        {allLogins.filter((l) => l.enabled).length}/{allLogins.length} активны
                      </p>
                    </div>
                    <span className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                      <Users className="h-3.5 w-3.5" />
                      Доступы
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${accessOpen ? "rotate-180" : ""}`}
                      />
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {accessOpen ? (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-1.5 border-t bg-muted/20 p-3">
                          {allLogins.length === 0 ? (
                            <p className="px-1 py-3 text-center text-xs text-muted-foreground">
                              Сначала добавьте логины сотрудников выше.
                            </p>
                          ) : (
                            allLogins.map((l) => {
                              const RIcon = ROLE_DEFS.find((r) => r.key === l.role)!.Icon;
                              return (
                                <div
                                  key={l.id}
                                  className="flex items-center gap-3 rounded-xl bg-card px-3 py-2.5"
                                >
                                  <span
                                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${l.enabled ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
                                  >
                                    <RIcon className="h-4 w-4" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium">{l.username}</p>
                                    <p className="truncate text-[11px] text-muted-foreground">
                                      {l.name} · {l.enabled ? "вход разрешён" : "вход запрещён"}
                                    </p>
                                  </div>
                                  <Switch
                                    checked={l.enabled}
                                    onCheckedChange={(v) => toggleLogin(l.id, l.main, v)}
                                  />
                                </div>
                              );
                            })
                          )}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>

                {/* Directors with access */}
                <div className="space-y-2.5 rounded-2xl border p-4">
                  <div className="flex items-center gap-2">
                    <Crown className="h-4 w-4 text-primary" />
                    <p className="text-sm font-semibold">Директора с доступом</p>
                    {granted.length ? (
                      <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                        {granted.length}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {kind === "chain" ? "Директора этой сети." : "Директора отдельных отелей."}{" "}
                    Отмеченные увидят этот отель в своём выпадающем списке.
                  </p>
                  {directors.length === 0 ? (
                    <p className="py-2 text-center text-xs text-muted-foreground">
                      Директоров пока нет.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {shownDirectors.map((d) => {
                        const on = isOwn(d) || access.includes(d.username);
                        return (
                          <button
                            key={d.username}
                            type="button"
                            disabled={isOwn(d)}
                            onClick={() => toggleDirector(d.username, !on)}
                            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${on ? "border-primary bg-primary/5" : "hover:bg-muted/40"}`}
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${on ? "border-primary bg-primary text-primary-foreground" : ""}`}
                            >
                              {on ? <Check className="h-3.5 w-3.5" /> : null}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">
                                {d.username}
                              </span>
                              <span className="block truncate text-[11px] text-muted-foreground">
                                {d.label} · {d.hotelName}
                                {isOwn(d) ? " · свой отель" : ""}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {kind === "single" && directors.length > 4 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full rounded-lg"
                      onClick={() => setAllDirectorsOpen((v) => !v)}
                    >
                      {allDirectorsOpen ? "Свернуть" : `Ещё директора (${directors.length - 4}) ▾`}
                    </Button>
                  ) : null}
                </div>
                {missingPassword || missingLogin || weakPassword ? (
                  <p className="text-xs text-destructive">
                    У каждого указанного пользователя должны быть логин и пароль. Новый пароль — не менее 12 символов, включая хотя бы один специальный (например ! @ # $).
                  </p>
                ) : null}
              </div>

              <DialogFooter className="gap-2 border-t px-6 py-4">
                {!isEdit && !presetChain ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="sm:mr-auto"
                    onClick={() => setStep("choose")}
                  >
                    <ArrowLeft className="mr-1.5 h-4 w-4" />
                    Назад
                  </Button>
                ) : null}
                <Button type="button" variant="outline" onClick={requestClose}>
                  Отмена
                </Button>
                <Button type="submit" disabled={!valid || saving}>
                  {isEdit ? "Сохранить" : "Создать отель"}
                </Button>
              </DialogFooter>
            </motion.form>
          )}
        </AnimatePresence>
        <UnsavedCloseWarning
          open={!!ask}
          title={ask?.title ?? ""}
          message={ask?.message ?? ""}
          discardLabel="Да, удалить"
          onCancel={() => setAsk(null)}
          onDiscard={() => {
            ask?.run();
            setAsk(null);
          }}
        />
        <UnsavedCloseWarning
          open={closing}
          title="Закрыть без сохранения?"
          message="Изменения не сохранены и будут потеряны."
          discardLabel="Да, закрыть"
          onCancel={() => setClosing(false)}
          onDiscard={() => {
            setClosing(false);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
