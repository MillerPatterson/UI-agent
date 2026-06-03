import { defineTool } from "@copilotkit/runtime/v2";
import { z } from "zod";
import { matchFallbackImages, matchFallbackTextContent } from "./fallbackData";
import { searchPexelsPhotos, searchPexelsVideos } from "./pexelsSearch";
import { appendLog } from "@/lib/debug/serverLogs";

const TEXT_TIMEOUT_MS = 15000;

// 低质量域名黑名单
const LOW_QUALITY_DOMAINS = [
  "zhihu.com", "baijiahao.baidu.com", "sohu.com", "360doc.com",
  "douyin.com", "kuaishou.com", "xiaohongshu.com", "csdn.net",
  "jiankang.com", "39.net", "pclady.com.cn", "youlai.cn",
];

// URL 有效性检查
function isValidUrl(url: string): boolean {
  if (!url || url === "无" || url === "" || url === "null") return false;
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();
    // 排除低质量域名
    if (LOW_QUALITY_DOMAINS.some((d) => hostname.includes(d))) return false;
    return true;
  } catch {
    return false;
  }
}

// 内容质量检查
function isQualitySnippet(snippet: string): boolean {
  if (!snippet || snippet.length < 30) return false;
  // 排除纯广告/纯导航类内容
  const spamPatterns = [
    /^https?:\/\//, /^点击查看/, /^立即购买/, /^扫码/,
    /^广告/, /^推荐阅读/, /^相关文章/,
  ];
  return !spamPatterns.some((p) => p.test(snippet.trim()));
}

interface TextResult {
  title: string;
  url: string;
  snippet: string;
}

// ===== 中文→英文翻译（用于 Tavily 搜索）=====
const CN_TO_EN_MAP: Record<string, string> = {
  "手机": "smartphone", "电脑": "computer", "汽车": "car", "美食": "food",
  "天气": "weather", "风景": "landscape", "建筑": "architecture", "办公": "office",
  "医疗": "medical", "教育": "education", "金融": "finance", "运动": "sports",
  "音乐": "music", "科技": "technology", "自然": "nature", "城市": "city",
  "数据": "data", "产品": "product", "团队": "team", "旅游": "travel",
  "仪表盘": "dashboard", "监控": "monitoring", "报表": "report", "看板": "kanban",
  "简历": "resume", "注册": "registration", "问卷": "survey", "落地页": "landing page",
  "个人主页": "profile", "任务": "task", "项目": "project", "财务": "finance",
  "电商": "ecommerce", "营销": "marketing", "销售": "sales", "客户": "customer",
  "订单": "order", "库存": "inventory", "物流": "logistics", "支付": "payment",
  "社交": "social", "聊天": "chat", "视频": "video", "音频": "audio",
};

/** 中文 query → 英文关键词（用于 Tavily） */
function toEnglishQuery(query: string): string {
  let result = query;
  for (const [cn, en] of Object.entries(CN_TO_EN_MAP)) {
    result = result.replace(new RegExp(cn, "g"), en);
  }
  // 移除残余中文
  result = result.replace(/[一-龥]+/g, " ").replace(/\s+/g, " ").trim();
  return result || query;
}
async function searchViaTavily(query: string): Promise<TextResult[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return [];

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        query,
        max_results: 8,
        search_depth: "basic",
        include_answer: false,
        include_images: false,
      }),
      signal: AbortSignal.timeout(TEXT_TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`[tavily] HTTP ${res.status}`);
      return [];
    }

    const data = (await res.json()) as {
      results?: { title: string; url: string; content: string }[];
    };

    const results = data.results ?? [];
    return results
      .filter((r) => {
        if (!r.content || r.content.length < 30) return false;
        if (!isQualitySnippet(r.content)) return false;
        if (r.url && !isValidUrl(r.url)) return false;
        return true;
      })
      .map((r) => ({
        title: r.title || query,
        url: isValidUrl(r.url) ? r.url : "",
        snippet: r.content.slice(0, 600),
      }));
  } catch (err) {
    console.warn("[tavily] Search error:", err instanceof Error ? err.message : String(err));
    return [];
  }
}

// ===== Qwen 文本生成（作为搜索补充 — 用训练知识生成搜索结果） =====
const QWEN_SEARCH_PROMPT = `你是一个专业搜索助手。请针对搜索关键词返回高质量信息。

## 搜索策略
1. 优先提供权威来源的信息：官方网站、百科、知名媒体、行业门户
2. 产品类：提供产品评测、参数规格、价格、用户评价
3. 数据类：提供最新统计数据、行业报告、趋势分析
4. 美食/旅行类：提供推荐榜单、攻略、评分、特色介绍
5. 商务/企业类：提供公司介绍、业务范围、行业地位

## 结果筛选标准
- 时效性：优先最近 1 年的信息
- 信息密度：包含具体数字、事实、案例的结果优先

## 输出格式
返回 JSON 数组，每条包含：
- title: 简短准确的标题（≤30字）
- url: 真实链接，不知道填""
- snippet: 摘要 80-200 字，必须包含具体数据和事实（数字、百分比、日期、案例等）

如果信息不足（< 3 条），在最后一条的 snippet 中标注 "[建议：改用关键词 XXX 重新搜索]"

只返回 JSON 数组。`;

async function searchViaQwen(query: string): Promise<TextResult[]> {
  const key = process.env.DASHSCOPE_API_KEY;
  if (!key) return [];

  try {
    const res = await fetch(
      "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "qwen-plus-latest",
          messages: [
            { role: "system", content: QWEN_SEARCH_PROMPT },
            { role: "user", content: `搜索关键词：${query}` },
          ],
          max_tokens: 3000,
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(TEXT_TIMEOUT_MS),
      },
    );

    if (!res.ok) return [];

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content ?? "";
    if (!content) return [];

    // 尝试从响应中提取 JSON 数组
    const jsonMatch = content.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]) as {
          title: string;
          url?: string;
          snippet: string;
        }[];
        return parsed
          .filter((r) => r.snippet && r.snippet.length >= 20)
          .map((r) => ({
            title: r.title || query,
            url: r.url || "",
            snippet: r.snippet,
          }));
      } catch {
        // JSON 解析失败，回退到全文拆分
      }
    }

    // 回退：将全文作为一条结果
    if (content.length >= 30) {
      return [{ title: query, url: "", snippet: content.slice(0, 800) }];
    }

    return [];
  } catch {
    return [];
  }
}

// ===== 合并文本搜索：Tavily 优先 → Qwen 补充 =====
async function mergeTextSearch(query: string): Promise<{
  results: TextResult[];
  source: string;
}> {
  // Tavily 和 Qwen 并行请求
  const [tavilyResults, qwenResults] = await Promise.all([
    searchViaTavily(query),
    searchViaQwen(query),
  ]);

  const merged: TextResult[] = [];
  const seenUrls = new Set<string>();
  const sources: string[] = [];

  // Tavily 优先（真实搜索结果）
  for (const item of tavilyResults) {
    if (!item.snippet || item.snippet.length < 20) continue;
    if (seenUrls.has(item.url)) continue;
    seenUrls.add(item.url);
    merged.push(item);
  }
  if (tavilyResults.length > 0) sources.push("tavily");

  // Qwen 补充（训练知识生成的结果，去重）
  for (const item of qwenResults) {
    if (!item.snippet || item.snippet.length < 20) continue;
    if (seenUrls.has(item.url) && item.url !== "") continue;
    seenUrls.add(item.url);
    merged.push(item);
  }
  if (qwenResults.length > 0 && !sources.includes("tavily")) {
    sources.push("qwen");
  }

  if (merged.length > 0) {
    return { results: merged, source: sources.join("+") };
  }

  return { results: [], source: "none" };
}

export const webSearchTool = defineTool({
  name: "web_search",
  description:
    "搜索图片和文本数据。图片来自 Pexels，文本通过 Tavily（互联网搜索）+ Qwen（知识补充）获取。若返回 _textAvailable: false，使用 _fallbackContent 中的结构化数据。搜索完成后用 RichText 告知状态，然后立即调用 render_a2ui。",
  parameters: z.object({
    query: z.string().describe("搜索关键词，英文或中文，尽量具体"),
    maxResults: z.number().optional().default(5).describe("返回结果数量"),
    searchDepth: z
      .enum(["basic", "advanced"])
      .optional()
      .default("basic")
      .describe("搜索深度"),
    location: z.string().optional().describe("城市名，用于本地化搜索"),
  }),
  execute: async ({ query, maxResults, searchDepth, location }) => {
    const startTs = Date.now();
    const effectiveQuery = location ? `${query} ${location}` : query;

    // Tavily 用英文 query 搜得更准
    const enQuery = toEnglishQuery(effectiveQuery);

    // 图片搜索和文本搜索并行
    const [pexelsResult, textMerge] = await Promise.all([
      searchPexelsPhotos(enQuery || effectiveQuery, 10),
      mergeTextSearch(enQuery || effectiveQuery),
    ]);

    const searchSources: string[] = [];
    const textAvailable = textMerge.results.length > 0;
    if (textAvailable) searchSources.push(textMerge.source);

    // 图片：Pexels（如有 key）→ 本地分类 fallback
    let images: { url: string; description: string }[] = [];

    if (pexelsResult.success && pexelsResult.photos.length > 0) {
      images = pexelsResult.photos.map((p) => ({
        url: p.url,
        description: p.alt || `照片 by ${p.photographer}`,
      }));
      searchSources.push("pexels");
    }

    // Pexels 不可用 → 本地 fallback（Unsplash 真实图片，按类别匹配）
    if (images.length === 0) {
      images = matchFallbackImages(effectiveQuery);
      searchSources.push("local_fallback");
    }

    // 视频
    let videos: {
      url: string;
      duration: number;
      width: number;
      height: number;
      poster: string;
    }[] = [];
    const videoResult = await searchPexelsVideos(effectiveQuery, 5);
    if (videoResult.success && videoResult.videos.length > 0) {
      videos = videoResult.videos;
    }

    // 文本 fallback
    const fallbackContent = textAvailable
      ? null
      : matchFallbackTextContent(effectiveQuery);

    const duration = Date.now() - startTs;

    const statusParts: string[] = [];
    if (images.length > 0) statusParts.push(`${images.length} 张图片`);
    if (videos.length > 0) statusParts.push(`${videos.length} 个视频`);
    if (textAvailable)
      statusParts.push(`${textMerge.results.length} 条文本（${textMerge.source}）`);

    const imageSourceLabel = searchSources.includes("pexels")
      ? "Pexels 图库"
      : "本地素材库（可配置 PEXELS_API_KEY 启用真实图片搜索）";
    const textSourceLabel = textAvailable
      ? textMerge.source.includes("tavily") ? "Tavily 联网搜索" : "AI 知识库"
      : "AI 知识库";

    const searchStatus =
      textAvailable && images.length > 0
        ? `图片: ${imageSourceLabel}(${images.length}张) | 文本: ${textSourceLabel}(${textMerge.results.length}条) ✓`
        : images.length > 0
          ? `图片: ${imageSourceLabel}(${images.length}张) ⚠️ 文本搜索不可用，使用 ${textSourceLabel}`
          : textAvailable
            ? `文本: ${textSourceLabel}(${textMerge.results.length}条) ⚠️ 图片来自本地素材库`
            : `❌ 联网搜索不可用。图片: 本地素材库 | 文本: AI 知识生成。`;

    // 图片搜索诊断
    const pexelsSuccess =
      pexelsResult.success && pexelsResult.photos.length > 0;
    const pexelsCount = pexelsResult.success
      ? pexelsResult.photos.length
      : 0;
    const usedFallbackImages = images.length > 0 && !pexelsSuccess;

    const imageDiagnostics = {
      originalQuery: effectiveQuery,
      pexelsQuery: pexelsResult.success
        ? pexelsResult.pexelsQuery
        : effectiveQuery,
      pexelsSuccess,
      pexelsCount,
      usedFallbackImages,
      totalImages: images.length,
      videoCount: videos.length,
    };

    // 硬性限制：最多返回 5 条文本结果，防止 Agent 陷入无限阅读
    const limitedResults = textMerge.results.slice(0, 5);

    // 构建智能 _hint
    const resultsPoor =
      images.length < 3 || textMerge.results.length < 3;
    const resultsOk =
      images.length >= 5 && textMerge.results.length >= 3;

    let hint: string;
    if (!textAvailable && images.length < 3) {
      hint = `⚠️ 搜索无结果（图片:${images.length}, 文本:0）。**禁止重试搜索**。直接用 _fallbackContent（如果存在）或自身知识生成界面。生成后必须标注「⚠️ 当前联网搜索不可用，内容基于 AI 知识生成」。`;
    } else if (resultsPoor) {
      hint = `搜索结果偏少（图片:${images.length}, 文本:${textMerge.results.length}）。**禁止再次搜索**。用现有素材 + _fallbackContent 立即生成。`;
    } else {
      hint = `${searchStatus}。**禁止再次搜索**。立即用现有结果生成界面。`;
    }

    appendLog({
      ts: startTs,
      type: "tool_call",
      detail: `web_search: ${effectiveQuery} (images: ${images.length}, text: ${textAvailable ? `${textMerge.results.length}条(${textMerge.source})` : "unavailable"}, ${duration}ms)`,
      duration,
      success: true,
    });

    return {
      query: effectiveQuery,
      results: textAvailable ? limitedResults : [],
      images,
      videos,
      _textAvailable: textAvailable,
      _textSource: textMerge.source,
      _imageCount: images.length,
      _videoCount: videos.length,
      _searchSources: searchSources,
      _searchStatus: searchStatus,
      _fallbackContent: fallbackContent,
      _imageDiagnostics: imageDiagnostics,
      _hint: hint,
      _contentGuideline: textAvailable
        ? null
        : "⚠️ 文本搜索不可用。请使用 _fallbackContent 中的结构化数据填充界面内容。如果 _fallbackContent 为 null，请基于 query 主题用你自己的知识生成丰富内容——每个 RichText 至少 150 字，每个 Table 至少 6 行，每个 Chart 至少 8 个数据点。禁止使用占位文本如「在这里描述...」「数值一」「属性一」。",
      _videoHint:
        videos.length > 0
          ? `可用视频素材：${videos.length} 个。在界面中使用 Video 组件展示视频内容（src 用 video.url，poster 用 video.poster）。如果视频是主要展示内容（如产品宣传片），用大尺寸 Video；如果是配图性质的短视频，用 Carousel 组织多个视频。`
          : null,
    };
  },
});
