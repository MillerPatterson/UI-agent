// ===== DashScope 图片生成工具 =====
// 使用通义万相 (wanx-v1) 生成 AI 图片
// 免费额度：200 张/月

import { defineTool } from "@copilotkit/runtime/v2";
import { z } from "zod";

const DASHSCOPE_IMG_URL =
  "https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis";

interface DashScopeTask {
  task_id: string;
  task_status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED";
  output?: {
    results?: { url: string }[];
    message?: string;
  };
}

async function pollTask(taskId: string, maxRetries = 20): Promise<string[]> {
  const key = process.env.DASHSCOPE_API_KEY;
  if (!key) return [];

  for (let i = 0; i < maxRetries; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      const res = await fetch(
        `https://dashscope.aliyuncs.com/api/v1/tasks/${taskId}`,
        { headers: { Authorization: `Bearer ${key}` } },
      );
      const data = (await res.json()) as DashScopeTask;
      if (data.task_status === "SUCCEEDED") {
        return (data.output?.results ?? []).map((r) => r.url);
      }
      if (data.task_status === "FAILED") {
        console.warn("[imageGen] Task failed:", data.output?.message);
        return [];
      }
    } catch {
      return [];
    }
  }
  return [];
}

export const imageGenTool = defineTool({
  name: "generate_images",
  description:
    "使用 AI 生成图片。当 Pexels 搜索不到合适的图片时，用此工具根据文字描述生成对应的 AI 图片。适用于：产品展示图、概念插图、背景图、图标等。每张图片约需 10-20 秒生成。",
  parameters: z.object({
    prompt: z.string().describe("图片的英文描述，如 'a modern smartphone on white background, product photography'"),
    count: z.number().optional().default(2).describe("生成图片数量（1-4）"),
    size: z.enum(["1024*1024", "720*1280", "1280*720"]).optional().default("1024*1024").describe("图片尺寸"),
  }),
  execute: async ({ prompt, count, size }) => {
    const key = process.env.DASHSCOPE_API_KEY;
    if (!key) {
      return {
        success: false,
        error: "DashScope API key 未配置",
        images: [] as string[],
      };
    }

    const n = Math.min(count ?? 2, 4);
    const imageUrls: string[] = [];

    try {
      // 提交生成任务（异步）
      const res = await fetch(DASHSCOPE_IMG_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "X-DashScope-Async": "enable",
        },
        body: JSON.stringify({
          model: "wanx-v1",
          input: { prompt },
          parameters: { size: size ?? "1024*1024", n },
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        return { success: false, error: `API 请求失败 (${res.status})`, images: [] };
      }

      const data = (await res.json()) as DashScopeTask;
      if (!data.task_id) {
        return { success: false, error: "未获取到任务 ID", images: [] };
      }

      // 轮询等待结果
      const urls = await pollTask(data.task_id);
      imageUrls.push(...urls);

      return {
        success: imageUrls.length > 0,
        images: imageUrls,
        prompt,
        model: "wanx-v1",
        _hint:
          imageUrls.length > 0
            ? `成功生成 ${imageUrls.length} 张 AI 图片。在界面中使用 Image 组件的 src 属性引用这些 URL。`
            : "图片生成任务已提交但未完成，请稍后重试或使用 fallback 图片。",
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "图片生成失败",
        images: [],
      };
    }
  },
});
