<template>
  <div class="df-dbm">
    <div v-if="locked" class="df-dbm__locked">
      <Icon icon="ep:warning" width="14" height="14" class="df-dbm__locked-icon" />
      <span class="df-dbm__locked-text">当前值不是合法的 JSON 对象数组，图形化编辑已锁定，避免覆盖原内容</span>
      <el-button text type="primary" size="small" :disabled="disabled" @click="openEditor">用 JSON 编辑器修正</el-button>
    </div>

    <div class="df-dbm__summary">
      <div class="df-dbm__line">
        <span class="df-dbm__label">目标表</span>
        <span class="df-dbm__value">{{ targetTableName || "未选择目标表" }}</span>
        <el-tag v-if="createMode" size="small" type="warning" class="df-dbm__tag">自动建表</el-tag>
      </div>
      <div class="df-dbm__line">
        <span class="df-dbm__label">列映射</span>
        <span class="df-dbm__value">
          {{ effectiveRows.length ? `已配置 ${effectiveRows.length} 列` : "未配置（按上游同名列写入）" }}
        </span>
      </div>
      <div v-if="missingCount" class="df-dbm__warn">其中 {{ missingCount }} 列在目标表中不存在，可打开列映射后点「更新目标表」补列</div>
    </div>

    <div class="df-dbm__actions">
      <el-button type="primary" size="small" :disabled="disabled || locked" @click="openDialog">
        <Icon icon="ep:edit" width="14" height="14" />
        配置字段映射
      </el-button>
      <el-button size="small" plain :disabled="disabled" @click="openEditor">JSON 编辑</el-button>
    </div>

    <el-dialog
      v-model="dialogVisible"
      title="列映射"
      width="min(1080px, 94vw)"
      append-to-body
      destroy-on-close
      :close-on-click-modal="false"
      class="df-dbm-dialog"
    >
      <div class="df-dbm-dialog__body">
        <div class="df-dbm-toolbar">
          <el-button size="small" :disabled="disabled || locked" @click="applySameName">
            <Icon icon="carbon:copy-file" width="14" height="14" />
            同名映射
          </el-button>
          <el-button size="small" :disabled="disabled || !targetKey" :loading="loadingTarget" @click="loadTargetColumns(true)">
            <Icon icon="carbon:renew" width="14" height="14" />
            重新获取
          </el-button>
          <el-tooltip :content="syncBlockedReason || '按右侧目标列建表或补列（只新增列，不修改既有列）'" placement="top">
            <span class="df-dbm-toolbar__sync">
              <el-button
                type="primary"
                size="small"
                :disabled="disabled || locked || Boolean(syncBlockedReason) || !syncableColumns.length"
                :loading="syncing"
                @click="syncTarget"
              >
                更新目标表
              </el-button>
            </span>
          </el-tooltip>
          <span class="df-dbm-toolbar__hint">{{ targetKey ? targetTableName : "请先选择目标表" }}</span>
          <el-button text size="small" class="df-dbm-toolbar__json" :disabled="disabled" @click="openEditor">JSON 编辑</el-button>
        </div>

        <div class="df-dbm-columns">
          <aside class="df-dbm-source">
            <div class="df-dbm-source__title">
              来源列（上游）
              <span class="df-dbm-source__count">{{ sourceList.length }}</span>
            </div>
            <div v-if="!sourceList.length" class="df-dbm-source__empty">
              暂无上游列信息（可试运行节点获取列），或直接在右侧添加映射
            </div>
            <div
              v-for="name in sourceList"
              :key="name"
              class="df-dbm-source__item"
              :class="{ 'is-active': mappedRow(name) }"
              @click="toggleSource(name)"
            >
              <el-checkbox
                :model-value="Boolean(mappedRow(name))"
                :disabled="disabled"
                @click.stop
                @update:model-value="() => toggleSource(name)"
              />
              <span class="df-dbm-source__name" :title="name">{{ name }}</span>
              <span v-if="mappedRow(name)?.target" class="df-dbm-source__target">{{ mappedRow(name)?.target }}</span>
            </div>
          </aside>

          <section class="df-dbm-target">
            <div class="df-dbm-target__head">
              <span class="df-dbm-target__col">来源列</span>
              <span class="df-dbm-target__col">目标列</span>
              <span class="df-dbm-target__col">类型</span>
              <span class="df-dbm-target__col">注释</span>
              <span class="df-dbm-target__col df-dbm-target__col--flag">主键</span>
              <span class="df-dbm-target__col df-dbm-target__col--flag">非空</span>
              <span class="df-dbm-target__col df-dbm-target__col--op"></span>
            </div>
            <div v-if="!rows.length" class="df-dbm-target__empty">勾选左侧来源列，或点「添加映射」逐行配置</div>
            <div v-for="(row, index) in rows" :key="index" class="df-dbm-row">
              <el-input
                :model-value="row.source"
                placeholder="来源列"
                :disabled="disabled"
                class="df-dbm-row__source"
                @update:model-value="value => updateRow(index, 'source', value)"
              />
              <el-select
                :model-value="row.target || undefined"
                placeholder="目标列"
                :disabled="disabled"
                filterable
                allow-create
                default-first-option
                clearable
                class="df-dbm-row__target"
                @update:model-value="value => updateRow(index, 'target', value ?? '')"
              >
                <el-option v-for="name in targetOptions(index)" :key="name" :label="name" :value="name" />
              </el-select>
              <el-tooltip :content="typeTextOf(row).text" placement="top">
                <span class="df-dbm-row__type" :class="{ 'is-missing': typeTextOf(row).missing }">
                  {{ typeTextOf(row).text }}
                </span>
              </el-tooltip>
              <el-input
                :model-value="row.comment"
                placeholder="注释（可选）"
                :disabled="disabled"
                class="df-dbm-row__comment"
                @update:model-value="value => updateRow(index, 'comment', value)"
              />
              <div class="df-dbm-row__flag">
                <el-checkbox
                  :model-value="Boolean(row.primaryKey)"
                  :disabled="disabled"
                  @update:model-value="value => updateRow(index, 'primaryKey', value)"
                />
              </div>
              <div class="df-dbm-row__flag">
                <el-checkbox
                  :model-value="Boolean(row.notNull) || Boolean(row.primaryKey)"
                  :disabled="disabled || Boolean(row.primaryKey)"
                  @update:model-value="value => updateRow(index, 'notNull', value)"
                />
              </div>
              <el-tooltip content="删除该映射" placement="top">
                <el-button text class="df-dbm-row__op" :disabled="disabled" @click="removeRow(index)">
                  <Icon icon="ep:delete" width="14" height="14" />
                </el-button>
              </el-tooltip>
            </div>
            <div class="df-dbm-target__actions">
              <el-button text type="primary" size="small" :disabled="disabled" @click="addRow">
                <Icon icon="ep:plus" width="14" height="14" />
                添加映射
              </el-button>
              <span v-if="!targetColumns.length" class="df-dbm-target__hint">
                目标表结构未加载（自动建表模式下可先配置列名，再点「更新目标表」建表）
              </span>
            </div>
          </section>
        </div>
      </div>
      <template #footer>
        <span class="df-dbm-dialog__tip">列映射为空时按上游列与目标表同名列写入；每个来源列对应一个目标列</span>
        <el-button type="primary" @click="dialogVisible = false">完成</el-button>
      </template>
    </el-dialog>

    <JsonPropEditor
      v-model:visible="editVisible"
      title="编辑列映射 JSON"
      tips="数组元素：{&quot;source&quot;:&quot;来源列&quot;,&quot;target&quot;:&quot;目标列&quot;,&quot;primaryKey&quot;:false,&quot;notNull&quot;:false,&quot;comment&quot;:&quot;注释&quot;}"
      :initial-value="editValue"
      @confirm="applyEdit"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import JsonPropEditor from "@/components/designer/panels/JsonPropEditor.vue";
import { dataFlow } from "@/api/modules/system/dataFlow";
import {
  buildColumnMappings,
  isBlankMapping,
  parseColumnMappings,
  sameNameMappings,
  type DfColumnMappingRow
} from "../utils/dbColumnMapping";

/**
 * 数据库输出列映射控件：面板内展示目标表与映射摘要，弹窗内做「来源列 → 目标列」双栏图形化配置。
 * <p>左栏勾选上游来源列，右栏逐行设置目标列/注释/主键/非空；「同名映射」按列名大小写不敏感对齐，
 * 「重新获取」刷新目标表元数据，「更新目标表」调用配置期补列端点（只建表/补列，不改既有列）。
 * 值以 JSON 文本数组存储，旧行只有 source/target；非法 JSON 锁定图形化编辑并提供 JSON 兜底。</p>
 */
defineOptions({ name: "DbColumnMappingControl" });

const props = withDefaults(
  defineProps<{
    /** 字段值（JSON 文本或数组） */
    modelValue?: any;
    /** 数据源名称（空=默认数据源） */
    dsRef?: string;
    /** 目标表模式：EXISTING=已存在表 / CREATE=自动建表 */
    tableMode?: string;
    /** 已存在表模式下所选表 `{ catalog, schema, table }` */
    tableRef?: { catalog?: string | null; schema?: string | null; table?: string } | null;
    /** 自动建表模式下的模式/命名空间（仅默认模式支持建表） */
    targetSchema?: string;
    /** 自动建表模式下的新表名 */
    targetTable?: string;
    /** 上游来源列候选（端口列清单） */
    sourceColumns?: string[];
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    dsRef: "",
    tableMode: "EXISTING",
    tableRef: null,
    targetSchema: "",
    targetTable: "",
    sourceColumns: () => [],
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const rows = ref<DfColumnMappingRow[]>([]);
const locked = ref(false);
const dialogVisible = ref(false);
const editVisible = ref(false);
const editValue = ref<any>([]);
const targetColumns = ref<DataFlowColumnMeta[]>([]);
const loadingTarget = ref(false);
const syncing = ref(false);

const createMode = computed(() => String(props.tableMode ?? "").toUpperCase() === "CREATE");

/** 目标表定位（catalog/schema/table；自动建表只支持连接默认模式，catalog/schema 留空） */
const targetRef = computed<{ catalog?: string; schema?: string; table: string } | null>(() => {
  if (createMode.value) {
    const table = String(props.targetTable ?? "").trim();
    return table ? { table } : null;
  }
  const ref = props.tableRef;
  const table = String(ref?.table ?? "").trim();
  if (!table) return null;
  return { catalog: ref?.catalog || undefined, schema: ref?.schema || undefined, table };
});

/** 目标表缓存键（变化时重新加载元数据） */
const targetKey = computed(() => {
  const ref = targetRef.value;
  return ref ? [props.dsRef ?? "", ref.catalog ?? "", ref.schema ?? "", ref.table].join("|") : "";
});

const targetTableName = computed(() => targetRef.value?.table ?? "");

/** 有效映射行（来源与目标都非空） */
const effectiveRows = computed(() => rows.value.filter(row => !isBlankMapping(row)));

/** 来源列清单：上游列清单 + 已配置映射中的来源列（去重保序） */
const sourceList = computed(() => {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const source of [...props.sourceColumns, ...rows.value.map(row => row.source)]) {
    const name = String(source ?? "").trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
});

/** 目标表已有列名（大小写不敏感） */
const targetNameSet = computed(() => new Set(targetColumns.value.map(column => column.name.toLowerCase())));

/** 已加载目标表元数据时，映射目标列中不存在的列数 */
const missingCount = computed(() => {
  if (!targetColumns.value.length) return 0;
  return effectiveRows.value.filter(row => !targetNameSet.value.has(row.target.trim().toLowerCase())).length;
});

/** 可提交「更新目标表」的列定义（目标列非空） */
const syncableColumns = computed(() =>
  effectiveRows.value
    .filter(row => row.target.trim())
    .map(row => ({
      name: row.target.trim(),
      kind: "",
      notNull: Boolean(row.notNull) || Boolean(row.primaryKey),
      primaryKey: Boolean(row.primaryKey),
      comment: row.comment?.trim() || undefined
    }))
);

/** 「更新目标表」不可用原因（空串表示可用） */
const syncBlockedReason = computed(() => {
  if (createMode.value && String(props.targetSchema ?? "").trim()) {
    return "自动建表仅支持连接默认模式，请清空「模式/命名空间」";
  }
  if (!createMode.value && (props.tableRef?.catalog || props.tableRef?.schema)) {
    return "更新目标表仅支持连接默认模式（目标表位于目录/模式下）";
  }
  return "";
});

/** 解析值；非法时锁定图形化编辑 */
watch(
  () => props.modelValue,
  value => {
    const next = parseColumnMappings(value);
    if (next === null) {
      locked.value = true;
      rows.value = [];
      return;
    }
    locked.value = false;
    if (JSON.stringify(next) === JSON.stringify(rows.value)) return;
    rows.value = next;
  },
  { immediate: true }
);

/** 目标表元数据加载（输入新表名时防抖；静默失败按未加载处理） */
let loadTimer: ReturnType<typeof setTimeout> | undefined;

const loadTargetColumns = async (notify = false) => {
  const ref = targetRef.value;
  if (!ref) {
    targetColumns.value = [];
    return;
  }
  loadingTarget.value = true;
  try {
    const res = await dataFlow().metaColumns(
      {
        dsName: props.dsRef || undefined,
        catalog: ref.catalog,
        schema: ref.schema,
        table: ref.table
      },
      { silent: true, loading: false }
    );
    targetColumns.value = res.data ?? [];
    if (notify) ElMessage.success(`已获取目标表 ${ref.table} 的 ${targetColumns.value.length} 列`);
  } catch {
    targetColumns.value = [];
    if (notify) ElMessage.warning("未获取到目标表结构（表可能尚未创建，可点「更新目标表」建表）");
  } finally {
    loadingTarget.value = false;
  }
};

watch(
  targetKey,
  key => {
    if (loadTimer) clearTimeout(loadTimer);
    if (!key) {
      targetColumns.value = [];
      return;
    }
    loadTimer = setTimeout(() => void loadTargetColumns(), 300);
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  if (loadTimer) clearTimeout(loadTimer);
});

const commit = () => {
  if (locked.value) return;
  emit("update:modelValue", buildColumnMappings(rows.value));
};

const updateRow = (index: number, key: keyof DfColumnMappingRow, value: any) => {
  rows.value[index][key] = value;
  commit();
};

const addRow = () => {
  rows.value.push({ source: "", target: "", comment: "", primaryKey: false, notNull: false });
};

const removeRow = (index: number) => {
  rows.value.splice(index, 1);
  commit();
};

/** 已映射行（按来源列查找） */
const mappedRow = (source: string): DfColumnMappingRow | undefined =>
  rows.value.find(row => row.source === source);

/** 勾选来源列：新增同名映射行或移除该来源的映射 */
const toggleSource = (source: string) => {
  if (props.disabled) return;
  const existing = mappedRow(source);
  if (existing) {
    rows.value.splice(rows.value.indexOf(existing), 1);
    commit();
    return;
  }
  const target = targetColumns.value.length
    ? targetColumns.value.find(column => column.name.toLowerCase() === source.toLowerCase())?.name
    : createMode.value || !targetColumns.value.length
      ? source
      : undefined;
  rows.value.push({ source, target: target ?? source, comment: "", primaryKey: false, notNull: false });
  commit();
};

/** 目标列候选：排除被其它行占用的列（当前行已选值保留） */
const targetOptions = (index: number): string[] => {
  const current = rows.value[index];
  const used = new Set(
    rows.value
      .filter((row, rowIndex) => rowIndex !== index && row.target.trim())
      .map(row => row.target.trim().toLowerCase())
  );
  return targetColumns.value
    .map(column => column.name)
    .filter(name => !used.has(name.toLowerCase()) || name === current?.target);
};

/** 目标列类型展示：元数据已加载取真实类型（含长度），否则自动建表显示自动映射 */
const typeTextOf = (row: DfColumnMappingRow): { text: string; missing: boolean } => {
  if (!row.target.trim()) return { text: "—", missing: false };
  const column = targetColumns.value.find(item => item.name.toLowerCase() === row.target.trim().toLowerCase());
  if (column) return { text: columnTypeText(column), missing: false };
  if (createMode.value) return { text: "自动（上游类型）", missing: false };
  if (targetColumns.value.length) return { text: "目标表无此列", missing: true };
  return { text: "—", missing: false };
};

/** 元数据类型展示（字符/二进制带长度，数值带精度） */
const columnTypeText = (column: DataFlowColumnMeta): string => {
  const type = column.typeName || "";
  if (column.size && /char|binary/i.test(type)) return `${type}(${column.size})`;
  if (column.size && /decimal|numeric/i.test(type)) return `${type}(${column.size},${column.scale ?? 0})`;
  return type;
};

/** 同名映射 */
const applySameName = () => {
  const added = sameNameMappings(sourceList.value, targetColumns.value, createMode.value, rows.value);
  if (!added.length) {
    ElMessage.info("没有可匹配的同名列");
    return;
  }
  rows.value.push(...added);
  commit();
  ElMessage.success(`已按同名匹配 ${added.length} 列`);
};

/** 更新目标表：表不存在且自动建表模式则建表，否则补列 */
const syncTarget = async () => {
  const ref = targetRef.value;
  if (!ref || !syncableColumns.value.length) return;
  syncing.value = true;
  try {
    const res = await dataFlow().syncTableColumns({
      dsName: props.dsRef || undefined,
      table: ref.table,
      createIfAbsent: createMode.value,
      columns: syncableColumns.value
    });
    const result = res.data;
    const added = result?.added ?? [];
    const warnings = result?.warnings ?? [];
    if (added.length) {
      ElMessage.success(`已更新目标表：新增 ${added.map(item => item.column).join("、")}`);
    } else {
      ElMessage.info("目标表无需更新（列已存在）");
    }
    if (warnings.length) {
      ElMessage.warning(
        warnings.length > 1 ? `${warnings[0]}（另有 ${warnings.length - 1} 条警告）` : warnings[0]
      );
    }
    await loadTargetColumns();
  } finally {
    syncing.value = false;
  }
};

const openDialog = () => {
  dialogVisible.value = true;
};

const openEditor = () => {
  editValue.value = parseColumnMappings(props.modelValue) ?? props.modelValue ?? [];
  editVisible.value = true;
};

const applyEdit = (text: string) => {
  if (!text.trim()) {
    locked.value = false;
    rows.value = [];
    emit("update:modelValue", "");
    return;
  }
  const next = parseColumnMappings(text);
  if (next === null) {
    ElMessage.error("必须是 JSON 对象数组，例如 [{\"source\":\"a\",\"target\":\"b\"}]");
    return;
  }
  locked.value = false;
  rows.value = next;
  emit("update:modelValue", buildColumnMappings(rows.value));
};
</script>

<style scoped lang="scss">
.df-dbm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.df-dbm__locked {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  align-items: center;
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-warning);
  background: var(--el-color-warning-light-9, #fdf6ec);
  border: 1px dashed var(--el-color-warning-light-5, #f3d19e);
  border-radius: 6px;
}

.df-dbm__locked-icon {
  flex: none;
}

.df-dbm__locked-text {
  flex: 1 1 160px;
  min-width: 0;
}

.df-dbm__summary {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-dbm__line {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
  font-size: 12px;
}

.df-dbm__label {
  flex: none;
  color: var(--el-text-color-secondary);
}

.df-dbm__value {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-dbm__tag {
  flex: none;
}

.df-dbm__warn {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-warning);
}

.df-dbm__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.df-dbm-dialog__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  min-height: 0;
}

.df-dbm-toolbar {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.df-dbm-toolbar__sync {
  display: inline-flex;
}

.df-dbm-toolbar__hint {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-dbm-toolbar__json {
  flex: none;
}

.df-dbm-columns {
  display: flex;
  flex: 1;
  gap: 12px;
  min-width: 0;
  min-height: 0;
}

.df-dbm-source {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 2px;
  width: 240px;
  min-height: 0;
  padding-right: 12px;
  overflow-x: hidden;
  overflow-y: auto;
  border-right: 1px solid var(--el-border-color-lighter, #ebeef5);
}

.df-dbm-source__title {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.df-dbm-source__count {
  padding: 0 6px;
  font-size: 11px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 8px;
}

.df-dbm-source__empty {
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.df-dbm-source__item {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
  padding: 4px 6px;
  font-size: 12px;
  cursor: pointer;
  border-radius: 4px;

  &:hover {
    background: var(--el-fill-color-light, #f5f7fa);
  }

  &.is-active {
    background: var(--el-color-primary-light-9, #ecf5ff);
  }
}

.df-dbm-source__name {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-dbm-source__target {
  flex: 0 1 auto;
  max-width: 45%;
  overflow: hidden;
  font-size: 11px;
  color: var(--el-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-dbm-target {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
}

.df-dbm-target__head {
  display: grid;
  flex: none;
  grid-template-columns: minmax(110px, 1fr) minmax(130px, 1.1fr) 130px minmax(120px, 1fr) 56px 56px 28px;
  gap: 6px;
  align-items: center;
  padding: 0 0 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-dbm-target__col {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.df-dbm-target__col--flag {
    text-align: center;
  }
}

.df-dbm-target__empty {
  padding: 16px 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.df-dbm-row {
  display: grid;
  flex: none;
  grid-template-columns: minmax(110px, 1fr) minmax(130px, 1.1fr) 130px minmax(120px, 1fr) 56px 56px 28px;
  gap: 6px;
  align-items: center;
  min-width: 0;
  padding: 6px 8px;
  background: var(--el-fill-color-blank, #fff);
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-dbm-row__source,
.df-dbm-row__target,
.df-dbm-row__comment {
  min-width: 0;
}

.df-dbm-row__type {
  overflow: hidden;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;

  &.is-missing {
    color: var(--el-color-danger);
  }
}

.df-dbm-row__flag {
  display: flex;
  justify-content: center;
}

.df-dbm-row__op {
  padding: 0 2px;
  color: var(--el-text-color-secondary);
}

.df-dbm-target__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.df-dbm-target__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-dbm-dialog__tip {
  float: left;
  font-size: 12px;
  line-height: 32px;
  color: var(--el-text-color-secondary);
}
</style>

<style lang="scss">
/* 固定高度弹窗：标题与底部固定，body 内滚动（全局注入，scoped 无法命中 el-dialog 根节点） */
.df-dbm-dialog {
  display: flex;
  flex-direction: column;
  height: min(680px, calc(100vh - 120px));
  margin-bottom: 0;
  overflow: hidden;

  .el-dialog__header,
  .el-dialog__footer {
    flex: none;
  }

  .el-dialog__body {
    display: flex;
    flex: 1;
    min-width: 0;
    min-height: 0;
    padding-top: 8px;
    padding-bottom: 8px;
    overflow: hidden;
  }
}
</style>
