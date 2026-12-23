import { NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

export interface FillBlankProgressRow {
  hsk_level: number;
  stage_number: number;
  best_score: number;
  total_questions: number;
  stars: number;
  completed: boolean;
  attempts: number;
  completed_at: string | null;
}

export async function GET() {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ data: [] });
  }

  try {
    const rows = await dbQuery<FillBlankProgressRow>(
      `select hsk_level, stage_number, best_score, total_questions, stars, completed, attempts, completed_at
       from public.mandarin_fill_blank_progress
       where user_id = $1
       order by hsk_level asc, stage_number asc`,
      [user.id]
    );
    return NextResponse.json({ data: rows });
  } catch (err) {
    console.error("GET /api/fill-blank/progress error:", err);
    return NextResponse.json(
      { error: "Gagal memuat progres latihan" },
      { status: 500 }
    );
  }
}
