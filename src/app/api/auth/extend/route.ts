import { NextResponse } from "next/server";
import { attachSessionCookie, getSessionUser } from "@/lib/auth";
import { unauthorizedResponse } from "@/lib/api-auth";

export async function POST() {
  const session = await getSessionUser();
  if (!session) {
    return unauthorizedResponse();
  }
  const response = NextResponse.json({ ok: true, user: session });
  return attachSessionCookie(response, session);
}
