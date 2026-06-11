import { getDb, ProductionLogRow } from "./db";
import {
  getActiveShift,
  getShiftElapsedFraction,
  getWibNow,
  SHIFTS,
  ShiftNumber,
  type ActiveShift,
} from "./shift";

function formatCalDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getTargetPerShift(targetPerJam: number, shiftNumber: ShiftNumber): number {
  return targetPerJam * SHIFTS[shiftNumber].durationHours;
}

export function getSettings() {
  const db = getDb();
  return db.prepare("SELECT target_per_jam FROM settings WHERE id = 1").get() as { target_per_jam: number };
}

export function updateTargetPerJam(targetPerJam: number) {
  const db = getDb();
  db.prepare("UPDATE settings SET target_per_jam = ? WHERE id = 1").run(targetPerJam);
}

function saveShiftLog(active: ActiveShift, totalBarang: number, targetPerJam: number) {
  const db = getDb();
  const targetPerShift = getTargetPerShift(targetPerJam, active.shift.number);
  const now = new Date().toISOString();

  const existing = db
    .prepare("SELECT id FROM production_logs WHERE tanggal = ? AND shift = ?")
    .get(active.productionDate, active.shift.label) as { id: number } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE production_logs SET total_barang = ?, target_per_jam = ?, target_per_shift = ?, timestamp_saved = ?
       WHERE id = ?`,
    ).run(totalBarang, targetPerJam, targetPerShift, now, existing.id);
  } else {
    db.prepare(
      `INSERT INTO production_logs (tanggal, shift, total_barang, target_per_jam, target_per_shift, timestamp_saved)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(active.productionDate, active.shift.label, totalBarang, targetPerJam, targetPerShift, now);
  }
}

export function checkAndProcessShiftBoundary(now = new Date()): boolean {
  const db = getDb();
  const active = getActiveShift(now);
  const state = db.prepare("SELECT * FROM production_state WHERE id = 1").get() as {
    shift_key: string;
    total_barang: number;
  };
  const settings = getSettings();

  if (state.shift_key && state.shift_key !== active.shiftKey) {
    const [prevDate, prevShiftNum] = state.shift_key.split("-");
    const prevShiftNumber = Number(prevShiftNum) as ShiftNumber;
    const prevShift = SHIFTS[prevShiftNumber];
    saveShiftLog(
      {
        shift: prevShift,
        productionDate: prevDate,
        shiftKey: state.shift_key,
      },
      state.total_barang,
      settings.target_per_jam,
    );

    db.prepare(
      "UPDATE production_state SET shift_key = ?, total_barang = 0, updated_at = ? WHERE id = 1",
    ).run(active.shiftKey, now.toISOString());

    return true;
  }

  if (!state.shift_key) {
    db.prepare("UPDATE production_state SET shift_key = ?, updated_at = ? WHERE id = 1").run(
      active.shiftKey,
      now.toISOString(),
    );
  }

  return false;
}

export function incrementCounter(amount = 1, now = new Date()) {
  checkAndProcessShiftBoundary(now);
  const db = getDb();
  const active = getActiveShift(now);

  db.prepare(
    `UPDATE production_state SET
      shift_key = ?,
      total_barang = total_barang + ?,
      last_signal_at = ?,
      updated_at = ?
     WHERE id = 1`,
  ).run(active.shiftKey, amount, now.toISOString(), now.toISOString());

  return getProductionState(now);
}

export function getProductionState(now = new Date()) {
  checkAndProcessShiftBoundary(now);
  const db = getDb();
  const active = getActiveShift(now);
  const state = db.prepare("SELECT * FROM production_state WHERE id = 1").get() as {
    total_barang: number;
    last_signal_at: string | null;
    shift_key: string;
  };
  const settings = getSettings();
  const targetPerJam = settings.target_per_jam;
  const targetPerShift = getTargetPerShift(targetPerJam, active.shift.number);
  const elapsed = getShiftElapsedFraction(now);

  const shiftStart = db
    .prepare("SELECT updated_at FROM production_state WHERE id = 1")
    .get() as { updated_at: string };

  const hoursElapsed = elapsed * active.shift.durationHours;
  const currentRate = hoursElapsed > 0.01 ? Math.round(state.total_barang / hoursElapsed) : 0;
  const projection = hoursElapsed > 0.01
    ? Math.round((state.total_barang / hoursElapsed) * active.shift.durationHours)
    : 0;

  const expectedByNow = Math.round(targetPerShift * elapsed);
  const lag = expectedByNow - state.total_barang;

  const wib = getWibNow(now);
  const calendarToday = formatCalDate(wib);
  const yesterday = new Date(wib);
  yesterday.setDate(yesterday.getDate() - 1);
  const calendarYesterday = formatCalDate(yesterday);

  const relevantLogs = db
    .prepare(
      `SELECT tanggal, shift, total_barang FROM production_logs
       WHERE tanggal = ? OR (tanggal = ? AND shift = 'Shift 3')`,
    )
    .all(calendarToday, calendarYesterday) as { tanggal: string; shift: string; total_barang: number }[];

  let dailySum = state.total_barang;
  for (const log of relevantLogs) {
    if (log.tanggal === active.productionDate && log.shift === active.shift.label) {
      continue;
    }
    dailySum += log.total_barang;
  }

  const lastSignal = state.last_signal_at ? new Date(state.last_signal_at) : null;
  const iotOnline = lastSignal ? now.getTime() - lastSignal.getTime() < 30000 : false;
  const signalAgeMs = lastSignal ? now.getTime() - lastSignal.getTime() : null;

  const progressPercent = targetPerShift > 0
    ? Math.min(100, Math.round((state.total_barang / targetPerShift) * 100))
    : 0;

  return {
    totalBarang: state.total_barang,
    shift: active.shift,
    productionDate: active.productionDate,
    shiftKey: active.shiftKey,
    targetPerJam,
    targetPerShift,
    currentRate,
    projection,
    expectedByNow,
    lag,
    progressPercent,
    dailyTotal: dailySum,
    lastSignalAt: state.last_signal_at,
    iotOnline,
    signalAgeMs,
    shiftStartAt: shiftStart.updated_at,
  };
}

export function getHistory(filters?: {
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  shift?: string;
}): ProductionLogRow[] {
  const db = getDb();
  let query = "SELECT * FROM production_logs WHERE 1=1";
  const params: (string | number)[] = [];

  if (filters?.dateFrom) {
    query += " AND tanggal >= ?";
    params.push(filters.dateFrom);
  }
  if (filters?.dateTo) {
    query += " AND tanggal <= ?";
    params.push(filters.dateTo);
  }
  if (filters?.shift && filters.shift !== "all") {
    query += " AND shift = ?";
    params.push(filters.shift);
  }
  if (filters?.search) {
    query += " AND (tanggal LIKE ? OR shift LIKE ?)";
    const s = `%${filters.search}%`;
    params.push(s, s);
  }

  query += " ORDER BY tanggal DESC, shift DESC";
  return db.prepare(query).all(...params) as ProductionLogRow[];
}
