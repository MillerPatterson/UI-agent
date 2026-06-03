import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";

const DEV_USER_ID = "00000000-0000-0000-0000-000000000001";

export const GET = auth(async (req) => {
  if (!req.auth?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const conversations = await prisma.conversation.findMany({
    where: { userId: req.auth.user.id, status: "active" },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: {
      id: true,
      title: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
  });

  return NextResponse.json({ conversations });
});

export const POST = auth(async (req) => {
  if (!req.auth?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { title, surfaceId } = (await req.json().catch(() => ({}))) as {
    title?: string;
    surfaceId?: string;
  };

  const userId = req.auth.user.id;

  // 确保用户存在——处理 dev login 的 fallback UUID 情况
  const userExists = await prisma.user.findUnique({ where: { id: userId } });
  if (!userExists) {
    // 用户不存在 → 创建用户（dev 环境 fallback）
    const email = (req.auth.user as { email?: string }).email ?? "dev@example.com";
    const name = (req.auth.user as { name?: string }).name ?? "Developer";
    try {
      await prisma.user.create({
        data: { id: userId, email, name, role: "admin" },
      });
    } catch {
      // 如果连创建用户都失败（如 PostgreSQL UUID 格式不兼容），返回明确错误
      return NextResponse.json(
        { error: "无法创建用户记录，请检查数据库连接" },
        { status: 500 },
      );
    }
  }

  const conversation = await prisma.conversation.create({
    data: {
      userId,
      title: title ?? "新对话",
      status: "active",
    },
  });

  if (surfaceId) {
    await prisma.surfaceState.create({
      data: {
        conversationId: conversation.id,
        surfaceId,
        dataModel: {},
        componentTree: {},
      },
    });
  }

  return NextResponse.json({ conversation }, { status: 201 });
});
