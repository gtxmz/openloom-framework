<!-- 配置同步：测试区发起（勾选对象 → 预检 → 执行 / 导出离线包），正式区接收（离线导入 / 初始化清零） -->
<template>
  <div v-loading="loading" class="config-sync-page card">
    <el-alert
      v-if="status && status.frozen"
      :closable="false"
      description="本部署已启用配置冻结：设计侧的写接口会被拒绝，业务配置的唯一变更来源是配置同步（测试区在线同步或离线包导入）。"
      show-icon
      title="正式区：业务配置只读"
      type="warning"
    />
    <el-alert
      v-else-if="status"
      :closable="false"
      description="先在测试区验证配置，再勾选对象同步到正式区；正式区将获得与测试区完全一致的 ID 与版本号。"
      show-icon
      title="测试区：可向正式区同步配置"
      type="info"
    />

    <div class="sync-scope">
      <el-icon class="scope-icon"><InfoFilled /></el-icon>
      <span class="scope-text">
        可同步 {{ entryKindCount }} 类配置与数据：{{ entryLabels }}
        <span class="scope-owned">；{{ ownedLabels }} 随父对象整体同步</span>
      </span>
      <el-button class="scope-link" link type="primary" @click="kindScopeRef?.open()">查看全部类型</el-button>
    </div>

    <el-tabs v-model="activeTab" class="config-sync-tabs">
      <template v-if="!status || !status.frozen">
        <el-tab-pane label="配置同步" name="sync">
          <syncPanel :sources="sources" />
        </el-tab-pane>
        <el-tab-pane label="目标环境" name="source">
          <sourcePanel @changed="loadSources" />
        </el-tab-pane>
      </template>
      <template v-else>
        <el-tab-pane label="离线导入" name="import">
          <importPanel />
        </el-tab-pane>
        <el-tab-pane label="初始化清零" name="bootstrap">
          <bootstrapPanel :confirm-text="status?.confirmText ?? ''" />
        </el-tab-pane>
      </template>
      <el-tab-pane label="同步记录" name="record" lazy>
        <recordPanel />
      </el-tab-pane>
    </el-tabs>

    <kindScopeDialog ref="kindScopeRef" />
  </div>
</template>

<script lang="ts" setup>
import { onMounted, ref } from "vue";
import { InfoFilled } from "@element-plus/icons-vue";
import { configSyncApi } from "@/api/modules/system/configSync";
import syncPanel from "./syncPanel.vue";
import sourcePanel from "./sourcePanel.vue";
import importPanel from "./importPanel.vue";
import bootstrapPanel from "./bootstrapPanel.vue";
import recordPanel from "./record.vue";
import kindScopeDialog from "./kindScopeDialog.vue";
import { CONFIG_SYNC_ENTRY_KINDS, CONFIG_SYNC_OWNED_KINDS } from "./kindCatalog";

const loading = ref(true);
const status = ref<ConfigSyncStatus | null>(null);
const sources = ref<ConfigSyncSource[]>([]);
const activeTab = ref("sync");
const kindScopeRef = ref<InstanceType<typeof kindScopeDialog>>();

/** 可单独选择的类型数量与名称（摘要行常驻展示） */
const entryKindCount = CONFIG_SYNC_ENTRY_KINDS.length;
const entryLabels = CONFIG_SYNC_ENTRY_KINDS.map(item => item.label).join("、");
/** 随父对象整体同步的从属类型名称 */
const ownedLabels = CONFIG_SYNC_OWNED_KINDS.map(item => item.label).join("、");

/** 目标环境列表（测试区维护，正式区模式下不使用） */
const loadSources = async () => {
  if (status.value?.frozen) return;
  const { data } = await configSyncApi().sources();
  sources.value = data ?? [];
};

onMounted(async () => {
  try {
    const { data } = await configSyncApi().status();
    status.value = data;
    activeTab.value = data?.frozen ? "import" : "sync";
    await loadSources();
  } finally {
    loading.value = false;
  }
});
</script>

<style lang="scss" scoped>
.config-sync-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  min-height: 420px;
}

/* 可同步类型摘要：常驻展示，长文本换行时按钮保持完整 */
.sync-scope {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 12px;
  font-size: 13px;
  line-height: 20px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-radius: 6px;

  .scope-icon {
    flex: none;
    font-size: 15px;
    color: var(--el-color-primary);
  }

  .scope-text {
    flex: 1;
    min-width: 0;
  }

  .scope-owned {
    color: var(--el-text-color-secondary);
  }

  .scope-link {
    flex: none;
  }
}

/* 页签撑满页面，保证「同步记录」页签内的 ProTable 高度链不断 */
.config-sync-tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  :deep(.el-tabs__header) {
    flex: none;
    margin-bottom: 8px;
  }

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  :deep(.el-tab-pane) {
    height: 100%;
  }
}
</style>
