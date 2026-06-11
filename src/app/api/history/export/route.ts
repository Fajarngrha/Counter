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

  const header = "Tanggal,Shift,Total Barang,Target/Jam,Target/Shift,Pencapaian %,Disimpan Pada\n";
  const csv = rows
    .map((r) => {
      const pct = achievementPercent(r.total_barang, r.target_per_shift);
      return [
        r.tanggal,
        r.shift,
        r.total_barang,
        r.target_per_jam,
        r.target_per_shift,
        pct,
        r.timestamp_saved,
      ].join(",");
    })
    .join("\n");

  return new NextResponse(header + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="riwayat-produksi.csv"',
    },
  });
}
