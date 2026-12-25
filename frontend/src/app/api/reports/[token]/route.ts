import { NextRequest, NextResponse } from "next/server";
import { fetchSharedReport } from "@/lib/backend";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    const data = await fetchSharedReport(token);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Report not found" },
      { status: 404 }
    );
  }
}
