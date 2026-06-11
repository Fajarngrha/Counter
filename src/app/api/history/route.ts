import { NextResponse } from "next/server";
import { getHistory } from "@/lib/production";
import { achievementPercent } from "@/lib/format";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") || undefined;
  const dateFrom = searchParams.get("dateFrom") || undefined;
  const dateTo = searchParams.get("dateTo") || undefined;
  const shift = searchParams.get("shift") || undefined;

  const rows = getHistory({ search, dateFrom, dateTo, shift });

  const enriched = rows.map((row) => ({
    ...row,
    pencapaian: achievementPercent(row.total_barang, row.target_per_shift),
  }));

  const totalBarang = enriched.reduce((s, r) => s + r.total_barang, 0);
  const totalTarget = enriched.reduce((s, r) => s + r.target_per_shift, 0);
  const overallAchievement = achievementPercent(totalBarang, totalTarget);

  return NextResponse.json({
    records: enriched,
    summary: {
      totalRecords: enriched.length,
      totalBarang,
      totalTarget,
      overallAchievement,
    },
  });
}
