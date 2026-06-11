"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, History, LogOut, Package, Radio, Zap } from "lucide-react";
import { formatNumber, formatSignalAge, formatWibDate, formatWibTime } from "@/lib/format";
import TargetPanel from "@/components/TargetPanel";

interface ProductionState {
  totalBarang: number;
  shift: { number: number; label: string; startHour: number; endHour: number; durationHours: number };
  dailyTotal: number;
  iotOnline: boolean;
  signalAgeMs: number | null;
  nextShift: { shift: { number: number; label: string }; startsAt: string };
}

export default function Dashboard() {
  const router = useRouter();
  const [now, setNow] = useState(new Date());
  const [state, setState] = useState<ProductionState | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchState = useCallback(async () => {
    const res = await fetch("/api/production/state");
    if (res.ok) {
      setState(await res.json());
    }
  }, []);

  useEffect(() => {
    fetchState();
    const poll = setInterval(fetchState, 1500);
    const clock = setInterval(() => setNow(new Date()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [fetchState]);

  const handleIncrement = async () => {
    setLoading(true);
    await fetch("/api/production/increment", { method: "POST", body: JSON.stringify({ amount: 1 }) });
    await fetchState();
    setLoading(false);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b1120] text-slate-400">
        Memuat dashboard...
      </div>
    );
  }

  const shiftTimeRange = `${String(state.shift.startHour).padStart(2, "0")}:00 – ${String(state.shift.endHour).padStart(2, "0")}:00 WIB`;

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100">
      <header className="border-b border-slate-800/80 bg-[#0d1528]/90 px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">IoT Production Counter</h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push("/history")}
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/50 px-4 py-2 text-sm transition hover:bg-slate-700/50"
            >
              <History className="h-4 w-4" />
              Riwayat
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/50 px-4 py-2 text-sm transition hover:bg-slate-700/50"
            >
              <LogOut className="h-4 w-4" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-6">
        <div className="grid gap-4 md:grid-cols-3">
          <StatusCard
            icon={<Clock className="h-5 w-5 text-blue-400" />}
            title="Waktu Aktual"
            value={formatWibTime(now)}
            subtitle={formatWibDate(now)}
          />
          <StatusCard
            icon={<div className="h-2 w-2 rounded-full bg-yellow-400" />}
            title="Status Shift"
            value={`${state.shift.label} Sedang Berjalan`}
            subtitle={shiftTimeRange}
            accent="yellow"
          />
          <StatusCard
            icon={<Radio className={`h-5 w-5 ${state.iotOnline ? "text-emerald-400" : "text-red-400"}`} />}
            title="Status IoT"
            value={state.iotOnline ? "Online" : "Offline"}
            subtitle={`Sinyal ${formatSignalAge(state.signalAgeMs)}`}
            accent={state.iotOnline ? "green" : "red"}
            valueColor={state.iotOnline ? "text-emerald-400" : "text-red-400"}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#111827] p-8">
            <p className="text-sm font-medium tracking-widest text-slate-400 uppercase">
              Total Barang — {state.shift.label}
            </p>
            <div className="relative mt-6 flex flex-col items-center py-8">
              <span className="pointer-events-none absolute text-[12rem] font-bold text-slate-800/40 select-none">
                {state.shift.number}
              </span>
              <span className="relative text-8xl font-bold text-blue-400 tabular-nums">
                {formatNumber(state.totalBarang)}
              </span>
              <span className="relative mt-2 text-slate-400">satuan / pcs</span>
            </div>
            <button
              onClick={handleIncrement}
              disabled={loading}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-medium transition hover:bg-blue-500 disabled:opacity-50"
            >
              <Package className="h-4 w-4" />
              + Tambah Manual (Demo)
            </button>
          </div>

          <TargetPanel
            totalBarang={state.totalBarang}
            shiftDurationHours={state.shift.durationHours}
            now={now}
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
            <p className="text-sm text-slate-400">Total Hari Ini (Semua Shift)</p>
            <p className="mt-2 text-4xl font-bold tabular-nums">{formatNumber(state.dailyTotal)}</p>
            <p className="mt-1 text-xs text-slate-500">termasuk shift yang sedang berjalan</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
            <p className="text-sm text-slate-400">Shift Berikutnya</p>
            <p className="mt-2 text-4xl font-bold">{state.nextShift.shift.label}</p>
            <p className="mt-1 text-xs text-slate-500">Dimulai pukul {state.nextShift.startsAt}</p>
          </div>
        </div>
      </main>
    </div>
  );
}

function StatusCard({
  icon,
  title,
  value,
  subtitle,
  accent,
  valueColor = "text-white",
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  subtitle: string;
  accent?: "yellow" | "green" | "red";
  valueColor?: string;
}) {
  const borderColor =
    accent === "yellow" ? "border-yellow-500/30" : accent === "green" ? "border-emerald-500/30" : accent === "red" ? "border-red-500/30" : "border-slate-800";

  return (
    <div className={`rounded-2xl border ${borderColor} bg-[#111827] p-5`}>
      <div className="mb-3 flex items-center gap-2 text-sm text-slate-400">
        {icon}
        {title}
      </div>
      <p className={`text-lg font-semibold ${valueColor}`}>{value}</p>
      <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
    </div>
  );
}

