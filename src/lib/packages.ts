export interface GymPackage {
  id: string;
  name: string;
  fee: number;
  days: number;
}

export function makePackageId(name: string, index = 0): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return `pkg-${slug || "plan"}-${index + 1}`;
}

export function resolveBranchPackages(rawTimings: unknown): GymPackage[] {
  if (!rawTimings || typeof rawTimings !== "object") {
    return [];
  }

  const candidate = (rawTimings as { packages?: unknown }).packages;
  if (!Array.isArray(candidate) || candidate.length === 0) {
    return [];
  }

  const cleaned: GymPackage[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < candidate.length; i++) {
    const item = candidate[i];
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    const fee = Number(raw.fee);
    const days = Number(raw.days);
    if (!name || !Number.isFinite(fee) || fee < 0 || !Number.isFinite(days) || days < 1) {
      continue;
    }

    let id =
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id.trim()
        : makePackageId(name, i);
    if (seenIds.has(id)) {
      id = `${id}-${i + 1}`;
    }
    seenIds.add(id);

    cleaned.push({
      id,
      name,
      fee: Math.round(fee),
      days: Math.round(days),
    });
  }

  return cleaned;
}
