import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { getDb } from "./db";

const SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "iot-counter-dev-secret-change-in-production",
);

const COOKIE_NAME = "iot_session";

export async function verifyCredentials(username: string, password: string): Promise<boolean> {
  const db = getDb();
  const user = db.prepare("SELECT password_hash FROM users WHERE username = ?").get(username) as
    | { password_hash: string }
    | undefined;
  if (!user) return false;
  return bcrypt.compare(password, user.password_hash);
}

export async function createSession(username: string) {
  const token = await new SignJWT({ username })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("24h")
    .sign(SECRET);

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSession(): Promise<{ username: string } | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, SECRET);
    return { username: payload.username as string };
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<{ username: string }> {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  return session;
}
