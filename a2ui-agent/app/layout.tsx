// antd v5 React 19 兼容（必须在 antd 组件之前引入）
import "@ant-design/v5-patch-for-react-19";

import type { Metadata } from "next";
import AppProviders from "@/components/AppProviders";
import "./globals.css";

export const metadata: Metadata = {
  title: "UI-Agent - AI 界面生成助手",
  description: "告诉我您需要什么样的界面，我会为您实时生成",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
