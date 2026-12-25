import { NextRequest, NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const body = await req.json();
  const status = body?.status === "resolved" ? "resolved" : "open";

  await dbQuery(
    `update public.mandarin_video_feedback set status = $1 where id = $2`,
    [status, id]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  await dbQuery(`delete from public.mandarin_video_feedback where id = $1`, [
    id,
  ]);
  return NextResponse.json({ ok: true });
}
