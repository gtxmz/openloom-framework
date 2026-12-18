/**
 * 内置节点使用指南汇总：导入本模块即完成全部指南注册。
 */

import { registerNodeGuide } from "./types";
import { readGuides } from "./read";
import { processGuides } from "./process";
import { scriptGuides } from "./script";
import { flowGuides } from "./flow";
import { writeGuides } from "./write";
import { outputGuides } from "./output";

[...readGuides, ...processGuides, ...scriptGuides, ...flowGuides, ...writeGuides, ...outputGuides].forEach(registerNodeGuide);

export { getNodeGuide, guideTitle } from "./types";
export type { GuideBlock, GuideSection, GuideParamNote, NodeGuide } from "./types";
