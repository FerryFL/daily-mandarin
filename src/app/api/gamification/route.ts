import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { getGamificationSummary } from "@/lib/gamification";

export async function GET(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const tz = req.nextUrl.searchParams.get("tz");
    const summary = await getGamificationSummary(user.id, tz);
    return NextResponse.json({ data: summary });
  } catch (err) {
    console.error("GET /api/gamification error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data streak & gems" },
      { status: 500 }
    );
  }
}
