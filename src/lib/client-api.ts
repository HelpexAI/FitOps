export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  input: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(input, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const errObj =
      payload && typeof payload === "object"
        ? (payload as { error?: string; code?: string })
        : {};
    throw new ApiError(
      errObj.error ?? `Request failed (${res.status})`,
      res.status,
      errObj.code
    );
  }

  return payload as T;
}

export function formatPKR(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString("en-PK")}`;
}

export function formatShortDate(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function formatTimeOnly(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "FO";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  let intl = digits;
  if (digits.startsWith("0")) {
    intl = `92${digits.slice(1)}`;
  } else if (!digits.startsWith("92")) {
    intl = `92${digits}`;
  }
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

export function formatMemberDigits(memberCode?: string | null): string {
  if (!memberCode) return "";
  const match = memberCode.match(/(\d+)$/);
  return match ? match[1] : memberCode;
}

export function formatPaymentMethod(method: string): string {
  switch (method) {
    case "CASH":
      return "Cash";
    case "RAAST":
      return "Raast";
    case "BANK_TRANSFER":
      return "Bank Transfer";
    case "EASYPAISA":
      return "EasyPaisa";
    case "JAZZCASH":
      return "JazzCash";
    default:
      return method;
  }
}
