import { NextResponse } from "next/server";
import { attachSessionCookie } from "@/lib/auth";
import { completeForcedPasswordChange } from "@/lib/users-store";

/** 임시 비밀번호 로그인 후 강제 변경 (세션 없이) */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      userId?: string;
      currentPassword?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    const userId = body.userId?.trim() ?? "";
    const currentPassword = body.currentPassword ?? "";
    const newPassword = body.newPassword ?? "";
    const confirmPassword = body.confirmPassword ?? "";

    if (!userId || !currentPassword || !newPassword) {
      return NextResponse.json(
        { error: "필수 항목을 입력해 주세요." },
        { status: 400 },
      );
    }
    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "새 비밀번호 확인이 일치하지 않습니다." },
        { status: 400 },
      );
    }

    const user = await completeForcedPasswordChange(
      userId,
      currentPassword,
      newPassword,
    );

    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        department: user.department ?? "",
        role: user.role,
        office: user.office ?? "",
      },
    });

    return attachSessionCookie(response, {
      id: user.id,
      name: user.name,
      department: user.department ?? "",
      role: user.role,
      office: user.office ?? "",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "비밀번호 변경에 실패했습니다.",
      },
      { status: 400 },
    );
  }
}
