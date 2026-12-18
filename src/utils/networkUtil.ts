export function downloadFile(url: string, fileName: string | null | undefined) {
  // 创建隐藏的a标签
  const link = document.createElement("a");
  link.style.display = "none";

  // 核心：直接使用原始URL，不经过fetch/blob
  link.href = url;

  // 自定义文件名（仅同源URL或跨域且服务器配置了CORS才生效）
  if (fileName) {
    link.download = fileName;
  }

  // 在新标签页打开下载，避免当前页面被替换
  link.target = "_blank";

  // 触发下载
  document.body.appendChild(link);
  link.click();

  // 立即清理DOM
  document.body.removeChild(link);
}
