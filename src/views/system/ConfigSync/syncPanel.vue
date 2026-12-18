<!-- 测试区同步面板：选目标环境 → 勾选对象（自动带出依赖）→ 预检并同步 / 导出离线包 -->
<template>
  <div class="sync-panel">
    <el-alert
      v-if="sources.length === 0"
      :closable="false"
      description="请先在「目标环境」中维护正式区地址，然后再发起同步"
      show-icon
      title="尚未配置目标环境"
      type="warning"
    />
    <div class="sync-toolbar">
      <span class="toolbar-label">目标环境</span>
      <el-select v-model="sourceId" placeholder="请选择正式区" style="width: 220px">
        <el-option v-for="item in selectableSources" :key="item.id" :label="item.name" :value="item.id!">
          <span>{{ item.name }}</span>
          <el-tag v-if="!isHttps(item.url)" class="option-tag" effect="plain" size="small" type="warning">连接未加密</el-tag>
        </el-option>
      </el-select>
      <span v-if="currentSource && !isHttps(currentSource.url)" class="toolbar-warn">当前目标为内网 HTTP 地址，连接未加密</span>
      <div class="toolbar-actions">
        <el-button :disabled="!currentSource" plain type="primary" @click="openCandidate">
          <Icon icon="mdi:format-list-checks" width="18" />
          <span class="btn-text">选择对象</span>
        </el-button>
        <el-button :disabled="entries.length === 0" plain @click="exportPackage">
          <Icon icon="mdi:tray-arrow-down" width="18" />
          <span class="btn-text">导出离线包</span>
        </el-button>
        <el-button :disabled="!canSync" type="primary" @click="openSyncDialog">预检并同步</el-button>
      </div>
    </div>

    <ProTable
      :columns="columns"
      :data="items"
      :pagination="false"
      :request-auto="false"
      :row-key="'rowKey'"
      :show-search="false"
      :tool-button="false"
      size="small"
    >
      <template #version="{ row }">{{ row.version ?? "-" }}</template>
      <template #entry="{ row }">
        <el-tag :type="row.entry ? 'success' : 'info'" effect="plain" size="small">{{ row.entry ? "入口" : "依赖" }}</el-tag>
      </template>
      <template #empty>
        <div class="sync-empty">
          <p>尚未选择同步对象</p>
          <p class="sync-empty-tip">点击「选择对象」勾选入口配置，依赖项会自动带出</p>
        </div>
      </template>
    </ProTable>
    <p v-if="items.length > 0" class="sync-summary">
      已选入口 {{ entries.length }} 个，含依赖共 {{ items.length }} 个对象；对象、历史版本与模型字段按测试区镜像对齐，正式区多出的项会被删除。
    </p>

    <candidateDialog ref="candidateDialogRef" @confirm="onCandidateConfirm" />
    <syncDialog ref="syncDialogRef" />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/dist/offline";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps } from "@/components/ProTable/interface";
import { configSyncApi } from "@/api/modules/system/configSync";
import candidateDialog from "./candidateDialog.vue";
import syncDialog from "./syncDialog.vue";

const props = withDefaults(defineProps<{ sources: ConfigSyncSource[] }>(), {
  sources: () => []
});

/** 展示行：候选对象 + 跨刷新稳定的行键 */
type SyncRow = ConfigSyncCandidate & { rowKey: string };

const sourceId = ref<string>("");
const entries = ref<ConfigSyncItemRef[]>([]);
/** 展示用的依赖闭包（入口 + 带出的依赖），仅同步时以后端重算结果为准 */
const items = ref<SyncRow[]>([]);

const columns: ColumnProps<SyncRow>[] = [
  { prop: "kindLabel", label: "对象类型", width: 110 },
  { prop: "name", label: "名称", minWidth: 200 },
  { prop: "businessKey", label: "业务键", minWidth: 170 },
  { prop: "version", label: "版本", width: 80 },
  { prop: "entry", label: "来源", width: 90 }
];
const candidateDialogRef = ref<InstanceType<typeof candidateDialog>>();
const syncDialogRef = ref<InstanceType<typeof syncDialog>>();
const exporting = ref(false);

const selectableSources = computed(() => props.sources.filter(item => item.enable !== false));
const currentSource = computed(() => selectableSources.value.find(item => item.id === sourceId.value));
const isHttps = (url?: string) => /^https:\/\//i.test(url ?? "");
const canSync = computed(() => !!sourceId.value && entries.value.length > 0);

/** 默认选中第一个可用环境 */
const ensureSource = () => {
  if (!sourceId.value || !selectableSources.value.some(item => item.id === sourceId.value)) {
    sourceId.value = selectableSources.value.length > 0 ? selectableSources.value[0].id! : "";
  }
};

watch(() => props.sources, ensureSource, { immediate: true, deep: true });

/** 切换目标环境后差异清单失效，已选对象一并清空，避免把 A 环境的差异带到 B 环境 */
watch(sourceId, () => {
  entries.value = [];
  items.value = [];
});

const openCandidate = () => {
  if (!currentSource.value) {
    ElMessage.warning("请先选择目标环境");
    return;
  }
  candidateDialogRef.value?.acceptParams({
    sourceId: currentSource.value.id!,
    sourceName: currentSource.value.name
  });
};

const onCandidateConfirm = (payload: { entries: ConfigSyncItemRef[]; items: ConfigSyncCandidate[] }) => {
  entries.value = payload.entries;
  items.value = payload.items.map(item => ({ ...item, rowKey: `${item.kind}:${item.id}` }));
};

const openSyncDialog = () => {
  if (!currentSource.value) {
    ElMessage.warning("请先选择目标环境");
    return;
  }
  if (entries.value.length === 0) {
    ElMessage.warning("请先选择要同步的对象");
    return;
  }
  syncDialogRef.value?.acceptParams({
    sourceId: currentSource.value.id!,
    sourceName: currentSource.value.name,
    entries: entries.value
  });
};

/** 导出离线包：与在线同步同一包结构，导出后新窗口直下文件 */
const exportPackage = async () => {
  if (exporting.value) return;
  if (entries.value.length === 0) {
    ElMessage.warning("请先选择要同步的对象");
    return;
  }
  exporting.value = true;
  try {
    const { data } = await configSyncApi().exportPackage(entries.value);
    if (data?.fileId) {
      configSyncApi().downloadExport(data.fileId);
      ElMessage.success(data.message || "导出完成！");
    }
  } finally {
    exporting.value = false;
  }
};

defineExpose({ ensureSource });
</script>

<style lang="scss" scoped>
.sync-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;

  /* 表格无固定高度时空态区被 el-table 的 overflow 裁掉，这里改回文档流让空态撑开表体 */
  :deep(.el-table .el-table__empty-block) {
    position: static;
  }
}

.sync-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;

  .toolbar-label {
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  .toolbar-warn {
    font-size: 12px;
    color: var(--el-color-warning);
  }

  .toolbar-actions {
    display: flex;
    gap: 8px;
    margin-left: auto;
  }

  .btn-text {
    margin-left: 4px;
  }
}

.option-tag {
  margin-left: 8px;
}

.sync-summary {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

.sync-empty {
  padding: 8px 0;
  color: var(--el-text-color-secondary);

  p {
    margin: 0;
  }

  .sync-empty-tip {
    margin-top: 4px;
    font-size: 12px;
  }
}
</style>
