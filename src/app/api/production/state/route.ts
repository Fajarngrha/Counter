import { NextResponse } from "next/server";
import { getProductionState } from "@/lib/production";
import { getNextShift } from "@/lib/shift";

export async function GET() {
  const state = getProductionState();
  const next = getNextShift();

  return NextResponse.json({
    ...state,
    nextShift: next,
  });
}
