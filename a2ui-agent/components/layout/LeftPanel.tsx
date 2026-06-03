"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Layout, Button, List, Popconfirm, Badge, Typography, Spin, App } from "antd";
import {
  PlusOutlined,
  InboxOutlined,
  MessageOutlined,
  CloseCircleOutlined,
} from "@ant-design/icons";
import { CopilotChat } from "@copilotkitnext/react";
import { useCopilotKit, useAgent } from "@copilotkitnext/react";
import { useConversation } from "@/hooks/useConversation";
import { useAppStore } from "@/stores/app";

const { Sider } = Layout;
const { Text } = Typography;

export function LeftPanel() {
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const pendingPrompt = useAppStore((s) => s.pendingPrompt);
  const setPendingPrompt = useAppStore((s) => s.setPendingPrompt);
  const createConversation = useAppStore((s) => s.createConversation);
  const currentConversationDetail = useAppStore((s) => s.currentConversationDetail);
  const cancelAgent = useAppStore((s) => s.cancelAgent);
  const isAgentThinking = useAppStore((s) => s.isAgentThinking);
  const agentError = useAppStore((s) => s.agentError);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitRef = useRef(false);

  const { copilotkit } = useCopilotKit();
  const { agent } = useAgent({ agentId: "default" });
  const { message: msgApi } = App.useApp();

  const {
    conversations,
    currentId,
    loading: convLoading,
    create: createConv,
    load: loadConv,
    archive: archiveConv,
  } = useConversation();

  const injectedConvId = useRef<string | null>(null);

  // ---- 新建对话 ----
  const handleNewConversation = useCallback(async () => {
    if (isSubmitting || submitRef.current) return;
    submitRef.current = true;
    setIsSubmitting(true);
    try {
      injectedConvId.current = null;
      const conv = await createConv("新对话");
      if (conv) {
        msgApi.success("已创建新对话");
      } else {
        msgApi.error("创建失败，请检查后端服务");
      }
    } catch {
      msgApi.error("网络错误，请稍后重试");
    } finally {
      setIsSubmitting(false);
      setTimeout(() => { submitRef.current = false; }, 500);
    }
  }, [createConv, isSubmitting]);

  // ---- 选择对话 ----
  const handleSelectConversation = useCallback(
    (id: string) => {
      injectedConvId.current = null;
      loadConv(id);
    },
    [loadConv],
  );

  // ---- 历史消息注入 ----
  useEffect(() => {
    if (!currentId) return;
    if (injectedConvId.current === currentId) return;

    const messages = currentConversationDetail?.messages;
    if (!messages || messages.length === 0) return;

    const timer = setTimeout(() => {
      if (injectedConvId.current === currentId) return;

      let injected = 0;
      for (const m of messages) {
        if (!m.content) continue;
        agent.addMessage({
          id: m.id,
          role: (m.role as "user" | "assistant") ?? "user",
          content: m.content,
        });
        injected++;
      }

      if (injected > 0) {
        injectedConvId.current = currentId;
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [currentId, currentConversationDetail, agent]);

  // ---- 归档对话 ----
  const handleArchiveConversation = useCallback(
    async (id: string) => {
      await archiveConv(id);
      msgApi.success("已归档对话");
    },
    [archiveConv],
  );

  // ---- 取消 Agent ----
  const handleCancel = useCallback(() => {
    cancelAgent();
  }, [cancelAgent]);

  // ---- 模板点击 → 创建对话 → 发送消息 ----
  useEffect(() => {
    if (!pendingPrompt) return;
    if (submitRef.current) return;

    let cancelled = false;
    submitRef.current = true;

    const send = async () => {
      try {
        msgApi.loading({ content: "正在创建对话...", key: "template", duration: 0 });

        // 第一步：创建对话
        const conv = await createConversation(pendingPrompt.title);
        if (!conv) {
          msgApi.error({ content: "创建对话失败，请检查后端服务", key: "template" });
          setPendingPrompt(null);
          return;
        }
        if (cancelled) { setPendingPrompt(null); return; }

        msgApi.success({ content: "对话已创建，AI 正在思考...", key: "template", duration: 1 });

        // 等待 CopilotChat 挂载
        await new Promise((r) => setTimeout(r, 300));

        if (cancelled) { setPendingPrompt(null); return; }

        const { prompt } = pendingPrompt;
        setPendingPrompt(null);

        // 第二步：发送消息
        agent.addMessage({
          id: crypto.randomUUID(),
          role: "user",
          content: prompt,
        });

        // 第三步：启动 Agent（添加超时保护）
        const AGENT_TIMEOUT = 120000; // 2 分钟
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("AI 响应超时，请检查 API 配置或网络连接")), AGENT_TIMEOUT)
        );
        await Promise.race([
          copilotkit.runAgent({ agent }),
          timeoutPromise,
        ]);
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : "未知错误";
          msgApi.error({ content: msg.slice(0, 80), key: "template", duration: 5 });
          // 同时设置 store 中的错误，让 CenterPanel 也显示
          useAppStore.getState().setAgentError(msg.slice(0, 100));
        }
        setPendingPrompt(null);
      }
    };

    send();

    return () => {
      cancelled = true;
      setTimeout(() => { submitRef.current = false; }, 500);
    };
  }, [pendingPrompt]);

  if (!sidebarOpen) return null;

  return (
    <Sider
      width={280}
      style={{
        background: "var(--sidebar-gradient, linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%))",
        borderRight: "1px solid var(--border-color, #e2e8f0)",
        overflow: "auto",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        {/* 顶部操作区 */}
        <div style={{ padding: "16px 12px 12px" }}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            block
            onClick={handleNewConversation}
            loading={convLoading || isSubmitting}
            disabled={isAgentThinking}
            style={{
              background: "linear-gradient(135deg, #3b82f6, #6366f1)",
              border: "none",
              height: 42,
              fontSize: 14,
              fontWeight: 600,
              borderRadius: 10,
              boxShadow: "0 2px 8px rgba(59,130,246,0.3)",
            }}
          >
            新建对话
          </Button>

          {/* Agent 运行中 — 状态栏 */}
          {isAgentThinking && (
            <div style={{ marginTop: 8 }}>
              <div
                style={{
                  padding: "8px 12px",
                  background: "#fef3c7",
                  borderRadius: 8,
                  border: "1px solid #fcd34d",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <span style={{ fontSize: 12, color: "#92400e", flex: 1 }}>
                  <Spin size="small" style={{ marginRight: 6 }} />
                  AI 正在生成...
                </span>
                <Button
                  size="small"
                  danger
                  icon={<CloseCircleOutlined />}
                  onClick={handleCancel}
                  style={{ fontSize: 11, borderRadius: 6 }}
                >
                  取消
                </Button>
              </div>
            </div>
          )}

          {/* Agent 错误 */}
          {agentError && (
            <div
              style={{
                marginTop: 8,
                padding: "8px 12px",
                background: "#fee2e2",
                borderRadius: 8,
                border: "1px solid #fecaca",
                fontSize: 12,
                color: "#991b1b",
              }}
            >
              {agentError}
            </div>
          )}
        </div>

        {/* 对话列表 */}
        <List
          dataSource={conversations}
          locale={{ emptyText: "暂无对话记录" }}
          style={{ flex: 1, overflow: "auto", padding: "0 8px" }}
          renderItem={(item) => (
            <List.Item
              onClick={() => handleSelectConversation(item.id)}
              style={{
                cursor: "pointer",
                padding: "12px 14px",
                borderRadius: 10,
                margin: "0 2px 3px",
                background: item.id === currentId
                  ? "rgba(59,130,246,0.08)"
                  : undefined,
                border: "none",
                transition: "all 0.2s ease",
              }}
              onMouseEnter={(e) => {
                if (item.id !== currentId) {
                  (e.currentTarget as HTMLElement).style.background = "rgba(0,0,0,0.03)";
                }
              }}
              onMouseLeave={(e) => {
                if (item.id !== currentId) {
                  (e.currentTarget as HTMLElement).style.background = "";
                }
              }}
              actions={[
                <Popconfirm
                  key="archive"
                  title="确认归档此对话？"
                  onConfirm={(e) => {
                    e?.stopPropagation();
                    handleArchiveConversation(item.id);
                  }}
                  onCancel={(e) => e?.stopPropagation()}
                >
                  <Button
                    type="text"
                    size="small"
                    icon={<InboxOutlined />}
                    onClick={(e) => e.stopPropagation()}
                    style={{ color: "#94a3b8" }}
                  />
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                avatar={
                  <Badge count={item._count.messages} size="small" overflowCount={99}>
                    <div style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: item.id === currentId
                        ? "linear-gradient(135deg, #3b82f6, #6366f1)"
                        : "linear-gradient(135deg, #e2e8f0, #cbd5e1)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}>
                      <MessageOutlined style={{ fontSize: 16, color: item.id === currentId ? "#fff" : "#64748b" }} />
                    </div>
                  </Badge>
                }
                title={
                  <Text ellipsis style={{ maxWidth: 140, fontSize: 13, fontWeight: item.id === currentId ? 600 : 400 }}>
                    {item.title ?? "未命名对话"}
                  </Text>
                }
                description={
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {new Date(item.updatedAt).toLocaleDateString("zh-CN")}
                  </Text>
                }
              />
            </List.Item>
          )}
        />

        {/* CopilotChat */}
        <div
          style={{
            borderTop: "1px solid var(--border-color, #e2e8f0)",
            flexShrink: 0,
            padding: "4px",
          }}
        >
          <CopilotChat
            key={currentId ?? "default"}
            threadId={currentId ?? undefined}
            labels={{
              modalHeaderTitle: "AI 界面助手",
              chatInputPlaceholder: "描述您需要的界面...",
              welcomeMessageText: "",
            }}
          />
        </div>
      </div>
    </Sider>
  );
}
