import { NextResponse } from "next/server";
import { getProductionState, getSettings, updateTargetPerJam } from "@/lib/production";

export async function GET() {
  return NextResponse.json(getSettings());
}

export async function PUT(request: Request) {
  const { targetPerJam } = await request.json();
  if (typeof targetPerJam !== "number" || targetPerJam <= 0) {
    return NextResponse.json({ error: "Target tidak valid" }, { status: 400 });
  }

  updateTargetPerJam(targetPerJam);
  const state = getProductionState();
  return NextResponse.json(state);
}
