import { getShiftElapsedFraction } from "./shift";

export interface TargetRateConfig {
  pcs: number;
  seconds: number;
}

export const TARGET_STORAGE_KEY = "iot-target-rate";

export const DEFAULT_TARGET_CONFIG: TargetRateConfig = { pcs: 5, seconds: 10 };

export function loadTargetConfig(): TargetRateConfig {
  if (typeof window === "undefined") return DEFAULT_TARGET_CONFIG;
  const raw = localStorage.getItem(TARGET_STORAGE_KEY);
  if (!raw) return DEFAULT_TARGET_CONFIG;
  try {
    const parsed = JSON.parse(raw) as Partial<TargetRateConfig>;
    const pcs = Number(parsed.pcs);
    const seconds = Number(parsed.seconds);
    if (pcs > 0 && seconds > 0) return { pcs, seconds };
  } catch {
    /* fall through */
  }
  return DEFAULT_TARGET_CONFIG;
}

export function saveTargetConfig(config: TargetRateConfig) {
  localStorage.setItem(TARGET_STORAGE_KEY, JSON.stringify(config));
}

export function configToPcsPerJam(config: TargetRateConfig): number {
  if (config.seconds <= 0 || config.pcs <= 0) return 1800;
  return Math.round((config.pcs / config.seconds) * 3600);
}

export function getProgressBarColor(percent: number): string {
  if (percent < 25) return "bg-red-500";
  if (percent < 50) return "bg-yellow-500";
  if (percent < 75) return "bg-blue-500";
  return "bg-emerald-500";
}

export interface TargetMetrics {
  targetPerJam: number;
  targetPerShift: number;
  currentRate: number;
  projection: number;
  expectedByNow: number;
  diff: number;
  progressPercent: number;
  isAhead: boolean;
}

export function computeTargetMetrics(
  totalBarang: number,
  shiftDurationHours: number,
  targetPerJam: number,
  now = new Date(),
): TargetMetrics {
  const targetPerShift = targetPerJam * shiftDurationHours;
  const elapsed = getShiftElapsedFraction(now);
  const hoursElapsed = elapsed * shiftDurationHours;

  const currentRate = hoursElapsed > 0.01 ? Math.round(totalBarang / hoursElapsed) : 0;
  const projection =
    hoursElapsed > 0.01
      ? Math.round((totalBarang / hoursElapsed) * shiftDurationHours)
      : 0;
  const expectedByNow = Math.round(targetPerShift * elapsed);
  const diff = totalBarang - expectedByNow;
  const progressPercent =
    targetPerShift > 0 ? Math.min(100, Math.round((totalBarang / targetPerShift) * 100)) : 0;

  return {
    targetPerJam,
    targetPerShift,
    currentRate,
    projection,
    expectedByNow,
    diff,
    progressPercent,
    isAhead: diff >= 0,
  };
}
