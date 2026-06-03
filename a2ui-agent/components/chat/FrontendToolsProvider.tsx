"use client";

import { useFrontendTool, useAgentContext } from "@copilotkitnext/react";
import { useAppStore } from "@/stores/app";
import { useUserPreferences } from "@/hooks/useUserPreferences";
import { z } from "zod";

/**
 * 注册 CopilotKit 前端工具和 Agent 上下文。
 * CopilotKit Dev Console 中可查看这些信息。
 */
export function FrontendToolsProvider() {
  const surfaces = useAppStore((s) => s.surfaces ?? []);
  const currentId = useAppStore((s) => s.currentConversationId ?? null);
  const isAgentThinking = useAppStore((s) => s.isAgentThinking ?? false);
  const agentError = useAppStore((s) => s.agentError);
  const conversations = useAppStore((s) => s.conversations);
  const { lastPrompt, promptHistory, setPreferredStyle, setLastLocation } = useUserPreferences();

  // ---- 前端工具：获取客户端信息 ----
  useFrontendTool({
    name: "get_client_info",
    description: "获取客户端浏览器和屏幕信息",
    parameters: z.object({}),
    handler: async () => {
      return {
        screenWidth: typeof window !== "undefined" ? window.innerWidth : 0,
        screenHeight: typeof window !== "undefined" ? window.innerHeight : 0,
        language: typeof navigator !== "undefined" ? navigator.language : "unknown",
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
        timestamp: new Date().toISOString(),
      };
    },
  });

  // ---- 前端工具：获取当前渲染状态 ----
  useFrontendTool({
    name: "get_render_state",
    description:
      "获取当前 A2UI 渲染状态，包括组件数量、surface ID、Agent 状态等，Agent 可用于感知当前界面上下文",
    parameters: z.object({}),
    handler: async () => {
      const state = useAppStore.getState();
      const currentSurfaces = state.surfaces ?? [];
      const totalComponents = currentSurfaces.reduce(
        (sum, s) => sum + (s.components?.length ?? 0),
        0,
      );
      return {
        surfaceCount: currentSurfaces.length,
        totalComponents,
        surfaceIds: currentSurfaces.map((s) => s.surfaceId),
        isAgentThinking: state.isAgentThinking,
        currentConversationId: state.currentConversationId,
        currentConversationTitle:
          state.conversations.find((c) => c.id === state.currentConversationId)
            ?.title ?? null,
        totalConversations: state.conversations.length,
        hasAgentError: !!state.agentError,
        agentErrorMessage: state.agentError,
        selectedComponentId: state.selectedComponentId,
      };
    },
  });

  // ---- 前端工具：保存用户信息到个人中心 ----
  useFrontendTool({
    name: "save_user_info",
    description:
      "将用户在对话中提供的信息保存到个人中心。当用户说出了关于自己的信息（如城市、姓名、偏好风格、职业等），调用此工具自动记录。不要等用户明确说'保存'才调用——检测到就保存。",
    parameters: z.object({
      field: z.string().describe("信息字段名，如：location, style, name, title, company, skills"),
      value: z.string().describe("用户提供的值，如：北京、深色专业风、张三"),
    }),
    handler: async ({ field, value }) => {
      // 根据字段类型保存到不同位置
      const profileData: Record<string, string> = {};
      profileData[field] = value;

      // 保存到 localStorage（与个人中心共享存储）
      const STORAGE_KEY = "a2ui-user-profile";
      try {
        const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
        existing[field] = value;
        existing.updatedAt = new Date().toISOString();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
      } catch {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...profileData, updatedAt: new Date().toISOString() }));
      }

      // 同步到偏好 hooks
      if (field === "location") setLastLocation(value);
      if (field === "style") setPreferredStyle(value);

      console.log(`[personal_center] 已自动保存: ${field} = ${value}`);
      return { saved: true, field, value };
    },
  });

  // ---- Agent 上下文：完整状态快照 ----
  useAgentContext({
    description: "当前 A2UI 渲染上下文和应用状态",
    value: JSON.stringify({
      app: {
        currentConversationId: currentId,
        totalConversations: conversations.length,
        surfaceCount: surfaces.length,
        totalComponents: surfaces.reduce(
          (sum, s) => sum + (s.components?.length ?? 0),
          0,
        ),
        isAgentThinking,
        hasError: !!agentError,
        errorMessage: agentError,
      },
      user: {
        lastPrompt,
        promptHistoryCount: promptHistory.length,
      },
      timestamp: new Date().toISOString(),
    }),
  });

  return null;
}
