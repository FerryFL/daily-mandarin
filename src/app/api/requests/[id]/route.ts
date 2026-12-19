import { NextRequest, NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json();
  const status = body.status;

  if (!["pending", "approved", "rejected"].includes(status)) {
    return NextResponse.json({ error: "Status tidak valid." }, { status: 400 });
  }

  try {
    const rows = await dbQuery(
      `update public.mandarin_video_requests
       set status = $1,
           created_video_id = coalesce($2, created_video_id)
       where id = $3
       returning *`,
      [status, body.created_video_id ?? null, id]
    );

    if (rows.length === 0) {
      return NextResponse.json({ error: "Request tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({ data: rows[0] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal mengubah status request";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;

  try {
    await dbQuery(`delete from public.mandarin_video_requests where id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menghapus request";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
