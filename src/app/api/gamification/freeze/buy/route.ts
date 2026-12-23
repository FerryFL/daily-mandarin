import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { buyStreakFreeze } from "@/lib/gamification";

export async function POST(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    let tz: string | null = null;
    try {
      const body = await req.json();
      if (typeof body?.timezone === "string") tz = body.timezone;
    } catch {
      // empty body is fine
    }

    const result = await buyStreakFreeze(user.id, tz);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({ data: result.summary });
  } catch (err) {
    console.error("POST /api/gamification/freeze/buy error:", err);
    return NextResponse.json(
      { error: "Gagal membeli Streak Freeze" },
      { status: 500 }
    );
  }
}
