import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

const DEFAULT_SERIES_KEY = "default_home_series";

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const rows = await dbQuery<{ value: string | null }>(
      `select value from public.mandarin_app_settings where key = $1 limit 1`,
      [DEFAULT_SERIES_KEY]
    );
    return NextResponse.json({
      default_home_series: rows[0]?.value?.trim() || null,
    });
  } catch (err) {
    console.error("GET /api/admin/settings error:", err);
    return NextResponse.json(
      { error: "Gagal memuat pengaturan." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const raw =
      typeof body?.default_home_series === "string"
        ? body.default_home_series.trim()
        : "";
    const value = raw && raw.toLowerCase() !== "all" ? raw : null;

    await dbQuery(
      `insert into public.mandarin_app_settings (key, value, updated_at)
       values ($1, $2, now())
       on conflict (key) do update
         set value = excluded.value,
             updated_at = now()`,
      [DEFAULT_SERIES_KEY, value]
    );

    revalidatePath("/");
    return NextResponse.json({ ok: true, default_home_series: value });
  } catch (err) {
    console.error("PATCH /api/admin/settings error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan." },
      { status: 500 }
    );
  }
}
