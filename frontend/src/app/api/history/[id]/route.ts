import { NextRequest, NextResponse } from "next/server";
import { patchHistory } from "@/lib/backend";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) {
    return NextResponse.json({ error: "Invalid history id" }, { status: 400 });
  }
  try {
    const body = await req.json();
    const updated = await patchHistory(numericId, body);
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update history item" },
      { status: 502 }
    );
  }
}
