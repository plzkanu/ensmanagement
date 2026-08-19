import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { toPublicUser } from "@/lib/types";
import { deleteUser, updateUser } from "@/lib/users-store";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const sessionOrResponse = await requireApiAdmin();
  if (sessionOrResponse instanceof NextResponse) return sessionOrResponse;

  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      name?: string;
      department?: string;
      office?: string;
      role?: "admin" | "manager";
      active?: boolean;
      password?: string;
    };

    const user = await updateUser(id, body);
    return NextResponse.json({ user: toPublicUser(user) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "수정 실패" },
      { status: 400 },
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const sessionOrResponse = await requireApiAdmin();
  if (sessionOrResponse instanceof NextResponse) return sessionOrResponse;

  try {
    const { id } = await context.params;
    await deleteUser(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "삭제 실패" },
      { status: 400 },
    );
  }
}
