// ===== 工具统一注册入口 =====

export { webSearchTool } from "./webSearch";
export { locationSearchTool } from "./locationSearch";
export { weatherSearchTool } from "./weatherSearch";
export { imageGenTool } from "./imageGenSearch";

import { webSearchTool } from "./webSearch";
import { locationSearchTool } from "./locationSearch";
import { weatherSearchTool } from "./weatherSearch";
import { imageGenTool } from "./imageGenSearch";

export const allTools = [
  webSearchTool,
  imageGenTool,
  locationSearchTool,
  weatherSearchTool,
];
