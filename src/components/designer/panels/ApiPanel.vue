<template>
  <div class="api-panel">
    <div class="panel-header">
      <span class="panel-title">接口管理</span>
      <el-button type="primary" size="small" @click="handleAdd">
        <el-icon><Plus /></el-icon>
        新增接口
      </el-button>
    </div>

    <!-- 全局缓存配置 -->
    <div class="global-cache-bar">
      <span class="cache-label">全局缓存时长（秒）：</span>
      <div class="cache-input-row">
        <el-input-number
          v-model="globalCacheDuration"
          :min="0"
          :step="1"
          :precision="0"
          controls-position="right"
          size="small"
          style="width: 200px"
          @change="handleGlobalCacheChange"
        />
        <span class="cache-desc">默认 1 秒，0 = 禁用缓存</span>
        <el-button text type="warning" size="small" style="margin-left: auto" @click="handleClearCache"> 清空缓存 </el-button>
      </div>
    </div>

    <!-- 接口列表 -->
    <div v-if="apis.length" class="api-list">
      <div v-for="api in apis" :key="api.id" class="api-item">
        <div class="api-item-header">
          <div class="api-item-left">
            <span class="api-name">{{ api.name }}</span>
            <span class="api-type-tag" :class="api.type">
              {{ api.type === "config" ? "配置" : "代码" }}
            </span>
          </div>
          <div class="api-item-actions">
            <el-button text type="primary" size="small" @click="handleEdit(api)">编辑</el-button>
            <el-button text type="danger" size="small" @click="handleDelete(api)">删除</el-button>
          </div>
        </div>
        <div class="api-item-id" title="点击复制" @click="copyId(api.id)">
          <span class="id-label">ID:</span>
          <span class="id-value">{{ api.id }}</span>
          <el-icon class="copy-icon"><DocumentCopy /></el-icon>
        </div>
        <div class="api-item-info">
          <template v-if="api.type === 'config'">
            <span class="api-method">{{ (api.method || "get").toUpperCase() }}</span>
            <span class="api-url">{{ api.url || "未配置地址" }}</span>
          </template>
          <template v-else>
            <span class="api-code-preview">{{ getCodePreview(api.code) }}</span>
          </template>
          <span v-if="api.cacheDuration != null" class="api-cache-tag">
            缓存: {{ api.cacheDuration === 0 ? "禁用" : api.cacheDuration + "秒" }}
          </span>
        </div>
      </div>
    </div>

    <!-- 空状态 -->
    <div v-else class="api-empty">
      <el-empty description="暂无接口，点击新增" :image-size="60" />
    </div>

    <!-- 配置类型对话框 -->
    <ApiDialog
      v-model:visible="configDialogVisible"
      :initial-data="editingApi"
      :is-edit="!!editingApi"
      :existing-names="existingApiNames"
      @confirm="handleConfigConfirm"
    />

    <!-- 代码类型对话框 -->
    <ApiCodeDialog
      v-model:visible="codeDialogVisible"
      :initial-name="editingApi?.name || ''"
      :initial-code="editingApi?.code || ''"
      :initial-cache-duration="editingApi?.cacheDuration"
      :is-edit="!!editingApi"
      :existing-names="existingApiNames"
      @confirm="handleCodeConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import { Plus, DocumentCopy } from "@element-plus/icons-vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { useDesigner } from "../hooks/useDesigner";
import { clearApiCache } from "../hooks/useApiExecutor";
import type { ApiDefinition } from "../types";

const ApiDialog = defineAsyncComponent(() => import("./ApiDialog.vue"));
const ApiCodeDialog = defineAsyncComponent(() => import("./ApiCodeDialog.vue"));

defineOptions({ name: "ApiPanel" });

const designerStore = useDesigner();

const apis = computed(() => designerStore.pageSchema.apis || []);

/** 当前编辑接口之外的已有名称列表（用于重复校验） */
const existingApiNames = computed(() => {
  const all = apis.value;
  if (!editingApi.value) return all.map(a => a.name);
  return all.filter(a => a.id !== editingApi.value!.id).map(a => a.name);
});

// 全局缓存时长
const globalCacheDuration = ref<number>(designerStore.pageSchema.globalApiCacheDuration ?? 1);

// 对话框状态
const configDialogVisible = ref(false);
const codeDialogVisible = ref(false);
const editingApi = ref<ApiDefinition | null>(null);
// 新增时选择的类型
const pendingType = ref<"config" | "code">("config");

/** 更新全局缓存时长 */
function handleGlobalCacheChange(val: number | undefined) {
  designerStore.pageSchema.globalApiCacheDuration = val ?? 1;
  designerStore.isDirty = true;
  clearApiCache();
}

/** 清空接口缓存 */
function handleClearCache() {
  clearApiCache();
  ElMessage.success("接口缓存已清空");
}

/** 新增接口 */
function handleAdd() {
  editingApi.value = null;
  // 弹出选择类型
  ElMessageBox.confirm("请选择接口类型", "新增接口", {
    distinguishCancelAndClose: true,
    confirmButtonText: "配置类型",
    cancelButtonText: "代码类型",
    type: "info"
  })
    .then(() => {
      pendingType.value = "config";
      configDialogVisible.value = true;
    })
    .catch((action: string) => {
      if (action === "cancel") {
        pendingType.value = "code";
        codeDialogVisible.value = true;
      }
    });
}

/** 编辑接口 */
function handleEdit(api: ApiDefinition) {
  editingApi.value = { ...api };
  if (api.type === "config") {
    configDialogVisible.value = true;
  } else {
    codeDialogVisible.value = true;
  }
}

/** 删除接口 */
async function handleDelete(api: ApiDefinition) {
  try {
    await ElMessageBox.confirm(`确定删除接口「${api.name}」吗？`, "确认删除", {
      confirmButtonText: "确认",
      cancelButtonText: "取消",
      type: "warning"
    });
    if (!designerStore.pageSchema.apis) return;
    const idx = designerStore.pageSchema.apis.findIndex(a => a.id === api.id);
    if (idx !== -1) {
      designerStore.pageSchema.apis.splice(idx, 1);
      designerStore.isDirty = true;
    }
  } catch {
    // cancelled
  }
}

/** 配置类型确认（新增或编辑） */
function handleConfigConfirm(data: Omit<ApiDefinition, "id" | "type" | "code">) {
  if (!designerStore.pageSchema.apis) {
    designerStore.pageSchema.apis = [];
  }
  // 清理无效的缓存时长
  if (data.cacheDuration === null) {
    delete (data as any).cacheDuration;
  }
  if (editingApi.value) {
    // 编辑
    const idx = designerStore.pageSchema.apis.findIndex(a => a.id === editingApi.value!.id);
    if (idx !== -1) {
      const existing = designerStore.pageSchema.apis[idx];
      // 若新数据不含 cacheDuration，则清除旧值
      if (data.cacheDuration === null) delete existing.cacheDuration;
      designerStore.pageSchema.apis[idx] = { ...existing, ...data };
    }
  } else {
    // 新增
    const newApi: ApiDefinition = {
      id: `api_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: "config",
      ...data
    };
    designerStore.pageSchema.apis.push(newApi);
  }
  designerStore.isDirty = true;
}

/** 代码类型确认（新增或编辑） */
function handleCodeConfirm(data: { name: string; code: string; cacheDuration?: number }) {
  if (!designerStore.pageSchema.apis) {
    designerStore.pageSchema.apis = [];
  }
  if (editingApi.value) {
    const idx = designerStore.pageSchema.apis.findIndex(a => a.id === editingApi.value!.id);
    if (idx !== -1) {
      designerStore.pageSchema.apis[idx].name = data.name;
      designerStore.pageSchema.apis[idx].code = data.code;
      if (data.cacheDuration !== null) {
        designerStore.pageSchema.apis[idx].cacheDuration = data.cacheDuration;
      } else {
        delete designerStore.pageSchema.apis[idx].cacheDuration;
      }
    }
  } else {
    const newApi: ApiDefinition = {
      id: `api_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: "code",
      name: data.name,
      code: data.code
    };
    if (data.cacheDuration !== null) newApi.cacheDuration = data.cacheDuration;
    designerStore.pageSchema.apis.push(newApi);
  }
  designerStore.isDirty = true;
}

/** 复制接口 ID */
async function copyId(id: string) {
  try {
    await navigator.clipboard.writeText(id);
    ElMessage.success("ID 已复制到剪贴板");
  } catch {
    ElMessage.warning("复制失败，请手动复制");
  }
}

/** 获取代码预览（截取前50字符） */
function getCodePreview(code?: string): string {
  if (!code) return "未编写代码";
  const trimmed = code.trim().replace(/\n/g, " ");
  return trimmed.length > 50 ? trimmed.slice(0, 50) + "..." : trimmed;
}
</script>

<style scoped lang="scss">
.api-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid #ebeef5;
    flex-shrink: 0;

    .panel-title {
      font-size: 14px;
      font-weight: 600;
      color: #303133;
    }
  }

  .global-cache-bar {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 16px;
    border-bottom: 1px solid #ebeef5;
    background: #fafafa;
    flex-shrink: 0;

    .cache-label {
      font-size: 13px;
      color: #606266;
      white-space: nowrap;
    }

    .cache-input-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .cache-desc {
      font-size: 12px;
      color: #909399;
      white-space: nowrap;
    }
  }

  .api-list {
    flex: 1;
    overflow-y: auto;
    padding: 8px 12px;
  }

  .api-item {
    background: #fff;
    border: 1px solid #ebeef5;
    border-radius: 6px;
    padding: 10px 12px;
    margin-bottom: 8px;

    .api-item-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 4px;

      .api-item-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }

      .api-name {
        font-size: 13px;
        font-weight: 500;
        color: #303133;
      }

      .api-type-tag {
        font-size: 10px;
        padding: 1px 6px;
        border-radius: 3px;
        font-weight: 500;
        flex-shrink: 0;

        &.config {
          color: #409eff;
          background: #ecf5ff;
          border: 1px solid #d9ecff;
        }
        &.code {
          color: #67c23a;
          background: #f0f9eb;
          border: 1px solid #e1f3d8;
        }
      }

      .api-item-actions {
        display: flex;
        gap: 0;
        flex-shrink: 0;
      }
    }

    .api-item-id {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-bottom: 4px;
      font-size: 11px;
      cursor: pointer;
      padding: 2px 6px;
      border-radius: 3px;
      background: #f5f7fa;
      width: fit-content;
      transition: background 0.2s;

      &:hover {
        background: #ebeef5;

        .copy-icon {
          color: #409eff;
        }
      }

      .id-label {
        color: #909399;
      }

      .id-value {
        color: #606266;
        font-family: monospace;
        user-select: all;
      }

      .copy-icon {
        font-size: 12px;
        color: #c0c4cc;
        transition: color 0.2s;
        pointer-events: none;
      }
    }

    .api-item-info {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: #909399;

      .api-method {
        font-weight: 600;
        color: #606266;
        font-size: 11px;
        background: #f4f4f5;
        padding: 1px 5px;
        border-radius: 3px;
      }

      .api-url {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .api-code-preview {
        font-family: monospace;
        font-size: 11px;
        color: #909399;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .api-cache-tag {
        font-size: 11px;
        color: #e6a23c;
        background: #fdf6ec;
        padding: 1px 5px;
        border-radius: 3px;
        border: 1px solid #faecd8;
        white-space: nowrap;
      }
    }
  }

  .api-empty {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
  }
}
</style>
