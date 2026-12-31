import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

const DEFAULT_SERIES_KEY = "default_home_series";
const DEFAULT_CATEGORY_KEY = "default_home_category";

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const rows = await dbQuery<{ key: string; value: string | null }>(
      `select key, value from public.mandarin_app_settings where key in ($1, $2)`,
      [DEFAULT_SERIES_KEY, DEFAULT_CATEGORY_KEY]
    );
    const map = new Map(rows.map((r) => [r.key, r.value?.trim() || null]));
    return NextResponse.json({
      default_home_series: map.get(DEFAULT_SERIES_KEY) ?? null,
      default_home_category: map.get(DEFAULT_CATEGORY_KEY) ?? null,
    });
  } catch (err) {
    console.error("GET /api/admin/settings error:", err);
    return NextResponse.json(
      { error: "Gagal memuat pengaturan." },
      { status: 500 }
    );
  }
}

async function upsertSetting(key: string, value: string | null) {
  await dbQuery(
    `insert into public.mandarin_app_settings (key, value, updated_at)
     values ($1, $2, now())
     on conflict (key) do update
       set value = excluded.value,
           updated_at = now()`,
    [key, value]
  );
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const hasSeries = "default_home_series" in (body ?? {});
    const hasCategory = "default_home_category" in (body ?? {});

    const normalize = (v: unknown): string | null => {
      const raw = typeof v === "string" ? v.trim() : "";
      return raw && raw.toLowerCase() !== "all" ? raw : null;
    };

    const nextSeries = hasSeries ? normalize(body.default_home_series) : undefined;
    const nextCategory = hasCategory
      ? normalize(body.default_home_category)
      : undefined;

    if (hasCategory) {
      await upsertSetting(DEFAULT_CATEGORY_KEY, nextCategory ?? null);
    }
    if (hasSeries) {
      await upsertSetting(DEFAULT_SERIES_KEY, nextSeries ?? null);
    }

    revalidatePath("/");

    const rows = await dbQuery<{ key: string; value: string | null }>(
      `select key, value from public.mandarin_app_settings where key in ($1, $2)`,
      [DEFAULT_SERIES_KEY, DEFAULT_CATEGORY_KEY]
    );
    const map = new Map(rows.map((r) => [r.key, r.value?.trim() || null]));

    return NextResponse.json({
      ok: true,
      default_home_series: map.get(DEFAULT_SERIES_KEY) ?? null,
      default_home_category: map.get(DEFAULT_CATEGORY_KEY) ?? null,
    });
  } catch (err) {
    console.error("PATCH /api/admin/settings error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan." },
      { status: 500 }
    );
  }
}
