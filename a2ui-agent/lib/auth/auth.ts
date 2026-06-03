import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/db/prisma";

export type UserRole = "user" | "admin";

// 开发环境 fallback 用户 ID
const DEV_USER_ID = "00000000-0000-0000-0000-000000000001";

/**
 * 确保用户存在于数据库（不存在则创建）。
 * 这是所有 API 操作的前置条件，防止 FK 约束违反。
 */
async function ensureUser(email: string, name: string, role: UserRole = "admin") {
  try {
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: { email, name, role },
      });
      console.log("[auth] Created user:", user.id, email);
    }
    return { id: user.id, email: user.email, name: user.name, role: user.role as UserRole };
  } catch (err) {
    console.error("[auth] ensureUser failed:", err instanceof Error ? err.message : String(err));
    // 数据库不可用时返回 null，让上层处理
    return null;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      ...((!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) && {
        enabled: false,
      }),
    }),
    // 开发环境简易凭证登录
    ...(process.env.NODE_ENV === "development"
      ? [
          Credentials({
            id: "dev",
            name: "开发环境登录",
            credentials: {
              email: { label: "Email", type: "text", value: "dev@example.com" },
              name: { label: "Name", type: "text", value: "Developer" },
            },
            async authorize(credentials) {
              const email =
                (credentials as { email: string }).email || "dev@example.com";
              const name =
                (credentials as { name: string }).name || "Developer";

              // 尝试在数据库中创建/查找用户
              const user = await ensureUser(email, name, "admin");
              if (user) {
                console.log("[auth] Dev login — DB user:", user.id);
                return user;
              }

              // 数据库完全不可用时的最后手段
              console.warn("[auth] Database unavailable, using fallback user ID");
              return {
                id: DEV_USER_ID,
                email,
                name,
                role: "admin" as UserRole,
              };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    jwt: ({ token, user }) => {
      if (user) {
        token.role = (user as { role?: string }).role ?? "user";
        token.id = user.id ?? token.sub;
      }
      return token;
    },
    session: ({ session, token }) => ({
      ...session,
      user: {
        ...session.user,
        id: token.id as string,
        role: (token.role as UserRole) ?? "user",
      },
    }),
  },
  pages: {
    signIn: "/auth/signin",
    error: "/auth/signin",
  },
  session: { strategy: "jwt" },
});
