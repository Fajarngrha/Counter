import { toZonedTime } from "date-fns-tz";

export const WIB_TIMEZONE = "Asia/Jakarta";

export type ShiftNumber = 1 | 2 | 3;

export interface ShiftInfo {
  number: ShiftNumber;
  label: string;
  startHour: number;
  endHour: number;
  durationHours: number;
}

export const SHIFTS: Record<ShiftNumber, ShiftInfo> = {
  1: { number: 1, label: "Shift 1", startHour: 7, endHour: 16, durationHours: 9 },
  2: { number: 2, label: "Shift 2", startHour: 16, endHour: 23, durationHours: 7 },
  3: { number: 3, label: "Shift 3", startHour: 23, endHour: 7, durationHours: 8 },
};

export interface ActiveShift {
  shift: ShiftInfo;
  /** Production date: date when the shift started (Shift 3 uses H at 23:00). */
  productionDate: string;
  shiftKey: string;
}

function padDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getWibNow(date = new Date()): Date {
  return toZonedTime(date, WIB_TIMEZONE);
}

export function getActiveShift(date = new Date()): ActiveShift {
  const wib = getWibNow(date);
  const hour = wib.getHours();
  const minute = wib.getMinutes();
  const second = wib.getSeconds();
  const totalMinutes = hour * 60 + minute + second / 60;

  let shift: ShiftInfo;
  let productionDate: Date;

  if (totalMinutes >= 7 * 60 && totalMinutes < 16 * 60) {
    shift = SHIFTS[1];
    productionDate = wib;
  } else if (totalMinutes >= 16 * 60 && totalMinutes < 23 * 60) {
    shift = SHIFTS[2];
    productionDate = wib;
  } else {
    shift = SHIFTS[3];
    if (hour >= 23) {
      productionDate = wib;
    } else {
      const yesterday = new Date(wib);
      yesterday.setDate(yesterday.getDate() - 1);
      productionDate = yesterday;
    }
  }

  const dateStr = padDate(productionDate);
  return {
    shift,
    productionDate: dateStr,
    shiftKey: `${dateStr}-${shift.number}`,
  };
}

export function getNextShift(date = new Date()): { shift: ShiftInfo; startsAt: string } {
  const active = getActiveShift(date);
  const nextNumber = (active.shift.number % 3) + 1 as ShiftNumber;
  const next = SHIFTS[nextNumber];
  const start = `${String(next.startHour).padStart(2, "0")}:00 WIB`;
  return { shift: next, startsAt: start };
}

export function getShiftElapsedFraction(date = new Date()): number {
  const wib = getWibNow(date);
  const active = getActiveShift(date);
  const hour = wib.getHours();
  const minute = wib.getMinutes();
  const second = wib.getSeconds();
  const totalMinutes = hour * 60 + minute + second / 60;

  let elapsedMinutes: number;
  if (active.shift.number === 1) {
    elapsedMinutes = totalMinutes - 7 * 60;
  } else if (active.shift.number === 2) {
    elapsedMinutes = totalMinutes - 16 * 60;
  } else if (hour >= 23) {
    elapsedMinutes = totalMinutes - 23 * 60;
  } else {
    elapsedMinutes = (24 - 23) * 60 + totalMinutes;
  }

  return Math.min(1, Math.max(0, elapsedMinutes / (active.shift.durationHours * 60)));
}

export function isShiftBoundary(date = new Date()): boolean {
  const wib = getWibNow(date);
  return wib.getMinutes() === 0 && wib.getSeconds() === 0 && [7, 16, 23].includes(wib.getHours());
}
