<template>
  <el-dialog
      v-model="dialog.show"
      title="视图定义"
      append-to-body
      width="960px"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
  >
    <el-alert
        class="dialog-alert"
        type="info"
        :closable="false"
        show-icon
        title="配置生成：由系统按配置自动生成 SELECT，界面只读预览；手写 SQL：配置表达不了的复杂情况（多层嵌套、窗口函数等）直接写 SELECT。两者互斥，非空者为权威定义。"
    />
    <div class="define-mode">
      <span class="define-mode-label">定义方式</span>
      <!-- 受控绑定：切换需经校验与确认弹窗，不能让 v-model 直接翻面 -->
      <el-radio-group :model-value="mode" @change="onModeChange">
        <el-radio value="config">配置生成</el-radio>
        <el-radio value="sql">手写 SQL</el-radio>
      </el-radio-group>
    </div>

    <!-- 配置生成（主路径） -->
    <template v-if="mode === 'config'">
      <div class="section-head">
        <span class="section-title">输出列</span>
        <el-button type="primary" size="small" plain @click="addColumn">添加输出列</el-button>
      </div>
      <el-table :data="columns" size="small" border max-height="240">
        <el-table-column label="列名" min-width="130">
          <template #default="scope">
            <el-input v-model="toColumnRow(scope.row).name" maxlength="50" placeholder="字母开头，仅字母/数字/下划线"/>
          </template>
        </el-table-column>
        <el-table-column label="显示名" min-width="110">
          <template #default="scope">
            <el-input v-model="toColumnRow(scope.row).label"/>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="120">
          <template #default="scope">
            <el-select v-model="toColumnRow(scope.row).type" @change="onColumnTypeChange(toColumnRow(scope.row))">
              <el-option v-for="item in COLUMN_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value"/>
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="长度" width="100">
          <template #default="scope">
            <el-input-number
                v-model="toColumnRow(scope.row).length"
                :min="1"
                :max="2000"
                :disabled="!lengthEditable(toColumnRow(scope.row).type)"
                :controls="false"
                style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="小数位" width="100">
          <template #default="scope">
            <el-input-number
                v-model="toColumnRow(scope.row).scale"
                :min="0"
                :max="toColumnRow(scope.row).length || 38"
                :disabled="toColumnRow(scope.row).type !== 'DECIMAL'"
                :controls="false"
                style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="描述" min-width="110">
          <template #default="scope">
            <el-input v-model="toColumnRow(scope.row).description"/>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="110" fixed="right" align="center">
          <template #default="scope">
            <el-button class="minBtn" icon="Top" link type="primary" :disabled="scope.$index === 0"
                       @click="moveColumn(scope.$index, -1)"/>
            <el-button class="minBtn" icon="Bottom" link type="primary"
                       :disabled="scope.$index === columns.length - 1" @click="moveColumn(scope.$index, 1)"/>
            <el-button class="minBtn" icon="Delete" link type="danger" @click="removeColumn(scope.$index)"/>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="!columns.length" class="empty-tip">暂无输出列，输出列必须包含 id</div>

      <div class="section-head">
        <span class="section-title">数据分支（分支间 UNION ALL 合并）</span>
        <el-button type="primary" size="small" plain @click="addBranch">添加分支</el-button>
      </div>
      <div v-for="(branch, bi) in branches" :key="bi" class="branch-card">
        <div class="branch-head">
          <span class="branch-seq">分支 {{ bi + 1 }}</span>
          <el-select
              v-model="branch.table"
              filterable
              placeholder="请选择源表"
              style="width: 320px"
              @change="onBranchTableChange(branch)"
          >
            <el-option
                v-for="t in tables"
                :key="t.tableName"
                :label="t.tableComment ? `${t.tableName}（${t.tableComment}）` : t.tableName"
                :value="t.tableName"
            />
          </el-select>
          <el-button icon="Delete" link type="danger" @click="removeBranch(bi)">删除分支</el-button>
        </div>
        <template v-if="branch.table">
          <div class="branch-sub">列映射（选中源表后按同名源列自动预填）</div>
          <el-table :data="columns" size="small" border>
            <el-table-column label="输出列" width="140">
              <template #default="scope">
                {{ toColumnRow(scope.row).name || "（未命名）" }}
              </template>
            </el-table-column>
            <el-table-column label="来源类型" width="110">
              <template #default="scope">
                <el-select v-model="mappingOf(branch, scope.$index).kind" @change="onKindChange(mappingOf(branch, scope.$index))">
                  <el-option label="源列" value="column"/>
                  <el-option label="常量" value="const"/>
                  <el-option label="空" value="null"/>
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="来源值">
              <template #default="scope">
                <template v-if="mappingOf(branch, scope.$index).kind === 'column'">
                  <el-select v-model="mappingOf(branch, scope.$index).column" filterable placeholder="请选择源列">
                    <el-option
                        v-for="c in sourceColumnCache[branch.table] ?? []"
                        :key="c.column"
                        :label="c.label && c.label !== c.column ? `${c.column}（${c.label}）` : c.column"
                        :value="c.column"
                    />
                  </el-select>
                </template>
                <template v-else-if="mappingOf(branch, scope.$index).kind === 'const'">
                  <el-input
                      v-if="isTextConst(toColumnRow(scope.row).type)"
                      :model-value="constText(mappingOf(branch, scope.$index))"
                      :placeholder="constPlaceholder(toColumnRow(scope.row).type)"
                      @update:model-value="v => (mappingOf(branch, scope.$index).value = v)"
                  />
                  <el-select
                      v-else-if="toColumnRow(scope.row).type === 'BOOLEAN'"
                      :model-value="constBool(mappingOf(branch, scope.$index))"
                      placeholder="真/假"
                      style="width: 100%"
                      @update:model-value="v => (mappingOf(branch, scope.$index).value = v)"
                  >
                    <el-option label="是（true）" :value="true"/>
                    <el-option label="否（false）" :value="false"/>
                  </el-select>
                  <el-input-number
                      v-else
                      :model-value="constNumber(mappingOf(branch, scope.$index))"
                      :precision="toColumnRow(scope.row).type === 'DECIMAL' ? toColumnRow(scope.row).scale ?? 2 : 0"
                      :controls="false"
                      style="width: 100%"
                      @update:model-value="v => (mappingOf(branch, scope.$index).value = v ?? undefined)"
                  />
                </template>
                <span v-else class="null-tip">输出空值（NULL）</span>
              </template>
            </el-table-column>
          </el-table>
          <div class="branch-sub">过滤条件（可空，留空表示该分支取全表）</div>
          <ConditionGroupEditor v-model="branch.filter" :fields="conditionFields(branch.table)"/>
        </template>
      </div>
      <div v-if="!branches.length" class="empty-tip">暂无数据分支，至少需要一个分支</div>

      <div class="preview-bar">
        <el-button :loading="previewing" @click="onPreview">预览 SQL</el-button>
        <el-button @click="switchToSql">转为手写 SQL</el-button>
      </div>
      <el-input
          v-if="previewSql"
          :model-value="previewSql"
          type="textarea"
          :rows="7"
          readonly
          class="sql-textarea"
      />
    </template>

    <!-- 手写 SQL（托底） -->
    <template v-else>
      <el-alert
          class="dialog-alert"
          type="warning"
          :closable="false"
          show-icon
          title="这条 SQL 由系统原样执行，请自行保证列含 id、不含敏感列（如密码）；同步时按实际视图列对账字段行，列缺失或类型不可识别会被拒绝"
      />
      <el-input
          v-model="sqlText"
          type="textarea"
          :rows="12"
          class="sql-textarea"
          placeholder="请输入 SELECT 语句（以 SELECT 或 WITH 开头，单条语句，不含分号）"
      />
      <div class="sql-tip">仅做轻量校验（单条语句、以 SELECT/WITH 开头、不含分号），语义正确性由数据库执行时判定；手写后配置面板不可回填，如需回配置维护只能重新配置。</div>
    </template>

    <template #footer>
      <el-button @click="dialog.show = false">取消</el-button>
      <el-button type="primary" @click="onConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import {reactive, ref} from "vue";
import {ElMessage, ElMessageBox} from "element-plus";
import {bizDesignApi} from "@/api/modules/system/bizDesign";
import {deepClone} from "@/utils/dataUtil";
import ConditionGroupEditor from "@/components/ConditionGroupEditor/index.vue";
import type {ConditionFieldOption, ConditionGroup} from "@/components/ConditionGroupEditor/types";

defineOptions({name: "ViewConfigDialog"});

const emit = defineEmits<{ confirm: [result: { viewConfig?: ViewConfig; viewSql: string }] }>();

const dialog = reactive({show: false});
const mode = ref<BizViewDefineMode>("config");
// 模型类型为子表时输出列强制要求 master_id（open 时由调用方传入）
const isSubModel = ref(false);
const columns = ref<ViewConfigColumn[]>([]);
const branches = ref<BranchDraft[]>([]);
const sqlText = ref("");
const previewSql = ref("");
const previewing = ref(false);
const tables = ref<ImportTableItem[]>([]);
// 源表列清单缓存（按表名），分支映射与过滤条件共用
const sourceColumnCache = reactive<Record<string, ViewSourceColumn[]>>({});
let viewName = "";

/**
 * 分支草稿：映射按输出列顺序对齐存储（改名/排序不失效），确认时按输出列名展开为 mapping 记录
 */
interface BranchDraft {
  table: string;
  mappings: ViewColumnSource[];
  filter: ConditionGroup;
}

// 输出列类型白名单（与后端 DynamicViewSqlBuilder.COLUMN_TYPES 一致）
const COLUMN_TYPE_OPTIONS: { value: ViewConfigColumn["type"]; label: string }[] = [
  {value: "TEXT", label: "文本"},
  {value: "LONG_TEXT", label: "长文本"},
  {value: "CODE", label: "编码"},
  {value: "INTEGER", label: "整数"},
  {value: "DECIMAL", label: "小数"},
  {value: "DATE", label: "日期"},
  {value: "TIME", label: "时间"},
  {value: "DATETIME", label: "日期时间"},
  {value: "BOOLEAN", label: "布尔值"},
  {value: "ID", label: "ID"}
];

// 模板内禁用 as 断言（WebStorm 会报 TS 语法错误），el-table 插槽行类型在此统一收口
const toColumnRow = (row: unknown): ViewConfigColumn => row as ViewConfigColumn;

const lengthEditable = (type?: string) => type === "TEXT" || type === "DECIMAL";

// 类型切换：按新类型清空不适用的长度/小数位，防止残留值随保存入库（与上方可编辑性映射同口径）
const onColumnTypeChange = (col: ViewConfigColumn) => {
  if (col.type !== "TEXT" && col.type !== "DECIMAL") {
    col.length = undefined;
  }
  if (col.type !== "DECIMAL") {
    col.scale = undefined;
  }
};

// 常量值控件类型分组：文本族用输入框（日期时间按格式占位），布尔用选择，其余数字
const TEXT_CONST_TYPES = ["TEXT", "LONG_TEXT", "CODE", "DATE", "TIME", "DATETIME"];
const isTextConst = (type?: string) => !!type && TEXT_CONST_TYPES.includes(type);
const constText = (entry: ViewColumnSource): string =>
    typeof entry.value === "string" ? entry.value : entry.value == null ? "" : String(entry.value);
const constNumber = (entry: ViewColumnSource): number | undefined =>
    typeof entry.value === "number" ? entry.value : undefined;
const constBool = (entry: ViewColumnSource): boolean | undefined =>
    typeof entry.value === "boolean" ? entry.value : undefined;
const constPlaceholder = (type?: string) =>
    type === "DATE" ? "如 2026-01-01" : type === "DATETIME" ? "如 2026-01-01 00:00:00" : type === "TIME" ? "如 12:30:00" : "请输入常量值";

// 映射项懒创建：删列/加列时已按顺序同步增删，这里兜底缺项避免渲染取值报错
const mappingOf = (branch: BranchDraft, index: number): ViewColumnSource => {
  let entry = branch.mappings[index];
  if (!entry) {
    entry = {kind: "null"};
    branch.mappings[index] = entry;
  }
  return entry;
};

const onKindChange = (entry: ViewColumnSource) => {
  entry.column = undefined;
  entry.value = undefined;
};

const conditionFields = (table: string): ConditionFieldOption[] =>
    (sourceColumnCache[table] ?? []).map(c => ({fieldKey: c.column, label: c.label || c.column, type: c.type}));

const ensureSourceColumns = (table: string) => {
  if (!table || sourceColumnCache[table]) return Promise.resolve();
  return bizDesignApi()
      .listTableColumns(table)
      .then(res => (sourceColumnCache[table] = res.data ?? []))
      .catch(() => {});
};

// 分支预填：与输出列同名的源列 → 源列直取；无同名列 → 空值（union 分支按输出列类型补 CAST(NULL AS type)）
const prefillMapping = (branch: BranchDraft, cols: ViewSourceColumn[]) => {
  branch.mappings = columns.value.map(col => {
    const hit = cols.find(c => c.column.toLowerCase() === col.name.toLowerCase());
    return hit ? {kind: "column", column: hit.column} : {kind: "null"};
  });
  branch.filter = {logic: "AND", items: [], groups: []};
};

const onBranchTableChange = (branch: BranchDraft) => {
  const table = branch.table;
  if (!table) return;
  if (sourceColumnCache[table]) {
    prefillMapping(branch, sourceColumnCache[table]);
    return;
  }
  ensureSourceColumns(table).then(() => {
    // 等待期间源表可能已被再次切换，只在仍指向该表时预填
    if (branch.table === table) prefillMapping(branch, sourceColumnCache[table] ?? []);
  });
};

const addColumn = () => {
  columns.value.push({name: "", label: "", type: "TEXT", length: 255});
  branches.value.forEach(b => b.mappings.push({kind: "null"}));
};

const removeColumn = (index: number) => {
  columns.value.splice(index, 1);
  branches.value.forEach(b => b.mappings.splice(index, 1));
};

const moveColumn = (index: number, dir: -1 | 1) => {
  const target = index + dir;
  if (target < 0 || target >= columns.value.length) return;
  const swap = (arr: unknown[]) => ([arr[index], arr[target]] = [arr[target], arr[index]]);
  swap(columns.value);
  branches.value.forEach(b => swap(b.mappings));
};

const addBranch = () => {
  branches.value.push({
    table: "",
    mappings: columns.value.map(() => ({kind: "null"})),
    filter: {logic: "AND", items: [], groups: []}
  });
};

const removeBranch = (index: number) => {
  branches.value.splice(index, 1);
};

const FIELD_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,49}$/;

const validateColumns = () => {
  if (!columns.value.length) {
    ElMessage.warning("请至少配置一个输出列");
    return false;
  }
  const names = new Set<string>();
  let hasId = false;
  for (const col of columns.value) {
    const name = col.name.trim();
    if (!FIELD_KEY_PATTERN.test(name)) {
      ElMessage.warning(`输出列【${name || "空"}】不合法：字母开头，仅字母/数字/下划线，最长50`);
      return false;
    }
    if (names.has(name.toLowerCase())) {
      ElMessage.warning(`输出列【${name}】忽略大小写后重复`);
      return false;
    }
    names.add(name.toLowerCase());
    if (name.toLowerCase() === "id") hasId = true;
    if (col.type === "DECIMAL" && (col.scale ?? 0) > (col.length ?? 0)) {
      ElMessage.warning(`输出列【${name}】小数位不能超过总长度`);
      return false;
    }
  }
  if (!hasId) {
    ElMessage.warning("输出列必须包含 id（列表分页与 OBJECT 引用解析依赖该列）");
    return false;
  }
  //子表视图与物理子表同口径：与主表关联依赖 master_id 列（后端 syncDbView 校验一致）
  if (isSubModel.value && !columns.value.some(c => c.name.trim().toLowerCase() === "master_id")) {
    ElMessage.warning("输出列必须包含 master_id（子表与主表关联依赖该列）");
    return false;
  }
  return true;
};

const validateBranches = () => {
  if (!branches.value.length) {
    ElMessage.warning("请至少配置一个数据分支");
    return false;
  }
  for (let i = 0; i < branches.value.length; i++) {
    const branch = branches.value[i];
    if (!branch.table) {
      ElMessage.warning(`分支${i + 1}未选择源表`);
      return false;
    }
    for (let j = 0; j < branch.mappings.length; j++) {
      const entry = branch.mappings[j];
      const colName = columns.value[j]?.name || "（未命名）";
      if (entry.kind === "column" && !entry.column) {
        ElMessage.warning(`分支${i + 1}输出列【${colName}】未选择源列`);
        return false;
      }
      if (entry.kind === "const" && entry.value == null) {
        ElMessage.warning(`分支${i + 1}输出列【${colName}】常量值不能为空`);
        return false;
      }
    }
  }
  return true;
};

const buildConfig = (): ViewConfig => ({
  columns: deepClone(columns.value),
  branches: branches.value.map(b => ({
    table: b.table,
    filter: b.filter,
    mapping: Object.fromEntries(columns.value.map((c, i) => [c.name, b.mappings[i] ?? {kind: "null"}]))
  }))
});

// 配置草稿重置：保留 id 列占位（平台必需列），分支清空
const resetConfigDraft = () => {
  columns.value = [{name: "id", label: "ID", type: "ID"}];
  branches.value = [];
};

// 载入已保存的配置态定义：mapping 记录按输出列名对齐回顺序数组
const hydrateConfig = (config: ViewConfig) => {
  columns.value = deepClone(config.columns ?? []);
  branches.value = (config.branches ?? []).map(b => ({
    table: b.table,
    filter: b.filter ?? {logic: "AND", items: [], groups: []},
    mappings: columns.value.map(col => deepClone(b.mapping?.[col.name]) ?? {kind: "null"})
  }));
  branches.value.forEach(b => {
    if (b.table) ensureSourceColumns(b.table);
  });
};

const doPreview = (config: ViewConfig) => {
  previewing.value = true;
  return bizDesignApi()
      .previewViewSql(viewName, config)
      .then(res => res.data)
      .finally(() => (previewing.value = false));
};

const onPreview = () => {
  if (!validateColumns() || !validateBranches()) return;
  previewSql.value = "";
  doPreview(buildConfig())
      .then(sql => (previewSql.value = sql))
      .catch(() => {});
};

// 转为手写：先校验并拿到当前配置生成的 SQL，确认后填入手写框并清空配置草稿（配置态不可回填）
const switchToSql = () => {
  if (!validateColumns() || !validateBranches()) return;
  doPreview(buildConfig())
      .then(sql => {
        ElMessageBox.confirm("改为手写后配置面板不再可用，只能手写维护这条 SELECT，确定切换？", "转为手写 SQL", {
          confirmButtonText: "确定",
          cancelButtonText: "取消",
          type: "warning"
        })
            .then(() => {
              sqlText.value = sql;
              resetConfigDraft();
              previewSql.value = "";
              mode.value = "sql";
            })
            .catch(() => {});
      })
      .catch(() => {});
};

// 定义方式切换（受控）：校验/确认不通过时停留原方式，不让面板翻面
const onModeChange = (value: string | number | boolean | undefined) => {
  if (value === "sql") {
    switchToSql();
    return;
  }
  if (!sqlText.value.trim()) {
    mode.value = "config";
    return;
  }
  ElMessageBox.confirm("切回配置生成将放弃当前手写 SQL，配置面板从空白开始（手写 SQL 不可回填为配置），确定切换？", "切换定义方式", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  })
      .then(() => {
        sqlText.value = "";
        resetConfigDraft();
        mode.value = "config";
      })
      .catch(() => {});
};

const onConfirm = () => {
  if (mode.value === "sql") {
    const sql = sqlText.value.trim();
    if (!sql) {
      ElMessage.warning("请输入 SELECT 语句");
      return;
    }
    // 与后端轻量校验同口径：去注释后以 select/with 开头、不含分号
    const compact = sql.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ").trim();
    if (!/^(select|with)\b/i.test(compact)) {
      ElMessage.warning("SQL 必须以 SELECT 或 WITH 开头");
      return;
    }
    if (sql.includes(";")) {
      ElMessage.warning("只能是单条语句，不允许包含分号");
      return;
    }
    emit("confirm", {viewConfig: undefined, viewSql: sql});
    dialog.show = false;
    return;
  }
  if (!validateColumns() || !validateBranches()) return;
  const config = buildConfig();
  // 确定前先预览校验（后端一次性报出全部配置问题），通过后随确认一并回传生成的 SELECT
  doPreview(config)
      .then(sql => {
        emit("confirm", {viewConfig: config, viewSql: sql});
        dialog.show = false;
      })
      .catch(() => {});
};

const open = (init: { viewConfig?: ViewConfig; viewSql: string }, name: string, modelType?: string) => {
  viewName = name;
  isSubModel.value = modelType === "sub";
  tables.value = [];
  Object.keys(sourceColumnCache).forEach(key => delete sourceColumnCache[key]);
  previewSql.value = "";
  if (init.viewConfig) {
    mode.value = "config";
    hydrateConfig(init.viewConfig);
    sqlText.value = "";
  } else if (init.viewSql) {
    mode.value = "sql";
    sqlText.value = init.viewSql;
    resetConfigDraft();
  } else {
    mode.value = "config";
    resetConfigDraft();
    sqlText.value = "";
  }
  dialog.show = true;
  bizDesignApi()
      .listImportTables()
      .then(res => (tables.value = res.data));
};

defineExpose({open});
</script>

<style lang="scss" scoped>
.dialog-alert {
  margin-bottom: 12px;
}

.define-mode {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 12px;

  .define-mode-label {
    font-size: 14px;
    color: var(--el-text-color-regular);
  }
}

.section-head {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin: 14px 0 8px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.branch-card {
  padding: 10px 12px;
  margin-bottom: 10px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;

  .branch-head {
    display: flex;
    gap: 12px;
    align-items: center;
    margin-bottom: 8px;
  }

  .branch-seq {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-regular);
  }

  .branch-sub {
    margin: 8px 0 6px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.empty-tip {
  padding: 8px 0;
  font-size: 12px;
  color: var(--el-color-warning);
}

.null-tip {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.preview-bar {
  display: flex;
  gap: 12px;
  margin-top: 14px;
}

.sql-textarea {
  margin-top: 10px;

  :deep(.el-textarea__inner) {
    font-family: Consolas, Monaco, monospace;
    font-size: 12px;
    line-height: 1.6;
  }
}

.sql-tip {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-placeholder);
}
</style>
