import http from "@/api";
import type { PageResult } from "@/api/interface";

export const pluginApi = () => {
  return {
    /** 插件分页列表 */
    list: (params: ReqPluginListParams) => {
      return http.post<PageResult<PluginRow>>("/master/plugin/list", params);
    },
    /** 插件版本历史（按安装时间倒序） */
    versions: (pluginId: string) => {
      return http.post<PluginVersionRow[]>("/master/plugin/versions", { pluginId });
    },
    /** 上传预览：解析 jar 元信息并判定能否安装 */
    preview: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return http.post<PluginPreview>("/master/plugin/preview", formData);
    },
    /** 安装或升级（已启用插件的上传自动走升级流程） */
    install: (file: File, enableAfterInstall: boolean) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("enableAfterInstall", String(enableAfterInstall));
      return http.post("/master/plugin/install", formData);
    },
    /** 启用插件 */
    enable: (pluginId: string) => {
      return http.post("/master/plugin/enable", { pluginId });
    },
    /** 停用插件 */
    disable: (pluginId: string) => {
      return http.post("/master/plugin/disable", { pluginId });
    },
    /** 卸载插件 */
    uninstall: (pluginId: string) => {
      return http.post("/master/plugin/uninstall", { pluginId });
    },
    /** 节点矩阵：各节点实况与在线状态 */
    nodes: (pluginId: string) => {
      return http.post<PluginNodeRow[]>("/master/plugin/nodes", { pluginId });
    },
    /** 升级准备状态：期望版本与各节点预铺进度 */
    prepareStatus: (pluginId: string) => {
      return http.post<PluginPrepareStatus>("/master/plugin/prepareStatus", { pluginId });
    },
    /** 回滚到保留的历史版本（切换全局激活版本并广播各节点激活） */
    rollback: (pluginId: string, targetVersion: string) => {
      return http.post("/master/plugin/rollback", { pluginId, targetVersion });
    }
  };
};
