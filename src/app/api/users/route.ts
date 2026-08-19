import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { toPublicUser } from "@/lib/types";
import { createUserWithTempPassword, getAllUsers } from "@/lib/users-store";

export async function GET() {
  const sessionOrResponse = await requireApiAdmin();
  if (sessionOrResponse instanceof NextResponse) return sessionOrResponse;

  try {
    const users = await getAllUsers();
    return NextResponse.json({ users: users.map(toPublicUser) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "조회 실패" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const sessionOrResponse = await requireApiAdmin();
  if (sessionOrResponse instanceof NextResponse) return sessionOrResponse;

  try {
    const body = (await request.json()) as {
      id?: string;
      name?: string;
      department?: string;
      office?: string;
      role?: "admin" | "manager";
      active?: boolean;
    };

    if (!body.id || !body.name || !body.role) {
      return NextResponse.json(
        { error: "필수 항목을 입력해 주세요." },
        { status: 400 },
      );
    }

    const { user, temporaryPassword } = await createUserWithTempPassword({
      id: body.id,
      name: body.name,
      department: body.department,
      office: body.office,
      role: body.role,
      active: body.active,
    });

    return NextResponse.json({
      user: toPublicUser(user),
      temporaryPassword,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "생성 실패" },
      { status: 400 },
    );
  }
}
