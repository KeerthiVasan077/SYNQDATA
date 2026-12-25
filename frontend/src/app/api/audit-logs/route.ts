import { NextRequest, NextResponse } from "next/server";
import { fetchAuditLogs } from "@/lib/backend";

export async function GET(req: NextRequest) {
  const limit = Number(req.nextUrl.searchParams.get("limit") || "50");
  try {
    const data = await fetchAuditLogs(Number.isFinite(limit) ? limit : 50);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch audit logs" },
      { status: 502 }
    );
  }
}
