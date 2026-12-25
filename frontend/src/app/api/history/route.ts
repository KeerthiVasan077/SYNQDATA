import { NextRequest, NextResponse } from "next/server";
import { fetchHistory } from "@/lib/backend";
import type { Role } from "@/lib/types";

export async function GET(req: NextRequest) {
  const role = (req.nextUrl.searchParams.get("role") || undefined) as Role | undefined;
  const savedOnly = req.nextUrl.searchParams.get("saved_only") === "true";
  try {
    const data = await fetchHistory(role, savedOnly);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch history" },
      { status: 502 }
    );
  }
}
