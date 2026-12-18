<template>
  <el-dialog
    v-model="visible"
    :title="`引用检查${comp?.name ? ` · ${comp.name}` : ''}`"
    width="960px"
    top="6vh"
    append-to-body
    destroy-on-close
    draggable
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="ref-dialog">
      <div class="ref-summary">
        <div class="summary-item summary-item--blocking">
          <span class="summary-value">{{ data?.blockingCount ?? 0 }}</span>
          <span class="summary-label">处引用会阻止删除（当前生效 + 未发布草稿）</span>
        </div>
        <div class="summary-item summary-item--history">
          <span class="summary-value">{{ data?.historyCount ?? 0 }}</span>
          <span class="summary-label">处历史版本引用（不会阻止删除）</span>
        </div>
      </div>

      <template v-if="blockingRefs.length">
        <div class="ref-section-title">
          <el-tag type="danger" size="small" effect="plain">阻止删除</el-tag>
          当前生效 / 草稿
        </div>
        <el-table :data="blockingRefs" size="small" border max-height="240" class="ref-table">
          <el-table-column label="类型" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="row.refType === 'DYPAGE' ? 'primary' : 'success'">
                {{ typeText(row.refType) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="refName" label="名称" min-width="160" show-overflow-tooltip />
          <el-table-column prop="refCode" label="编码" min-width="130" show-overflow-tooltip>
            <template #default="{ row }">{{ row.refCode || "-" }}</template>
          </el-table-column>
          <el-table-column label="位置" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="row.location === 'DRAFT' ? 'warning' : 'info'" effect="plain">
                {{ locationText(row.location) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="版本" width="80">
            <template #default="{ row }">{{ row.version ? `v${row.version}` : "-" }}</template>
          </el-table-column>
          <el-table-column prop="hitCount" label="命中" width="70" align="center" />
          <el-table-column label="命中路径" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">{{ row.hitPath || "-" }}</template>
          </el-table-column>
        </el-table>
      </template>

      <template v-if="historyRefs.length">
        <div class="ref-section-title">
          <el-tag type="info" size="small" effect="plain">仅展示</el-tag>
          历史版本（不会阻止删除）
        </div>
        <el-table :data="historyRefs" size="small" border max-height="240" class="ref-table">
          <el-table-column label="类型" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="row.refType === 'DYPAGE' ? 'primary' : 'success'">
                {{ typeText(row.refType) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="refName" label="名称" min-width="160" show-overflow-tooltip />
          <el-table-column prop="refCode" label="编码" min-width="130" show-overflow-tooltip>
            <template #default="{ row }">{{ row.refCode || "-" }}</template>
          </el-table-column>
          <el-table-column label="版本" width="80">
            <template #default="{ row }">{{ row.version ? `v${row.version}` : "-" }}</template>
          </el-table-column>
          <el-table-column prop="hitCount" label="命中" width="70" align="center" />
          <el-table-column label="命中路径" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">{{ row.hitPath || "-" }}</template>
          </el-table-column>
        </el-table>
      </template>

      <el-empty v-if="!loading && !blockingRefs.length && !historyRefs.length" description="暂无动态页面或业务视图引用该组件" :image-size="70" />

      <div class="ref-footer-tip">
        派生视图运行时合并基础视图内容，引用统一在基础视图条目中体现，派生视图不单独列出；基础视图移除该组件后派生视图同步失效，删除校验不受影响。
      </div>
    </div>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onlineCompApi } from "@/api/modules/system/onlineComp";

defineOptions({ name: "OnlineCompRefDialog" });

const props = defineProps<{
  /** 组件快照 */
  comp?: OnlineComp | null;
}>();

const visible = defineModel<boolean>({ default: false });

const loading = ref(false);
const data = ref<OnlineCompRefs>();

const blockingRefs = computed(() => (data.value?.list ?? []).filter(ref => ref.location !== "VERSION"));
const historyRefs = computed(() => (data.value?.list ?? []).filter(ref => ref.location === "VERSION"));

const typeText = (type: OnlineCompRef["refType"]) => (type === "DYPAGE" ? "动态页面" : "业务视图");

const locationText = (location: OnlineCompRef["location"]) =>
  location === "CURRENT" ? "当前生效" : location === "DRAFT" ? "草稿" : "历史版本";

async function load() {
  if (!props.comp?.id) return;
  loading.value = true;
  try {
    const res = await onlineCompApi().getReferences(props.comp.id);
    data.value = res.data ?? undefined;
  } finally {
    loading.value = false;
  }
}

watch(visible, open => {
  if (open) {
    data.value = undefined;
    load();
  }
});
</script>

<style lang="scss" scoped>
.ref-summary {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
}

.summary-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex: 1;
  padding: 10px 14px;
  border-radius: 6px;

  &--blocking {
    background: var(--el-color-danger-light-9);
    border: 1px solid var(--el-color-danger-light-7);

    .summary-value {
      color: var(--el-color-danger);
    }
  }

  &--history {
    background: var(--el-fill-color-lighter);
    border: 1px solid var(--el-border-color-lighter);

    .summary-value {
      color: var(--el-text-color-secondary);
    }
  }

  .summary-value {
    font-size: 20px;
    font-weight: 600;
    line-height: 1;
  }

  .summary-label {
    font-size: 12px;
    color: var(--el-text-color-regular);
  }
}

.ref-section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.ref-table + .ref-section-title {
  margin-top: 16px;
}

.ref-footer-tip {
  margin-top: 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
