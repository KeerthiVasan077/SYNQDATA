import { NextRequest, NextResponse } from "next/server";
import { fetchSchema } from "@/lib/backend";
import type { Role } from "@/lib/types";

const ALLOWED_ROLES = new Set<Role>(["admin", "sales", "hr", "finance"]);

export async function GET(req: NextRequest) {
  const role = req.nextUrl.searchParams.get("role") as Role | null;
  if (!role || !ALLOWED_ROLES.has(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }
  try {
    const data = await fetchSchema(role);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch schema" },
      { status: 502 }
    );
  }
}
