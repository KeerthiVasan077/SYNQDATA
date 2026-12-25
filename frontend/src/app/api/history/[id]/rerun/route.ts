import { NextRequest, NextResponse } from "next/server";
import { rerunHistory } from "@/lib/backend";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) {
    return NextResponse.json({ error: "Invalid history id" }, { status: 400 });
  }
  try {
    const res = await rerunHistory(numericId);
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to rerun query" },
      { status: 502 }
    );
  }
}
