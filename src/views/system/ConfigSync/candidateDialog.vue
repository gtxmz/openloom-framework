<!-- 候选对象勾选：先认证读取正式区现状，默认只列有差异的对象；勾选入口后由后端带出依赖闭包 -->
<template>
  <el-dialog
    v-model="visible"
    :close-on-click-modal="false"
    destroy-on-close
    draggable
    title="选择要同步的配置"
    width="980px"
    @closed="onClosed"
  >
    <div v-if="step === 'credential'" class="cred-step">
      <p class="cred-tip">打开候选清单需要读取「{{ params.sourceName }}」的现有配置做差异比对，请先输入正式区超管凭据。</p>
      <credentialForm ref="credentialRef" :source-name="params.sourceName" @submit="doAuth" />
    </div>

    <template v-else>
      <div class="cand-toolbar">
        <el-select v-model="kindFilter" clearable placeholder="全部类型" style="width: 150px">
          <el-option v-for="k in kindOptions" :key="k.kind" :label="k.kindLabel" :value="k.kind" />
        </el-select>
        <el-input v-model="keyword" clearable placeholder="按名称或业务键过滤" style="width: 200px" />
        <el-checkbox v-model="showAll">显示全部（含一致项）</el-checkbox>
        <span class="cand-count">将同步 {{ closureCount }} 个对象（其中依赖带出 {{ depCount }} 个）</span>
      </div>
      <el-alert
        v-for="(msg, index) in warnings"
        :key="`warn-${index}`"
        :closable="false"
        :title="msg"
        show-icon
        type="warning"
      />
      <el-alert v-if="extraItems.length > 0" :closable="false" show-icon type="warning">
        <template #title>
          正式区存在 {{ extraItems.length }} 项测试区已删除的配置，执行同步时将一并从正式区删除
          <el-button link type="primary" @click="showExtras = !showExtras">
            {{ showExtras ? "收起明细" : "查看明细" }}
          </el-button>
        </template>
        <ProTable
          v-if="showExtras"
          :columns="extraColumns"
          :data="extraItems"
          :max-height="180"
          :pagination="false"
          :request-auto="false"
          :show-search="false"
          :tool-button="false"
          size="small"
        />
      </el-alert>
      <div v-loading="busy" class="cand-table">
        <ProTable
          ref="proTableRef"
          :columns="columns"
          :data="rows"
          :pagination="false"
          :request-auto="false"
          :row-key="'rowKey'"
          :show-search="false"
          :tool-button="false"
          max-height="400"
          size="small"
          @selection-change="onSelectionChange"
        >
          <template #version="{ row }">{{ row.version ?? "-" }}</template>
          <template #diffStatus="{ row }">
            <el-tag v-if="row.diffStatus" :type="diffType(row.diffStatus)" effect="plain" size="small">
              {{ row.diffStatusLabel }}
            </el-tag>
            <span v-else>-</span>
          </template>
          <template #dep="{ row }">
            <el-tag v-if="isDependency(row)" effect="plain" size="small" type="info">依赖</el-tag>
          </template>
          <template #empty>
            <div class="cand-empty">
              <p v-if="allSame">测试区与正式区配置一致，无需同步</p>
              <p v-else>没有匹配的配置对象</p>
            </div>
          </template>
        </ProTable>
      </div>
    </template>

    <template #footer>
      <span class="dialog-footer">
        <el-button @click="visible = false">取消</el-button>
        <el-button v-if="step === 'credential'" :loading="busy" type="primary" @click="doAuth">连接正式区</el-button>
        <el-button v-else :disabled="checkedKeys.size === 0" :loading="busy" type="primary" @click="confirm">
          确定（{{ checkedKeys.size }} 个入口）
        </el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from "vue";
import { configSyncApi } from "@/api/modules/system/configSync";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import credentialForm from "./credentialForm.vue";
import { CONFIG_SYNC_ENTRY_KINDS } from "./kindCatalog";

interface CandidateDialogParams {
  sourceId: string;
  sourceName: string;
}

/** 表格行：候选对象 + 跨筛选稳定的行键（勾选状态跟随行键，不随对象引用变化） */
type CandidateRow = ConfigSyncCandidateDiff & { rowKey: string };

const emits = defineEmits<{
  confirm: [{ entries: ConfigSyncItemRef[]; items: ConfigSyncCandidate[] }];
}>();

const visible = ref(false);
const busy = ref(false);
const step = ref<"credential" | "list">("credential");
const params = reactive<CandidateDialogParams>({ sourceId: "", sourceName: "" });
const credentialRef = ref<InstanceType<typeof credentialForm>>();
/** 全量对象池（含与正式区的差异状态） */
const pool = ref<ConfigSyncCandidateDiff[]>([]);
/** 正式区多出、将被删除的对象 */
const extraItems = ref<ConfigSyncExtraObject[]>([]);
/** 依赖闭包（勾选入口后由后端计算） */
const closure = ref<ConfigSyncCandidate[]>([]);
/** 用户勾选的入口对象键集合 */
const checkedKeys = ref(new Set<string>());
/** 差异比对阶段的提示 */
const diffWarnings = ref<string[]>([]);
/** 依赖闭包计算阶段的提示（如钉版本视图编码找不到） */
const closureWarnings = ref<string[]>([]);
const kindFilter = ref<string>("");
const keyword = ref("");
/** 是否显示与正式区一致的对象（默认只列有差异项） */
const showAll = ref(false);
const showExtras = ref(false);
const proTableRef = ref<ProTableInstance>();

const columns = reactive<ColumnProps<CandidateRow>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "kindLabel", label: "对象类型", width: 110 },
  { prop: "name", label: "名称", minWidth: 180 },
  { prop: "businessKey", label: "业务键", minWidth: 150 },
  { prop: "version", label: "版本", width: 70 },
  { prop: "diffStatus", label: "差异", width: 80 },
  { prop: "dep", label: "来源", width: 80 }
]);

/** 正式区多出对象的明细列 */
const extraColumns: ColumnProps<ConfigSyncExtraObject>[] = [
  { prop: "kindLabel", label: "对象类型", width: 110 },
  { prop: "businessKey", label: "业务键", minWidth: 200 },
  { prop: "id", label: "对象ID", minWidth: 180 }
];

let refreshTimer: ReturnType<typeof setTimeout> | undefined;

const rowKeyOf = (row: { kind: ConfigSyncKind; id: string }) => `${row.kind}:${row.id}`;

const warnings = computed(() => Array.from(new Set([...diffWarnings.value, ...closureWarnings.value])));

/** 类型下拉固定列出全部可单独选择的类型，行内类型名仍用后端返回的 kindLabel */
const kindOptions = CONFIG_SYNC_ENTRY_KINDS.map(item => ({ kind: item.kind, kindLabel: item.label }));

const rows = computed<CandidateRow[]>(() => {
  const kw = keyword.value.trim().toLowerCase();
  return pool.value
    .filter(item => {
      //一致项默认隐藏，但已勾选的仍要展示，否则用户看不到也取消不了
      if (!showAll.value && item.diffStatus === "SAME" && !checkedKeys.value.has(rowKeyOf(item))) return false;
      if (kindFilter.value && item.kind !== kindFilter.value) return false;
      if (!kw) return true;
      return item.name?.toLowerCase().includes(kw) || item.businessKey?.toLowerCase().includes(kw);
    })
    .map(item => ({ ...item, rowKey: rowKeyOf(item) }));
});

/** 全量对象都与正式区一致（没有可同步的差异） */
const allSame = computed(() => pool.value.length > 0 && pool.value.every(item => item.diffStatus === "SAME"));

const closureKeys = computed(() => new Set(closure.value.map(rowKeyOf)));
const closureCount = computed(() => closure.value.length);
const depCount = computed(() => closure.value.filter(item => !checkedKeys.value.has(rowKeyOf(item))).length);

const diffType = (status: ConfigSyncDiffStatus): "success" | "warning" | "danger" | "info" => {
  switch (status) {
    case "NEW":
      return "success";
    case "CHANGED":
      return "warning";
    case "CONFLICT":
      return "danger";
    default:
      return "info";
  }
};

/**
 * 表格勾选变化：可见行以表格为准，被筛选隐藏的已勾选行沿用原状态
 * <p>
 * 表格的 selection 只覆盖当前渲染的行，所以只重建「可见行」部分；勾选结果驱动后端重算依赖闭包。
 */
const onSelectionChange = (selection: CandidateRow[]) => {
  const visible = new Set(rows.value.map(row => row.rowKey));
  const next = new Set(Array.from(checkedKeys.value).filter(key => !visible.has(key)));
  selection.forEach(row => next.add(row.rowKey));
  checkedKeys.value = next;
  scheduleRefresh();
};

/** 依赖带出：在闭包内但未被用户直接勾选 */
const isDependency = (row: any) => {
  const key = rowKeyOf(row);
  return closureKeys.value.has(key) && !checkedKeys.value.has(key);
};

/** 拉取依赖闭包：入口对象变化后由后端重新计算，依赖项因此不会被单独取消 */
const refreshClosure = async () => {
  if (checkedKeys.value.size === 0) {
    closure.value = [];
    closureWarnings.value = [];
    return;
  }
  busy.value = true;
  try {
    const { data } = await configSyncApi().candidates(toEntries());
    closure.value = data?.items ?? [];
    closureWarnings.value = data?.warnings ?? [];
  } finally {
    busy.value = false;
  }
};

const scheduleRefresh = () => {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = undefined;
    refreshClosure();
  }, 200);
};

const toEntries = (): ConfigSyncItemRef[] =>
  Array.from(checkedKeys.value).map(key => {
    const [kind, id] = key.split(":");
    return { kind: kind as ConfigSyncKind, id };
  });

/** 认证并拉取差异清单：每次打开都重新认证，凭据用完即弃 */
const doAuth = async () => {
  if (busy.value) return;
  if (!(await credentialRef.value?.validate())) return;
  busy.value = true;
  try {
    const { data } = await configSyncApi().candidateDiff({
      sourceId: params.sourceId,
      ...credentialRef.value!.payload()
    });
    pool.value = data?.items ?? [];
    extraItems.value = data?.extraItems ?? [];
    diffWarnings.value = data?.warnings ?? [];
    closureWarnings.value = [];
    showAll.value = false;
    showExtras.value = false;
    checkedKeys.value = new Set();
    step.value = "list";
    credentialRef.value?.reset();
    await refreshClosure();
  } catch (e: any) {
    credentialRef.value?.setError(e?.msg || "连接正式区失败，请检查目标环境地址与凭据");
    credentialRef.value?.clearCode();
  } finally {
    busy.value = false;
  }
};

/**
 * 打开弹窗：先认证，认证通过后才加载差异清单
 *
 * @param data 目标环境
 */
const acceptParams = (data: CandidateDialogParams) => {
  params.sourceId = data.sourceId;
  params.sourceName = data.sourceName;
  step.value = "credential";
  kindFilter.value = "";
  keyword.value = "";
  closure.value = [];
  diffWarnings.value = [];
  closureWarnings.value = [];
  pool.value = [];
  extraItems.value = [];
  checkedKeys.value = new Set();
  credentialRef.value?.reset();
  visible.value = true;
};

const confirm = () => {
  if (checkedKeys.value.size === 0) return;
  emits("confirm", { entries: toEntries(), items: closure.value });
  visible.value = false;
};

const onClosed = () => {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = undefined;
  }
  step.value = "credential";
  credentialRef.value?.reset();
  pool.value = [];
  closure.value = [];
  diffWarnings.value = [];
  closureWarnings.value = [];
  extraItems.value = [];
  checkedKeys.value = new Set();
};

defineExpose({ acceptParams });
</script>

<style lang="scss" scoped>
.cand-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.cand-count {
  margin-left: auto;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.cand-table {
  /* 表格无固定高度时空态区被 el-table 的 overflow 裁掉，这里改回文档流让空态撑开表体 */
  :deep(.el-table .el-table__empty-block) {
    position: static;
  }
}

.cand-empty {
  padding: 16px 0;
  color: var(--el-text-color-secondary);

  p {
    margin: 0;
  }
}

.cred-step {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cred-tip {
  margin: 0 0 4px;
  font-size: 13px;
  line-height: 20px;
  color: var(--el-text-color-regular);
}

.dialog-footer {
  text-align: right;
}
</style>
