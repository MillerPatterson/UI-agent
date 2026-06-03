"use client";

import React, { useEffect } from "react";
import { Layout, Spin } from "antd";
import { useSession } from "next-auth/react";
import { LoginPage } from "@/components/auth/LoginPage";
import { AppHeader } from "@/components/common/AppHeader";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { LeftPanel } from "@/components/layout/LeftPanel";
import { CenterPanel } from "@/components/layout/CenterPanel";
import { DebugPanel } from "@/components/debug/DebugPanel";
import { registerCustomComponents } from "@/lib/a2ui/catalog";
import { useAppStore } from "@/stores/app";

// 注册自定义组件 —— 使用懒初始化，避免模块加载时的副作用
let customComponentsRegistered = false;

export default function HomePage() {
  const { data: session, status } = useSession();
  const fetchConversationList = useAppStore((s) => s.fetchConversationList);

  // 确认认证后拉取对话列表（替代之前的模块级 eager fetch）
  useEffect(() => {
    if (session?.user) {
      fetchConversationList();
    }
  }, [session?.user, fetchConversationList]);

  // 确保自定义组件在客户端已注册（在 useEffect 中避免 SSR 副作用）
  useEffect(() => {
    if (!customComponentsRegistered) {
      customComponentsRegistered = true;
      registerCustomComponents();
    }
  }, []);

  if (status === "loading") {
    return (
      <Layout style={{ minHeight: "100vh", display: "flex", justifyContent: "center", alignItems: "center" }}>
        <Spin size="large" tip="加载中...">
          <div style={{ minHeight: 80 }} />
        </Spin>
      </Layout>
    );
  }

  if (!session?.user) {
    return <LoginPage />;
  }

  return (
    <Layout style={{ height: "100vh", width: "100%" }}>
      <AppHeader user={session.user} />

      <Layout style={{ flex: 1, overflow: "hidden" }}>
        <ErrorBoundary>
          <LeftPanel />
        </ErrorBoundary>

        <ErrorBoundary>
          <CenterPanel />
        </ErrorBoundary>
      </Layout>

      <DebugPanel />
    </Layout>
  );
}
