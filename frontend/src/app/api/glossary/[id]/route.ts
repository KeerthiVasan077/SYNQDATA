import { NextRequest, NextResponse } from "next/server";
import { deleteGlossary } from "@/lib/backend";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) {
    return NextResponse.json({ error: "Invalid glossary id" }, { status: 400 });
  }
  try {
    const res = await deleteGlossary(numericId);
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete glossary item" },
      { status: 502 }
    );
  }
}
