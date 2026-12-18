<!-- 单表结构差异抽屉：按列/索引/主键/表注释分组展示差异，勾选后确认执行 DDL -->
<template>
  <el-drawer
    v-model="visible"
    :close-on-click-modal="false"
    destroy-on-close
    size="76%"
    :title="drawerTitle"
  >
    <div v-if="diff" class="diff-body">
      <el-alert
        v-if="!diff.tableExists"
        :closable="false"
        show-icon
        title="表在数据库中不存在"
        type="warning"
      >
        <template #default>
          建表语句含列定义与实体声明的索引，执行后表会被直接创建；建议执行后重新扫描核对。
        </template>
      </el-alert>
      <el-alert
        v-for="notice in diff.notices"
        :key="notice"
        :closable="false"
        show-icon
        :title="notice"
        type="info"
      />

      <div class="diff-summary">
        <span>{{ diff.dsLabel || diff.dsName }} · <span class="mono">{{ diff.table }}</span></span>
        <span class="text-secondary">共 {{ diff.diffCount }} 项差异</span>
        <el-tag v-if="diff.destructiveCount" size="small" type="danger">
          破坏性 {{ diff.destructiveCount }} 项（默认不勾选，可手动勾选）
        </el-tag>
      </div>

      <div v-if="!diff.items.length" class="empty-tip">该表结构已与实体定义一致，无需同步</div>

      <template v-for="group in CATEGORY_GROUPS" :key="group.category">
        <div v-if="itemsOf(group.category).length" class="diff-section">
          <div class="section-title">{{ group.title }}（{{ itemsOf(group.category).length }}）</div>
          <el-table
            :ref="el => setTableRef(group.category, el)"
            :data="itemsOf(group.category)"
            border
            row-key="key"
            size="small"
            @selection-change="rows => onSelectionChange(group.category, rows as SchemaDiffItem[])"
          >
            <el-table-column :selectable="isSelectable" type="selection" width="44" />
            <el-table-column label="对象" min-width="230">
              <template #default="{ row }">
                <div class="object-cell">
                  <span class="object-name">{{ row.objectName }}</span>
                  <el-tag size="small" :type="kindTagType(row.kind)">{{ KIND_LABELS[row.kind] }}</el-tag>
                  <el-tooltip
                    v-if="row.destructive"
                    :content="row.hint || '该操作不可恢复，执行前请确认'"
                    placement="top"
                    popper-class="schema-tip-popper"
                  >
                    <el-tag effect="dark" size="small" type="danger">破坏性</el-tag>
                  </el-tooltip>
                  <el-tooltip
                    v-if="!row.executable"
                    :content="
                      row.unverifiedSqls.length
                        ? '读不到数据库现状，SQL 未经核对，请人工确认后手工执行'
                        : '没有可执行的 SQL（方言不支持或需人工处理），仅作提示'
                    "
                    placement="top"
                    popper-class="schema-tip-popper"
                  >
                    <el-tag effect="plain" size="small" type="info">不可执行</el-tag>
                  </el-tooltip>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="差异说明" min-width="250">
              <template #default="{ row }">
                <div v-for="(msg, index) in row.messages" :key="index" class="message-line">{{ msg }}</div>
                <div v-if="row.hint" class="hint-line">{{ row.hint }}</div>
              </template>
            </el-table-column>
            <el-table-column label="待执行 SQL" min-width="340">
              <template #default="{ row }">
                <template v-if="row.sqls.length">
                  <CodeBlock
                    v-for="(sql, index) in row.sqls"
                    :key="index"
                    class="sql-block"
                    :code="sql"
                    :font-size="12"
                    language="sql"
                    max-height="120"
                  />
                </template>
                <template v-else-if="row.unverifiedSqls.length">
                  <div class="unverified-title">未核对（不可执行，仅供参考）：</div>
                  <CodeBlock
                    v-for="(sql, index) in row.unverifiedSqls"
                    :key="index"
                    class="sql-block"
                    :code="sql"
                    :font-size="12"
                    language="sql"
                    max-height="120"
                  />
                </template>
                <span v-else class="text-secondary">—</span>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </template>
    </div>

    <template #footer>
      <div class="drawer-footer">
        <span class="footer-hint">
          已选 {{ selectedItems.length }} 项
          <span v-if="destructiveSelectedCount" class="footer-danger">
            （含破坏性 {{ destructiveSelectedCount }} 项）
          </span>
        </span>
        <el-button @click="visible = false">取消</el-button>
        <el-button
          v-auth="PERMS.SCHEMA_SYNC_EXECUTE"
          :disabled="!selectedItems.length"
          type="primary"
          @click="openConfirm"
        >
          执行选中（{{ selectedItems.length }}）
        </el-button>
      </div>
    </template>

    <!-- 执行确认：列出将执行的 SQL，破坏性项必须显式勾选确认 -->
    <el-dialog
      v-model="confirmVisible"
      :close-on-click-modal="false"
      title="确认执行表结构变更"
      width="860px"
      append-to-body
    >
      <el-alert
        :closable="false"
        show-icon
        title="DDL 由数据库隐式提交、不可回滚；逐条执行、失败即停。请确认已在业务低峰期操作，且表数据可承受相应的锁表或数据变更。"
        type="warning"
      />
      <el-alert
        v-if="destructiveSelectedCount"
        :closable="false"
        class="confirm-alert"
        show-icon
        :title="`选中项包含 ${destructiveSelectedCount} 个破坏性变更（删列 / 删索引 / 索引重建）`"
        type="error"
      >
        <template #default>
          <div>删除列会永久丢弃该列数据；删除或重建索引期间相关查询会失去该索引。操作不可恢复。</div>
          <el-checkbox v-model="destructiveAccepted" class="confirm-check">
            我已知悉，操作不可恢复
          </el-checkbox>
        </template>
      </el-alert>
      <el-table :data="selectedItems" border max-height="360" size="small">
        <el-table-column label="对象" min-width="180">
          <template #default="{ row }">
            <span class="object-name">{{ row.objectName }}</span>
            <el-tag v-if="row.destructive" class="destructive-tag" size="small" type="danger">破坏性</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="SQL" min-width="480">
          <template #default="{ row }">
            <pre class="confirm-sql">{{ row.sqls.join("\n") }}</pre>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="confirmVisible = false">取消</el-button>
        <el-button
          :disabled="destructiveSelectedCount > 0 && !destructiveAccepted"
          :loading="executing"
          type="primary"
          @click="execute"
        >
          确认执行（{{ selectedItems.length }} 项）
        </el-button>
      </template>
    </el-dialog>

    <!-- 执行结果：逐条回显成功/失败/耗时，并列出未执行项 -->
    <el-dialog
      v-model="resultVisible"
      :close-on-click-modal="false"
      title="执行结果"
      width="920px"
      append-to-body
      @closed="onResultClosed"
    >
      <template v-if="execResult">
        <el-alert
          :closable="false"
          show-icon
          :title="
            execResult.success
              ? `执行完成：共 ${execResult.executed.length} 条语句成功，耗时 ${execResult.costMs} ms`
              : '执行中断：存在失败的语句，后续差异项未执行'
          "
          :type="execResult.success ? 'success' : 'error'"
        />
        <el-table :data="execResult.executed" border class="result-table" max-height="320" size="small">
          <el-table-column label="对象" min-width="160" prop="objectName" show-overflow-tooltip />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 'SUCCESS' ? 'success' : 'danger'" size="small">
                {{ row.status === "SUCCESS" ? "成功" : "失败" }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="耗时" width="90">
            <template #default="{ row }">{{ row.costMs }} ms</template>
          </el-table-column>
          <el-table-column label="说明 / SQL" min-width="440">
            <template #default="{ row }">
              <div v-if="row.message" class="message-line error">{{ row.message }}</div>
              <pre class="confirm-sql">{{ row.sql }}</pre>
            </template>
          </el-table-column>
        </el-table>
        <template v-if="execResult.skipped.length">
          <div class="result-title">未执行项（{{ execResult.skipped.length }}）</div>
          <ul class="result-list">
            <li v-for="item in execResult.skipped" :key="item.key">
              {{ item.objectName || item.key }}：{{ item.reason }}
            </li>
          </ul>
        </template>
        <el-alert
          v-if="execResult.remainingKeys.length"
          :closable="false"
          class="confirm-alert"
          show-icon
          :title="`失败即停：另有 ${execResult.remainingKeys.length} 个差异项未执行，请修复失败原因后重新扫描再执行`"
          type="warning"
        />
      </template>
      <template #footer>
        <el-button type="primary" @click="resultVisible = false">关闭并刷新扫描</el-button>
      </template>
    </el-dialog>
  </el-drawer>
</template>

<script lang="ts" setup>
import { computed, nextTick, ref } from "vue";
import type { TableInstance } from "element-plus";
import { schemaSyncApi } from "@/api/modules/system/schemaSync";
import { PERMS } from "@/utils/perms";

defineOptions({ name: "SchemaTableDiffDrawer" });

const emit = defineEmits<{ (e: "executed"): void }>();

/** 分组展示顺序：建表 → 列 → 索引 → 主键 → 表注释 */
const CATEGORY_GROUPS: { category: SchemaDiffCategory; title: string }[] = [
  { category: "TABLE", title: "建表" },
  { category: "COLUMN", title: "列" },
  { category: "INDEX", title: "索引" },
  { category: "PRIMARY_KEY", title: "主键" },
  { category: "TABLE_COMMENT", title: "表注释" }
];

const KIND_LABELS: Record<SchemaDiffKind, string> = {
  MISSING: "缺失",
  ORPHAN: "库中多出",
  TYPE_MISMATCH: "类型不一致",
  NULLABLE_MISMATCH: "可空性不一致",
  MISMATCH: "定义不一致",
  EXTRA: "配置外",
  UNVERIFIABLE: "无法核对"
};

const KIND_TAG_TYPES: Record<SchemaDiffKind, "success" | "warning" | "danger" | "info"> = {
  MISSING: "warning",
  ORPHAN: "danger",
  TYPE_MISMATCH: "warning",
  NULLABLE_MISMATCH: "warning",
  MISMATCH: "warning",
  EXTRA: "warning",
  UNVERIFIABLE: "info"
};

const visible = ref(false);
const diff = ref<SchemaTableRow | null>(null);
const selection = ref<Record<string, SchemaDiffItem[]>>({});
const confirmVisible = ref(false);
const destructiveAccepted = ref(false);
const executing = ref(false);
const resultVisible = ref(false);
const execResult = ref<SchemaExecuteResult | null>(null);
/** 分组的表格实例：打开抽屉后按组把「可执行且非破坏性」的行设为默认勾选 */
const tableRefs: Record<string, TableInstance | undefined> = {};

const drawerTitle = computed(() =>
  diff.value ? `结构差异：${diff.value.table}` : "结构差异"
);

const selectedItems = computed<SchemaDiffItem[]>(() => Object.values(selection.value).flat());

const destructiveSelectedCount = computed(
  () => selectedItems.value.filter(item => item.destructive).length
);

/** 分组后的差异项（引用稳定，避免表格 data 每次重渲染重建数组导致已勾选状态被重置） */
const groupedItems = computed<Record<SchemaDiffCategory, SchemaDiffItem[]>>(() => {
  const map = {} as Record<SchemaDiffCategory, SchemaDiffItem[]>;
  for (const group of CATEGORY_GROUPS) map[group.category] = [];
  for (const item of diff.value?.items ?? []) map[item.category]?.push(item);
  return map;
});

const itemsOf = (category: SchemaDiffCategory) => groupedItems.value[category] ?? [];

const kindTagType = (kind: SchemaDiffKind) => KIND_TAG_TYPES[kind] ?? "info";

/** 有已核对的 SQL 即可勾选：破坏性仅默认不勾，不禁止手动勾选；不可执行项在「对象」列给出原因 */
const isSelectable = (row: SchemaDiffItem) => row.sqls.length > 0;

const setTableRef = (category: string, el: unknown) => {
  tableRefs[category] = (el as TableInstance | null) ?? undefined;
};

const onSelectionChange = (category: string, rows: SchemaDiffItem[]) => {
  selection.value = { ...selection.value, [category]: rows };
};

/** 打开抽屉并初始化默认勾选（破坏性项一律默认不勾选） */
const open = async (row: SchemaTableRow) => {
  diff.value = row;
  selection.value = {};
  destructiveAccepted.value = false;
  execResult.value = null;
  visible.value = true;
  await nextTick();
  for (const group of CATEGORY_GROUPS) {
    const table = tableRefs[group.category];
    if (!table) continue;
    for (const item of itemsOf(group.category)) {
      if (item.sqls.length > 0 && !item.destructive) table.toggleRowSelection(item, true);
    }
  }
};

const openConfirm = () => {
  destructiveAccepted.value = false;
  confirmVisible.value = true;
};

/** 只回传结构指纹，SQL 由后端重新扫描后生成并执行 */
const execute = async () => {
  if (!diff.value) return;
  executing.value = true;
  try {
    const { data } = await schemaSyncApi().execute({
      dsName: diff.value.dsName,
      tableName: diff.value.table,
      itemKeys: selectedItems.value.map(item => item.key),
      confirmDestructive: destructiveSelectedCount.value > 0 ? destructiveAccepted.value : undefined
    });
    execResult.value = data ?? null;
    confirmVisible.value = false;
    resultVisible.value = true;
  } finally {
    executing.value = false;
  }
};

/** 结果弹窗关闭后刷新扫描并收起抽屉（抽屉内的差异快照已过期） */
const onResultClosed = () => {
  emit("executed");
  visible.value = false;
};

defineExpose({ open });
</script>

<style lang="scss" scoped>
.diff-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.diff-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.mono {
  font-family: Consolas, Monaco, monospace;
}

.text-secondary {
  color: var(--el-text-color-secondary);
}

.empty-tip {
  padding: 32px 0;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.diff-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
}

.object-cell {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.object-name {
  font-family: Consolas, Monaco, monospace;
  word-break: break-all;
}

.message-line {
  font-size: 12px;
  line-height: 18px;

  &.error {
    color: var(--el-color-danger);
  }
}

.hint-line {
  margin-top: 4px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

.sql-block {
  margin-bottom: 4px;
}

.unverified-title {
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--el-color-warning);
}

.drawer-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: flex-end;
}

.footer-hint {
  margin-right: auto;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.footer-danger {
  color: var(--el-color-danger);
}

.confirm-alert {
  margin-top: 8px;
}

.confirm-check {
  margin-top: 6px;
}

.confirm-sql {
  margin: 0;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 18px;
  white-space: pre-wrap;
  word-break: break-all;
}

.destructive-tag {
  margin-left: 6px;
}

.result-table {
  margin-top: 8px;
}

.result-title {
  margin: 12px 0 6px;
  font-size: 13px;
  font-weight: 600;
}

.result-list {
  padding-left: 18px;
  margin: 0;
  font-size: 12px;
  line-height: 20px;
  color: var(--el-text-color-regular);
}
</style>

<!-- 长文案 tooltip 必须换行：popper 挂在 body 上，不能用 scoped -->
<style lang="scss">
.schema-tip-popper {
  max-width: 360px;
  line-height: 1.6;
  white-space: normal;
  word-break: break-word;
}
</style>
