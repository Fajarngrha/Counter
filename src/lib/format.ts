import { format } from "date-fns";
import { id } from "date-fns/locale";
import { getWibNow } from "./shift";

export function formatNumber(n: number): string {
  return n.toLocaleString("id-ID");
}

export function formatWibTime(date = new Date()): string {
  const wib = getWibNow(date);
  return format(wib, "HH.mm.ss");
}

export function formatWibDate(date = new Date()): string {
  const wib = getWibNow(date);
  return format(wib, "EEEE, d MMMM yyyy", { locale: id });
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return format(d, "EEE, d MMM yyyy", { locale: id });
}

export function formatSavedAt(iso: string): string {
  const d = new Date(iso);
  return format(d, "dd MMM yyyy, HH.mm.ss", { locale: id });
}

export function formatSignalAge(ms: number | null): string {
  if (ms === null) return "belum ada sinyal";
  if (ms < 5000) return "baru saja";
  if (ms < 60000) return `${Math.floor(ms / 1000)}d lalu`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m lalu`;
  if (ms < 86400000) return `${Math.floor(ms / 3600000)}j lalu`;
  return `${Math.floor(ms / 86400000)}h lalu`;
}

export function achievementPercent(total: number, target: number): number {
  if (target <= 0) return 0;
  return Math.round((total / target) * 100);
}
