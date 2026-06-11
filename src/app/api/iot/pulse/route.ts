import { NextResponse } from "next/server";
import { incrementCounter } from "@/lib/production";

/**
 * IoT sensor endpoint — no auth required.
 * POST /api/iot/pulse { "count": 1 }
 * Header: X-IoT-Token (optional, set IOT_API_TOKEN env)
 */
export async function POST(request: Request) {
  const token = process.env.IOT_API_TOKEN;
  if (token) {
    const header = request.headers.get("x-iot-token");
    if (header !== token) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }
  }

  const body = await request.json().catch(() => ({}));
  const count = typeof body.count === "number" ? Math.max(1, Math.floor(body.count)) : 1;

  const state = incrementCounter(count);
  return NextResponse.json({ success: true, totalBarang: state.totalBarang });
}
