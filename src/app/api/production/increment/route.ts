import { NextResponse } from "next/server";
import { incrementCounter } from "@/lib/production";
import { getNextShift } from "@/lib/shift";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const amount = typeof body.amount === "number" ? body.amount : 1;
  const state = incrementCounter(amount);
  const next = getNextShift();

  return NextResponse.json({
    ...state,
    nextShift: next,
  });
}
