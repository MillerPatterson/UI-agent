"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Layout, Typography, Button, Result, Spin, Space, App } from "antd";
import { HomeOutlined, PartitionOutlined, CloseCircleOutlined, CheckOutlined, BgColorsOutlined, LayoutOutlined, ReloadOutlined } from "@ant-design/icons";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore } from "@/stores/app";
import { useUserPreferences } from "@/hooks/useUserPreferences";
import { RenderA2UITree } from "@/lib/a2ui/render-surface";
import { WelcomeGallery } from "@/components/welcome/WelcomeGallery";
import { ComponentTreePanel } from "@/components/editor/ComponentTreePanel";
import { ComponentInspector } from "@/components/editor/ComponentInspector";
import { useCopilotKit } from "@copilotkitnext/react";
import { useAgent } from "@copilotkitnext/react";

const { Content } = Layout;
const { Text } = Typography;

const fadeSlide = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
};

export function CenterPanel() {
  const surfaces = useAppStore((s) => s.surfaces);
  const runAgentAction = useAppStore((s) => s.runAgentAction);
  const currentId = useAppStore((s) => s.currentConversationId);
  const currentConversationDetail = useAppStore((s) => s.currentConversationDetail);
  const conversationVersion = useAppStore((s) => s.conversationVersion);
  const agentError = useAppStore((s) => s.agentError);
  const setAgentError = useAppStore((s) => s.setAgentError);
  const setPendingPrompt = useAppStore((s) => s.setPendingPrompt);
  const goHome = useAppStore((s) => s.goHome);
  const editorOpen = useAppStore((s) => s.editorOpen);
  const toggleEditor = useAppStore((s) => s.toggleEditor);
  const selectedComponentId = useAppStore((s) => s.selectedComponentId);
  const setSelectedComponentId = useAppStore((s) => s.setSelectedComponentId);
  const cancelAgent = useAppStore((s) => s.cancelAgent);
  const isAgentThinking = useAppStore((s) => s.isAgentThinking);
  const { updateLastPrompt } = useUserPreferences();
  const { copilotkit } = useCopilotKit();
  const { agent } = useAgent({ agentId: "default" });

  // 缓存 agent 引用 — 确保操作按钮回调始终可用
  const agentRef = useRef(agent);
  const copilotkitRef = useRef(copilotkit);
  useEffect(() => {
    if (agent) agentRef.current = agent;
    if (copilotkit) copilotkitRef.current = copilotkit;
  }, [agent, copilotkit]);

  // 模板卡片点击
  const handlePromptSelect = useCallback(
    (prompt: string, title: string, _category: string) => {
      updateLastPrompt(prompt);
      setPendingPrompt({ prompt, title: title || "新对话" });
    },
    [updateLastPrompt, setPendingPrompt],
  );

  const handleRetry = useCallback(() => {
    setAgentError(null);
    goHome();
  }, [setAgentError, goHome]);

  const handleCancelAgent = useCallback(() => {
    cancelAgent();
    goHome();
  }, [cancelAgent, goHome]);

  // 生成区操作按钮
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const handleSurfaceAction = useCallback(
    (action: string) => {
      const effectiveAgent = agent ?? agentRef.current;
      const effectiveKit = copilotkit ?? copilotkitRef.current;
      if (!effectiveAgent) {
        msgApi.warning("助手连接中断，请刷新页面后重试");
        return;
      }

      const prompts: Record<string, string> = {
        approve: "满意，这个界面很好",
        color: "请修改配色方案",
        layout: "请调整布局结构",
        regenerate: "请重新生成这个界面",
      };
      const prompt = prompts[action] ?? action;

      setActionLoading(action);
      effectiveAgent.addMessage({
        id: crypto.randomUUID(),
        role: "user",
        content: prompt,
      });
      effectiveKit.runAgent({ agent: effectiveAgent }).finally(() => {
        setActionLoading(null);
      });
    },
    [agent, copilotkit],
  );

  // 使用 App.useApp 获取 message 实例（用于操作按钮失败提示）
  const { message: msgApi } = App.useApp();

  return (
    <Content key={conversationVersion} style={{ flex: 1, overflow: "auto", background: "#fff" }}>
      <AnimatePresence mode="wait">
        {agentError ? (
            <motion.div
              key="error"
              {...fadeSlide}
              transition={{ duration: 0.3 }}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "100%",
              }}
            >
              <Result
                status="warning"
                title="生成失败"
                subTitle={agentError}
                extra={[
                  <Button key="retry" type="primary" onClick={handleRetry}>
                    返回首页重试
                  </Button>,
                ]}
              />
            </motion.div>
          ) : surfaces.length > 0 ? (
            <motion.div
              key="render"
              {...fadeSlide}
              transition={{ duration: 0.3 }}
              style={{ display: "flex", minHeight: "100%", background: "#f5f5f5", justifyContent: "center" }}
            >
              <div style={{ flex: 1, overflow: "auto", padding: "24px", maxWidth: 1200, width: "100%" }}>
                <div style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
                  <Button
                    type="text"
                    icon={<HomeOutlined />}
                    onClick={goHome}
                    style={{ color: "#6b7280" }}
                  >
                    返回首页
                  </Button>
                  <Button
                    type="text"
                    icon={<PartitionOutlined />}
                    onClick={toggleEditor}
                    style={{ color: editorOpen ? "#3b82f6" : "#6b7280" }}
                  >
                    {editorOpen ? "隐藏" : "组件树"}
                  </Button>
                </div>
                {/* 对话消息区 */}
                {currentConversationDetail?.messages && currentConversationDetail.messages.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    {currentConversationDetail.messages
                      .filter((m) => m.role === "user" || m.role === "assistant")
                      .slice(-12)
                      .map((msg) => (
                        <div
                          key={msg.id}
                          style={{
                            marginBottom: 8,
                            padding: "8px 14px",
                            borderRadius: 8,
                            background: msg.role === "user" ? "#e8f0fe" : "#f8fafc",
                            border: msg.role === "user" ? "1px solid #bfdbfe" : "1px solid #e2e8f0",
                            fontSize: 13,
                            lineHeight: 1.6,
                            color: "#334155",
                            maxWidth: 800,
                            marginLeft: msg.role === "user" ? "auto" : 0,
                            marginRight: msg.role === "user" ? 0 : "auto",
                          }}
                        >
                          <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 2 }}>
                            {msg.role === "user" ? "你" : "AI 助手"}
                          </div>
                          <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                            {msg.textContent ?? (() => {
                              try { return JSON.parse(msg.content).text ?? msg.content; } catch { return msg.content; }
                            })()}
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                <RenderA2UITree
                  surfaces={surfaces}
                  onAction={runAgentAction ?? undefined}
                  selectedComponentId={selectedComponentId}
                  onSelectComponent={setSelectedComponentId}
                />

                {/* 生成区操作栏 — 仅在 Agent 完成生成后显示 */}
                {!isAgentThinking && (
                  <div
                    style={{
                      marginTop: 24,
                      padding: "16px 20px",
                      background: "#fff",
                      borderRadius: 12,
                      border: "1px solid #e2e8f0",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Space size="middle">
                      <Button
                        type="primary"
                        icon={<CheckOutlined />}
                        onClick={() => handleSurfaceAction("approve")}
                        loading={actionLoading === "approve"}
                        disabled={!!actionLoading}
                        style={{ background: "#10b981", borderColor: "#10b981" }}
                      >
                        满意
                      </Button>
                      <Button
                        icon={<BgColorsOutlined />}
                        onClick={() => handleSurfaceAction("color")}
                        loading={actionLoading === "color"}
                        disabled={!!actionLoading}
                      >
                        修改配色
                      </Button>
                      <Button
                        icon={<LayoutOutlined />}
                        onClick={() => handleSurfaceAction("layout")}
                        loading={actionLoading === "layout"}
                        disabled={!!actionLoading}
                      >
                        调整布局
                      </Button>
                      <Button
                        icon={<ReloadOutlined />}
                        onClick={() => handleSurfaceAction("regenerate")}
                        loading={actionLoading === "regenerate"}
                        disabled={!!actionLoading}
                      >
                        重新生成
                      </Button>
                    </Space>
                  </div>
                )}
              </div>

              {editorOpen && (
                <div style={{ display: "flex", flexDirection: "column", borderLeft: "1px solid #e8ecf0", width: 280, flexShrink: 0 }}>
                  <ComponentTreePanel />
                  {selectedComponentId && <ComponentInspector />}
                </div>
              )}
            </motion.div>
          ) : currentId && surfaces.length === 0 ? (
            <motion.div
              key="waiting"
              {...fadeSlide}
              transition={{ duration: 0.3 }}
              style={{
                display: "flex",
                flexDirection: "column",
                minHeight: "100%",
                position: "relative",
              }}
            >
              <div style={{ padding: "16px 24px", borderBottom: "1px solid #e2e8f0", display: "flex", alignItems: "center", gap: 12 }}>
                <Button
                  type="text"
                  icon={<HomeOutlined />}
                  onClick={goHome}
                  style={{ color: "#6b7280" }}
                >
                  返回首页
                </Button>
                <Text strong style={{ fontSize: 14, color: "#334155" }}>
                  {currentConversationDetail?.title ?? "对话记录"}
                </Text>
                {isAgentThinking && <Spin size="small" style={{ marginLeft: 8 }} />}
              </div>

              {/* 对话历史消息 */}
              <div style={{ flex: 1, overflow: "auto", padding: "24px", maxWidth: 800, width: "100%", margin: "0 auto" }}>
                {currentConversationDetail?.messages && currentConversationDetail.messages.length > 0 ? (
                  <div>
                    {currentConversationDetail.messages
                      .filter((m) => m.role === "user" || m.role === "assistant")
                      .map((msg) => (
                        <div
                          key={msg.id}
                          style={{
                            marginBottom: 16,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: msg.role === "user" ? "flex-end" : "flex-start",
                          }}
                        >
                          <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>
                            {msg.role === "user" ? "你" : "AI 助手"}
                          </div>
                          <div
                            style={{
                              padding: "12px 18px",
                              borderRadius: 12,
                              background: msg.role === "user" ? "#eff6ff" : "#f8fafc",
                              border: msg.role === "user" ? "1px solid #bfdbfe" : "1px solid #e2e8f0",
                              fontSize: 14,
                              lineHeight: 1.7,
                              color: "#1e293b",
                              maxWidth: "100%",
                              whiteSpace: "pre-wrap",
                              wordBreak: "break-word",
                            }}
                          >
                            {msg.textContent ?? (() => {
                              try { return JSON.parse(msg.content).text ?? msg.content; } catch { return msg.content; }
                            })()}
                          </div>
                        </div>
                      ))}
                  </div>
                ) : (
                  <div style={{ textAlign: "center", padding: 60 }}>
                    {isAgentThinking ? (
                      <>
                        <Spin size="large" />
                        <div style={{ marginTop: 16 }}>
                          <Text type="secondary" style={{ fontSize: 15 }}>
                            AI 正在生成界面...
                          </Text>
                        </div>
                        <Button
                          type="default"
                          danger
                          icon={<CloseCircleOutlined />}
                          onClick={handleCancelAgent}
                          style={{ marginTop: 16 }}
                        >
                          取消生成
                        </Button>
                      </>
                    ) : (
                      <Text type="secondary" style={{ fontSize: 15 }}>
                        在左侧输入框中描述你的需求，AI 将为你生成界面
                      </Text>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="welcome"
              {...fadeSlide}
              transition={{ duration: 0.3 }}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "100%",
              }}
            >
              <WelcomeGallery onPromptSelect={handlePromptSelect} />
            </motion.div>
          )}
        </AnimatePresence>
    </Content>
  );
}
