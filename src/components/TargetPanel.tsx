"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Target, TrendingDown, TrendingUp, X } from "lucide-react";
import { formatNumber } from "@/lib/format";
import {
  computeTargetMetrics,
  configToPcsPerJam,
  DEFAULT_TARGET_CONFIG,
  getProgressBarColor,
  loadTargetConfig,
  saveTargetConfig,
  type TargetRateConfig,
} from "@/lib/target";

interface TargetPanelProps {
  totalBarang: number;
  shiftDurationHours: number;
  now: Date;
}

export default function TargetPanel({ totalBarang, shiftDurationHours, now }: TargetPanelProps) {
  const [editing, setEditing] = useState(false);
  const [config, setConfig] = useState<TargetRateConfig>(DEFAULT_TARGET_CONFIG);
  const [draft, setDraft] = useState<TargetRateConfig>(DEFAULT_TARGET_CONFIG);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const saved = loadTargetConfig();
    setConfig(saved);
    setDraft(saved);
    setHydrated(true);
  }, []);

  const targetPerJam = configToPcsPerJam(config);
  const previewPerJam = configToPcsPerJam(draft);

  const metrics = useMemo(
    () => computeTargetMetrics(totalBarang, shiftDurationHours, targetPerJam, now),
    [totalBarang, shiftDurationHours, targetPerJam, now],
  );

  const handleSave = () => {
    if (draft.pcs <= 0 || draft.seconds <= 0) return;
    setConfig(draft);
    saveTargetConfig(draft);
    setEditing(false);
  };

  const handleCancel = () => {
    setDraft(config);
    setEditing(false);
  };

  const handleStartEdit = () => {
    setDraft(config);
    setEditing(true);
  };

  if (!hydrated) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
        <p className="text-sm text-slate-500">Memuat target...</p>
      </div>
    );
  }

  const projectionOnTrack = metrics.projection >= metrics.targetPerShift * 0.9;

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="h-5 w-5 text-emerald-400" />
          <h2 className="font-semibold">Target Produksi</h2>
        </div>
        {editing ? (
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500"
            >
              <Check className="h-3.5 w-3.5" />
              Simpan
            </button>
            <button
              onClick={handleCancel}
              className="flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" />
              Batal
            </button>
          </div>
        ) : (
          <button
            onClick={handleStartEdit}
            className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-slate-700/50"
          >
            Edit Target
          </button>
        )}
      </div>

      {editing && (
        <div className="mb-5 rounded-xl border border-slate-700/60 bg-slate-900/60 p-4">
          <p className="mb-3 text-sm text-slate-400">Atur laju target: N pcs setiap X detik</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-medium tracking-wider text-slate-500 uppercase">Pcs</span>
              <input
                type="number"
                min={1}
                value={draft.pcs}
                onChange={(e) => setDraft({ ...draft, pcs: Math.max(1, Number(e.target.value) || 1) })}
                className="w-20 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-center text-sm tabular-nums outline-none focus:border-blue-500"
              />
            </label>
            <span className="pb-2 text-slate-500">/</span>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-medium tracking-wider text-slate-500 uppercase">Detik</span>
              <input
                type="number"
                min={1}
                value={draft.seconds}
                onChange={(e) => setDraft({ ...draft, seconds: Math.max(1, Number(e.target.value) || 1) })}
                className="w-20 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-center text-sm tabular-nums outline-none focus:border-blue-500"
              />
            </label>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Preview →{" "}
            <span className="font-medium text-emerald-400">{formatNumber(previewPerJam)} pcs/jam</span>
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <MetricBox label="Target / Jam" value={`${formatNumber(metrics.targetPerJam)} pcs`} color="text-emerald-400" />
        <MetricBox
          label={`Target / Shift (${shiftDurationHours}h)`}
          value={`${formatNumber(metrics.targetPerShift)} pcs`}
          color="text-emerald-400"
        />
        <MetricBox label="Laju Saat Ini" value={`${formatNumber(metrics.currentRate)} pcs/jam`} />
        <MetricBox
          label="Proyeksi Akhir Shift"
          value={`${formatNumber(metrics.projection)} pcs (est.)`}
          color={projectionOnTrack ? "text-emerald-400" : "text-red-400"}
        />
      </div>

      <div className="mt-6">
        <div className="mb-2 flex justify-between text-xs text-slate-400">
          <span>Progress terhadap target shift</span>
          <span>{metrics.progressPercent}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-700">
          <div
            className={`h-full rounded-full transition-all duration-500 ${getProgressBarColor(metrics.progressPercent)}`}
            style={{ width: `${metrics.progressPercent}%` }}
          />
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate-500">
          <span>0</span>
          <span>{formatNumber(metrics.targetPerShift)} pcs</span>
        </div>
      </div>

      {metrics.diff !== 0 && (
        <div
          className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-sm ${
            metrics.isAhead
              ? "border-emerald-900/50 bg-emerald-950/30 text-emerald-300"
              : "border-red-900/50 bg-red-950/30 text-red-300"
          }`}
        >
          {metrics.isAhead ? (
            <TrendingUp className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <TrendingDown className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>
            {metrics.isAhead ? "Unggul" : "Tertinggal"}{" "}
            <strong>{formatNumber(Math.abs(metrics.diff))} pcs</strong> dari ekspektasi waktu saat ini (
            {formatNumber(metrics.expectedByNow)} pcs)
          </span>
        </div>
      )}

      <p className="mt-4 text-center text-xs text-slate-500">
        Laju target: {config.pcs} pcs / {config.seconds} detik
      </p>
    </div>
  );
}

function MetricBox({ label, value, color = "text-white" }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-xl border border-slate-700/50 bg-slate-900/50 p-3">
      <p className="text-[10px] font-medium tracking-wider text-slate-500 uppercase">{label}</p>
      <p className={`mt-1 text-sm font-semibold ${color}`}>{value}</p>
    </div>
  );
}
