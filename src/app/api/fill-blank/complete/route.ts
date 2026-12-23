import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";
import { findFillBlankStage } from "@/lib/mandarin/fill-blank-data";
import {
  getLocalDateString,
  recordUserActivity,
  sanitizeTimezone,
} from "@/lib/gamification";

const FIRST_CLEAR_GEMS = 15;
const PERFECT_BONUS_GEMS = 5;
const REPLAY_GEMS = 3;
const MAX_DAILY_REPLAY_REWARDS = 3;

export async function POST(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const hskLevel = Number(body?.hskLevel);
    const stageNumber = Number(body?.stageNumber);
    const rawScore = Number(body?.score);
    const timezone = sanitizeTimezone(body?.timezone);

    const stage = findFillBlankStage(hskLevel, stageNumber);
    if (!stage) {
      return NextResponse.json(
        { error: "Level tidak ditemukan" },
        { status: 404 }
      );
    }

    const totalQuestions = stage.questions.length;
    const score = Math.max(
      0,
      Math.min(totalQuestions, Math.floor(Number.isFinite(rawScore) ? rawScore : 0))
    );
    const ratio = totalQuestions > 0 ? score / totalQuestions : 0;
    const passed = ratio >= 0.6;
    const stars =
      score === totalQuestions ? 3 : ratio >= 0.8 ? 2 : passed ? 1 : 0;

    // Check existing progress
    const existingRows = await dbQuery<{
      completed: boolean;
      best_score: number;
      stars: number;
    }>(
      `select completed, best_score, stars
       from public.mandarin_fill_blank_progress
       where user_id = $1 and hsk_level = $2 and stage_number = $3`,
      [user.id, hskLevel, stageNumber]
    );
    const prev = existingRows[0] ?? null;
    const wasCompletedBefore = Boolean(prev?.completed);
    const wasPerfectBefore = (prev?.stars ?? 0) >= 3;

    // Upsert progress row
    const savedRows = await dbQuery(
      `insert into public.mandarin_fill_blank_progress (
         user_id, hsk_level, stage_number, best_score, total_questions,
         stars, completed, attempts, completed_at
       ) values (
         $1, $2, $3, $4, $5, $6, $7, 1,
         case when $7 then now() else null end
       )
       on conflict (user_id, hsk_level, stage_number) do update set
         best_score = greatest(public.mandarin_fill_blank_progress.best_score, excluded.best_score),
         total_questions = excluded.total_questions,
         stars = greatest(public.mandarin_fill_blank_progress.stars, excluded.stars),
         completed = public.mandarin_fill_blank_progress.completed or excluded.completed,
         attempts = public.mandarin_fill_blank_progress.attempts + 1,
         completed_at = coalesce(public.mandarin_fill_blank_progress.completed_at, excluded.completed_at)
       returning hsk_level, stage_number, best_score, total_questions, stars, completed, attempts, completed_at`,
      [user.id, hskLevel, stageNumber, score, totalQuestions, stars, passed]
    );

    if (!passed) {
      return NextResponse.json({
        progress: savedRows[0],
        passed: false,
        stars: 0,
        gemsEarned: 0,
        gamification: null,
        delta: null,
      });
    }

    // Calculate gems earned for passing this stage
    let stageGems = 0;
    let isFirstClear = false;
    let isPerfectBonus = false;

    if (!wasCompletedBefore) {
      isFirstClear = true;
      stageGems = FIRST_CLEAR_GEMS;
      if (stars === 3) {
        isPerfectBonus = true;
        stageGems += PERFECT_BONUS_GEMS;
      }
    } else if (stars === 3 && !wasPerfectBefore) {
      // Upgraded to 3 stars for the first time
      isPerfectBonus = true;
      stageGems = PERFECT_BONUS_GEMS;
    } else {
      // Replay reward capped per day
      const today = getLocalDateString(new Date(), timezone);
      const replayCountRows = await dbQuery<{ cnt: string }>(
        `select count(*)::text as cnt
         from public.mandarin_activity_logs
         where user_id = $1
           and activity_date = $2::date
           and activity_type = 'fill_blank'
           and (meta->>'isReplay')::boolean = true
           and gems_earned > 0`,
        [user.id, today]
      );
      const replayCount = Number(replayCountRows[0]?.cnt ?? 0);
      if (replayCount < MAX_DAILY_REPLAY_REWARDS) {
        stageGems = REPLAY_GEMS;
      }
    }

    const { summary, delta } = await recordUserActivity(
      user.id,
      "fill_blank",
      {
        hskLevel,
        stageNumber,
        score,
        totalQuestions,
        stars,
        isReplay: wasCompletedBefore,
      },
      timezone,
      stageGems
    );

    return NextResponse.json({
      progress: savedRows[0],
      passed: true,
      stars,
      isFirstClear,
      isPerfectBonus,
      gemsEarned: delta.gemsEarned + delta.milestoneBonus,
      gamification: summary,
      delta,
    });
  } catch (err) {
    console.error("POST /api/fill-blank/complete error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan hasil latihan" },
      { status: 500 }
    );
  }
}
