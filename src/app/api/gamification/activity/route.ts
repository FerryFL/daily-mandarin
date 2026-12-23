import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import {
  recordUserActivity,
  type ActivityType,
} from "@/lib/gamification";

const VALID_ACTIVITIES: ActivityType[] = [
  "flashcard",
  "video",
  "fill_blank",
  "bookmark",
];

export async function POST(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const type = body?.type as ActivityType;
    const meta =
      body?.meta && typeof body.meta === "object" ? body.meta : {};
    const tz = typeof body?.timezone === "string" ? body.timezone : null;

    if (!type || !VALID_ACTIVITIES.includes(type)) {
      return NextResponse.json(
        { error: "Tipe aktivitas tidak valid" },
        { status: 400 }
      );
    }

    const result = await recordUserActivity(user.id, type, meta, tz);
    return NextResponse.json({
      data: result.summary,
      delta: result.delta,
    });
  } catch (err) {
    console.error("POST /api/gamification/activity error:", err);
    return NextResponse.json(
      { error: "Gagal mencatat aktivitas" },
      { status: 500 }
    );
  }
}
