import { toast } from "sonner";
import { supabase, SESSION_TOKEN_KEY } from "@/integrations/supabase/client";
import { createLogoUploadUrl } from "@/lib/logo.functions";

export const LOGO_TYPES = "image/png,image/jpeg,image/webp,image/gif";
const MAX_BYTES = 20 * 1024 * 1024;

/** Validates the chosen file and returns a local preview (data URL). */
export function readLogo(file: File, onReady: (dataUrl: string) => void) {
  if (!LOGO_TYPES.split(",").includes(file.type))
    return void toast.error("Выберите картинку PNG, JPG, WEBP или GIF");
  if (file.size > MAX_BYTES) return void toast.error("Максимальный размер логотипа — 20 МБ");
  const reader = new FileReader();
  reader.onload = () => onReady(String(reader.result || ""));
  reader.readAsDataURL(file);
}

/** Uploads a new logo to the hotel's own folder (replacing the old one) and returns its URL. */
export async function storeLogo(hotelId: string, logo: string): Promise<string> {
  if (!logo.startsWith("data:")) return logo; // unchanged or removed
  const blob = await (await fetch(logo)).blob();
  const session = sessionStorage.getItem(SESSION_TOKEN_KEY) ?? "";
  const { path, token } = await createLogoUploadUrl({ data: { hotelId, session } });
  const bucket = supabase.storage.from("hotel-logos");
  const { error } = await bucket.uploadToSignedUrl(path, token, blob, {
    contentType: blob.type,
    upsert: true,
  });
  if (error) throw error;
  return `${bucket.getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
}
