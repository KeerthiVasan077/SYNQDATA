import { NextRequest, NextResponse } from "next/server";
import { createGlossary, fetchGlossary } from "@/lib/backend";

export async function GET() {
  try {
    const items = await fetchGlossary();
    return NextResponse.json(items);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch glossary" },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const created = await createGlossary(body);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create glossary term" },
      { status: 400 }
    );
  }
}
