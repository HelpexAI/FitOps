export interface GymPackage {
  id: string;
  name: string;
  fee: number;
  days: number;
}

export const DEFAULT_GYM_PACKAGES: GymPackage[] = [
  { id: "pkg-strength-cardio", name: "Monthly Strength + Cardio", fee: 4500, days: 30 },
  { id: "pkg-gym-only", name: "Monthly Gym Only", fee: 3500, days: 30 },
  { id: "pkg-ladies-cardio", name: "Ladies Cardio + Gym", fee: 4500, days: 30 },
  { id: "pkg-quarterly-pro", name: "Quarterly Pro", fee: 12000, days: 90 },
  { id: "pkg-pt-gym", name: "Personal Training + Gym", fee: 15000, days: 30 },
];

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
    return DEFAULT_GYM_PACKAGES;
  }

  const candidate = (rawTimings as { packages?: unknown }).packages;
  if (!Array.isArray(candidate) || candidate.length === 0) {
    return DEFAULT_GYM_PACKAGES;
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

  return cleaned.length > 0 ? cleaned : DEFAULT_GYM_PACKAGES;
}
