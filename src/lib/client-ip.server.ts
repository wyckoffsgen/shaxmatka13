/** Validate and normalize a client IP supplied by a trusted reverse proxy. */
export function isValidIpAddress(value: string): boolean {
  const candidate = value.trim();
  if (!candidate || candidate.length > 45) return false;

  if (candidate.includes(".")) {
    const parts = candidate.split(".");
    return (
      parts.length === 4 &&
      parts.every(
        (part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255,
      )
    );
  }

  if (
    !candidate.includes(":") ||
    candidate.includes(":::") ||
    !/^[0-9a-fA-F:]+$/.test(candidate)
  ) return false;
  if ((candidate.match(/::/g) ?? []).length > 1) return false;
  const groups = candidate.split(":").filter(Boolean);
  if (groups.some((group) => group.length > 4)) return false;
  return candidate.includes("::") ? groups.length <= 7 : groups.length === 8;
}

export function getTrustedClientIp(request: Request): string | null {
  const candidates = [
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-real-ip"),
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  ];
  return candidates.find((value) => !!value && isValidIpAddress(value))?.trim() ?? null;
}
