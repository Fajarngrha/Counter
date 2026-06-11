"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Filter, TrendingDown } from "lucide-react";
import { formatNumber, formatSavedAt, formatShortDate } from "@/lib/format";

interface HistoryRecord {
  id: number;
  tanggal: string;
  shift: string;
  total_barang: number;
  target_per_jam: number;
  target_per_shift: number;
  timestamp_saved: string;
  pencapaian: number;
}

interface Summary {
  totalRecords: number;
  totalBarang: number;
  totalTarget: number;
  overallAchievement: number;
}

const shiftColors: Record<string, string> = {
  "Shift 1": "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
  "Shift 2": "bg-blue-500/20 text-blue-300 border-blue-500/30",
  "Shift 3": "bg-purple-500/20 text-purple-300 border-purple-500/30",
};

export default function HistoryPage() {
  const router = useRouter();
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [shift, setShift] = useState("all");

  const fetchHistory = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (shift !== "all") params.set("shift", shift);

    const res = await fetch(`/api/history?${params}`);
    if (res.ok) {
      const data = await res.json();
      setRecords(data.records);
      setSummary(data.summary);
    }
  }, [search, dateFrom, dateTo, shift]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleExport = () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (shift !== "all") params.set("shift", shift);
    window.open(`/api/history/export?${params}`, "_blank");
  };

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100">
      <header className="border-b border-slate-800/80 px-6 py-5">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push("/")}
              className="rounded-lg border border-slate-700 p-2 hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-2xl font-semibold">Riwayat Produksi</h1>
              <p className="text-sm text-slate-400">Log pencapaian per shift</p>
            </div>
          </div>
          <button
            onClick={handleExport}
            className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/50 px-4 py-2 text-sm hover:bg-slate-700/50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-6">
        {summary && (
          <div className="grid gap-4 md:grid-cols-4">
            <SummaryCard title="Total Record" value={String(summary.totalRecords)} subtitle="shift tercatat" />
            <SummaryCard
              title="Total Barang"
              value={formatNumber(summary.totalBarang)}
              subtitle="pcs (filtered)"
            />
            <SummaryCard
              title="Total Target"
              value={formatNumber(summary.totalTarget)}
              subtitle="pcs (filtered)"
            />
            <SummaryCard
              title="Pencapaian Keseluruhan"
              value={`${summary.overallAchievement}%`}
              subtitle=""
              progress={summary.overallAchievement}
            />
          </div>
        )}

        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
          <div className="mb-4 flex items-center gap-2 text-sm text-slate-400">
            <Filter className="h-4 w-4" />
            Filter Data
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            <input
              type="text"
              placeholder="Cari..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            />
            <select
              value={shift}
              onChange={(e) => setShift(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="all">Semua Shift</option>
              <option value="Shift 1">Shift 1</option>
              <option value="Shift 2">Shift 2</option>
              <option value="Shift 3">Shift 3</option>
            </select>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#111827]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-left text-xs tracking-wider text-slate-400 uppercase">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Total Barang</th>
                  <th className="px-4 py-3">Target / Jam</th>
                  <th className="px-4 py-3">Target / Shift</th>
                  <th className="px-4 py-3">Pencapaian</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Disimpan Pada</th>
                </tr>
              </thead>
              <tbody>
                {records.map((row) => (
                  <tr key={row.id} className="border-b border-slate-800/80 hover:bg-slate-800/30">
                    <td className="px-4 py-3">{formatShortDate(row.tanggal)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs ${shiftColors[row.shift] || ""}`}
                      >
                        {row.shift}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{formatNumber(row.total_barang)} pcs</td>
                    <td className="px-4 py-3 text-emerald-400 tabular-nums">
                      {formatNumber(row.target_per_jam)} pcs/jam
                    </td>
                    <td className="px-4 py-3 text-emerald-400 tabular-nums">
                      {formatNumber(row.target_per_shift)} pcs
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-1 text-red-400">
                        <TrendingDown className="h-3 w-3" />
                        {row.pencapaian}%
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-red-500"
                            style={{ width: `${Math.min(100, row.pencapaian)}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {formatNumber(row.total_barang)} / {formatNumber(row.target_per_shift)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-400">{formatSavedAt(row.timestamp_saved)}</td>
                  </tr>
                ))}
                {records.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Belum ada data riwayat
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  subtitle,
  progress,
}: {
  title: string;
  value: string;
  subtitle: string;
  progress?: number;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
      <p className="text-xs text-slate-400 uppercase">{title}</p>
      <p className="mt-2 text-3xl font-bold tabular-nums">{value}</p>
      {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
      {progress !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-700">
          <div className="h-full rounded-full bg-red-500" style={{ width: `${Math.min(100, progress)}%` }} />
        </div>
      )}
    </div>
  );
}
