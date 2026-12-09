import type { GymPackage } from "@/lib/packages";

export type ShiftGender = "MALE" | "FEMALE";

export type ShiftPolicy = "LADIES_ONLY" | "GENTS_ONLY" | "MIXED";

export interface ShiftSlot {
  label?: string;
  start: string; // HH:MM (24h)
  end: string;   // HH:MM (24h)
  policy: ShiftPolicy;
}

export interface BranchWeeklyTimings {
  timezone?: string;
  enforceGenderShifts?: boolean;
  attendanceFullScreen?: boolean;
  packages?: GymPackage[];
  mondayToSaturday?: {
    morning?: ShiftSlot;
    evening?: ShiftSlot;
  };
  sunday?: {
    status?: "CLOSED" | "REDUCED" | "REGULAR";
    note?: string;
    morning?: ShiftSlot;
    evening?: ShiftSlot;
  };
}

export interface ShiftEvaluationResult {
  allowed: boolean;
  activeShiftLabel: string;
  activePolicy: ShiftPolicy | "CLOSED" | "OFF_HOURS";
  reason?: string;
}

function parseHHMM(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

function getLocalClock(now: Date, timeZone: string): {
  isSunday: boolean;
  minutes: number;
  formattedTime: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hourRaw = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const hour = hourRaw === 24 ? 0 : hourRaw;

  return {
    isSunday: weekday.toLowerCase().startsWith("sun"),
    minutes: hour * 60 + minute,
    formattedTime: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

function matchSlot(
  minutes: number,
  slots: Array<ShiftSlot | undefined>
): ShiftSlot | null {
  for (const slot of slots) {
    if (!slot) continue;
    const start = parseHHMM(slot.start);
    const end = parseHHMM(slot.end);
    if (start >= 0 && end > start && minutes >= start && minutes < end) {
      return slot;
    }
  }
  return null;
}

export function evaluateBranchShift(
  rawTimings: unknown,
  enforceBranchFlag: boolean,
  memberGender: ShiftGender,
  now: Date = new Date()
): ShiftEvaluationResult {
  const timings = (
    rawTimings && typeof rawTimings === "object" ? rawTimings : {}
  ) as BranchWeeklyTimings;

  const enforce = enforceBranchFlag && timings.enforceGenderShifts !== false;
  const tz = timings.timezone ?? "Asia/Karachi";
  const clock = getLocalClock(now, tz);

  if (clock.isSunday && timings.sunday?.status === "CLOSED") {
    return {
      allowed: !enforce,
      activeShiftLabel: "Sunday Closed",
      activePolicy: "CLOSED",
      reason:
        timings.sunday.note ??
        "Branch is closed on Sunday for weekly maintenance.",
    };
  }

  const slotSource =
    clock.isSunday && timings.sunday?.morning
      ? [timings.sunday.morning, timings.sunday.evening]
      : [timings.mondayToSaturday?.morning, timings.mondayToSaturday?.evening];

  const activeSlot = matchSlot(clock.minutes, slotSource);
  if (!activeSlot) {
    return {
      allowed: !enforce,
      activeShiftLabel: `Off Hours (${clock.formattedTime})`,
      activePolicy: "OFF_HOURS",
      reason: `No active gym shift at ${clock.formattedTime} (${tz}).`,
    };
  }

  const label = `${activeSlot.label ?? "Active Shift"} (${activeSlot.start}–${activeSlot.end})`;

  if (!enforce || activeSlot.policy === "MIXED") {
    return {
      allowed: true,
      activeShiftLabel: label,
      activePolicy: activeSlot.policy,
    };
  }

  if (activeSlot.policy === "LADIES_ONLY" && memberGender !== "FEMALE") {
    return {
      allowed: false,
      activeShiftLabel: label,
      activePolicy: "LADIES_ONLY",
      reason: `Blocked: Ladies-Only Shift Active (${activeSlot.start} – ${activeSlot.end}).`,
    };
  }

  if (activeSlot.policy === "GENTS_ONLY" && memberGender !== "MALE") {
    return {
      allowed: false,
      activeShiftLabel: label,
      activePolicy: "GENTS_ONLY",
      reason: `Blocked: Gents-Only Shift Active (${activeSlot.start} – ${activeSlot.end}).`,
    };
  }

  return {
    allowed: true,
    activeShiftLabel: label,
    activePolicy: activeSlot.policy,
  };
}
