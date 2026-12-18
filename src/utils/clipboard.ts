import { Message } from "@/utils/message.ts";

/**
 * 赋值文本内容到粘贴板
 */
export const copy2Clipboard = async (str: string) => {
  try {
    await navigator.clipboard.writeText(str);
    Message.success("复制成功");
  } catch (err) {
    console.error("复制操作不被支持或失败: ", err);
    Message.error("复制操作不被支持或失败");
  }
};
