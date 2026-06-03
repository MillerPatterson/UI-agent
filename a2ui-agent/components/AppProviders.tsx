"use client";

import { AntdRegistry } from "@ant-design/nextjs-registry";
import { ConfigProvider, App as AntApp } from "antd";
import zhCN from "antd/locale/zh_CN";
import { SessionProvider } from "next-auth/react";
import { CopilotKitProvider } from "@copilotkitnext/react";
import "@copilotkitnext/react/styles.css";
import { customA2UIActivityRenderer } from "@/components/chat/A2UICustomRenderer";
import { FrontendToolsProvider } from "@/components/chat/FrontendToolsProvider";

const activityRenderers = [customA2UIActivityRenderer];

const antdTheme = {
  token: {
    colorPrimary: "#3b82f6",
    borderRadius: 10,
    fontSize: 14,
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', 'Inter', 'Segoe UI', Roboto, sans-serif",
  },
};

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AntdRegistry>
        <ConfigProvider theme={antdTheme} locale={zhCN}>
          <AntApp>
            {/*
              CopilotKit 功能成本说明：
              ✅ FREE: runtimeUrl(本地), useSingleEndpoint, renderActivityMessages, showDevConsole
              ✅ FREE: useFrontendTool, useAgentContext, useAgent, CopilotChat, threadId
              💰 PAID: CopilotKit Cloud (Intelligence Platform) — threads持久化/云端管理
              💰 PAID: LLM API — DeepSeek/DashScope 按 token 计费
              💰 PAID: Tavily Search API — 免费层 1000次/月
            */}
            <CopilotKitProvider
              runtimeUrl="/api/copilotkit"
              useSingleEndpoint={true}
              renderActivityMessages={activityRenderers}
              showDevConsole={process.env.NODE_ENV === "development"}
            >
              <FrontendToolsProvider />
              {children}
            </CopilotKitProvider>
          </AntApp>
        </ConfigProvider>
      </AntdRegistry>
    </SessionProvider>
  );
}
