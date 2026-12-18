<!-- 表结构同步：扫描平台受管表「实体定义 vs 数据库实际结构」的差异，勾选后确认执行 DDL -->
<template>
  <div class="schema-sync-page card">
    <el-tabs v-model="activeTab" class="schema-tabs" @tab-change="onTabChange">
      <el-tab-pane label="平台系统表" name="platform">
        <div class="panel">
          <div class="toolbar">
            <el-button v-auth="PERMS.SCHEMA_SYNC_SCAN" :loading="scanning" type="primary" @click="scan">
              <Icon v-show="!scanning" icon="ep:search" width="16" />
              扫描差异
            </el-button>
            <span v-if="result" class="scan-meta">
              上次扫描：{{ result.scannedAt }}，耗时 {{ result.costMs }} ms
            </span>
            <template v-if="result">
              <el-tag size="small" type="info">受管表 {{ result.tableCount }}</el-tag>
              <el-tag size="small" :type="result.diffTableCount ? 'warning' : 'success'">
                有差异表 {{ result.diffTableCount }}
              </el-tag>
              <el-tag size="small" :type="result.diffItemCount ? 'warning' : 'success'">
                差异项 {{ result.diffItemCount }}
              </el-tag>
              <el-tag v-if="result.destructiveItemCount" size="small" type="danger">
                破坏性 {{ result.destructiveItemCount }}
              </el-tag>
            </template>
            <div class="toolbar-right">
              <el-tooltip
                v-if="result"
                content="默认只列出存在结构差异的表；关闭后显示全部受管表，便于确认识别范围"
                placement="top"
                popper-class="schema-tip-popper"
              >
                <span class="filter-switch">
                  <span class="filter-label">只看差异</span>
                  <el-switch v-model="onlyDiff" />
                </span>
              </el-tooltip>
              <el-popover placement="bottom-end" :width="460" trigger="click" popper-class="schema-tip-popper">
                <template #reference>
                  <el-button link type="primary">
                    <Icon icon="ep:info-filled" width="16" />
                    检查维度
                  </el-button>
                </template>
                <div class="dimension-tip">
                  <div class="dimension-title">已覆盖</div>
                  <div>表是否存在；列是否存在、类型/长度/精度、可空性；库中多出的孤儿列；普通索引（缺失/定义不一致/配置外）；主键是否存在；表注释是否一致。</div>
                  <div class="dimension-title">不检测</div>
                  <div>列默认值、列注释、外键、唯一约束、检查约束、分区/字符集/排序规则、触发器与存储过程，以及库中多出的整张表。</div>
                  <div class="dimension-note">
                    低代码业务表请在「低代码业务表」页签跳转到对应数据模型处理，本页只扫描平台受管表。
                  </div>
                </div>
              </el-popover>
            </div>
          </div>

          <el-alert
            v-for="notice in dataSourceNotices"
            :key="notice"
            class="ds-notice"
            :closable="false"
            show-icon
            :title="notice"
            type="info"
          />

          <div v-if="!result && !scanning" class="table-wrap">
            <el-empty description="点击「扫描差异」核对实体定义与数据库实际结构" />
          </div>
          <div v-else class="table-wrap">
            <ProTable
              v-loading="scanning"
              class="schema-table"
              :columns="tableColumns"
              :data="displayRows"
              :pagination="false"
              :request-auto="false"
              :show-search="false"
              :tool-button="false"
              height="100%"
              row-key="_key"
              size="small"
              @row-dblclick="openDiff"
            >
              <template #table="{ row }">
                <span class="table-name">{{ row.table }}</span>
              </template>
              <template #entityName="{ row }">
                <el-tooltip :content="row.entityClass" placement="top" popper-class="schema-tip-popper">
                  <span>{{ row.entityName }}</span>
                </el-tooltip>
              </template>
              <template #status="{ row }">
                <el-tag v-if="!row.tableExists" size="small" type="danger">表不存在</el-tag>
                <el-tag v-else-if="row.diffCount > 0" size="small" type="warning">需同步</el-tag>
                <el-tag v-else size="small" type="success">结构一致</el-tag>
              </template>
              <template #diffCount="{ row }">
                <span v-if="row.diffCount > 0">{{ row.diffCount }} 项</span>
                <span v-else class="text-secondary">—</span>
                <el-tag v-if="row.destructiveCount > 0" class="destructive-tag" size="small" type="danger">
                  破坏性 {{ row.destructiveCount }}
                </el-tag>
              </template>
              <template #operation="{ row }">
                <el-button :disabled="row.diffCount === 0" link type="primary" @click="openDiff(row as SchemaTableRow)">
                  查看差异
                </el-button>
              </template>
              <template #empty>
                <el-empty
                  :description="onlyDiff ? '当前没有结构差异，可关闭「只看差异」查看全部受管表' : '没有受管表'"
                  :image-size="80"
                />
              </template>
            </ProTable>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="低代码业务表" lazy name="bizModel">
        <div class="panel">
          <div class="toolbar">
            <el-button :loading="bizLoading" type="primary" @click="loadBizModels">
              <Icon v-show="!bizLoading" icon="ep:refresh" width="16" />
              刷新状态
            </el-button>
            <span class="scan-meta">
              低代码业务表的结构修复在对应数据模型页处理（数据模型 → 结构差异 → 同步到数据库）
            </span>
          </div>
          <div class="table-wrap">
            <ProTable
              v-loading="bizLoading"
              class="schema-table"
              :columns="bizColumns"
              :data="bizModels"
              :pagination="false"
              :request-auto="false"
              :show-search="false"
              :tool-button="false"
              height="100%"
              row-key="modelId"
              size="small"
            >
              <template #sourceType="{ row }">
                <el-tag v-if="row.sysTable" size="small" type="info">平台只读表</el-tag>
                <el-tag v-else-if="row.sourceType === 'dbView'" size="small" type="warning">数据库视图</el-tag>
                <el-tag v-else size="small">物理表</el-tag>
              </template>
              <template #needSync="{ row }">
                <el-tag :type="row.needSync ? 'warning' : 'success'" size="small">
                  {{ row.needSync ? "需同步" : "已同步" }}
                </el-tag>
              </template>
              <template #operation="{ row }">
                <el-button link type="primary" @click="openModel(row as SchemaBizModelDiff)">前往数据模型</el-button>
              </template>
            </ProTable>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <TableDiffDrawer ref="diffDrawerRef" @executed="scan" />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { Icon } from "@iconify/vue/dist/offline";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps } from "@/components/ProTable/interface";
import { schemaSyncApi } from "@/api/modules/system/schemaSync";
import { PERMS } from "@/utils/perms";
import TableDiffDrawer from "./TableDiffDrawer.vue";

/** 表格展示行：ProTable 的 rowKey 需要稳定唯一键，数据源 + 表名组合唯一 */
type SchemaTableRowView = SchemaTableRow & { _key: string };

const router = useRouter();
const diffDrawerRef = ref<InstanceType<typeof TableDiffDrawer>>();
const activeTab = ref("platform");
const scanning = ref(false);
const result = ref<SchemaScanResult | null>(null);
const bizLoading = ref(false);
const bizLoaded = ref(false);
const bizModels = ref<SchemaBizModelDiff[]>([]);

/** 平台表按数据源摊平为一张表，同时补入数据源展示名与行唯一键 */
const tableRows = computed<SchemaTableRowView[]>(() => {
  if (!result.value) return [];
  return result.value.dataSources.flatMap(ds =>
    ds.tables.map(table => ({ ...table, dsLabel: ds.dsLabel, _key: `${ds.dsName}|${table.table}` }))
  );
});

/** 只看有差异的表（默认开启：受管表里多数结构一致，全量列表反而淹没有效信息） */
const onlyDiff = ref(true);

const displayRows = computed<SchemaTableRowView[]>(() =>
  onlyDiff.value ? tableRows.value.filter(row => row.diffCount > 0) : tableRows.value
);

/** 数据源级说明（日志表与主库同库、日志数据源未就绪等） */
const dataSourceNotices = computed<string[]>(() => {
  if (!result.value) return [];
  return result.value.dataSources.filter(ds => ds.notice).map(ds => `${ds.dsLabel}：${ds.notice}`);
});

/** 扫描全部受管平台表（只读；串行扫描，界面 loading 覆盖整个请求） */
const scan = async () => {
  scanning.value = true;
  try {
    const { data } = await schemaSyncApi().scan();
    result.value = data ?? null;
  } finally {
    scanning.value = false;
  }
};

/** 低代码数据模型清单与同步状态（首次进入页签才请求） */
const loadBizModels = async () => {
  bizLoading.value = true;
  try {
    const { data } = await schemaSyncApi().bizModels();
    bizModels.value = data ?? [];
    bizLoaded.value = true;
  } finally {
    bizLoading.value = false;
  }
};

const onTabChange = (name: string | number) => {
  if (name === "bizModel" && !bizLoaded.value && !bizLoading.value) loadBizModels();
};

const openDiff = (row: SchemaTableRow) => {
  if (!row.diffCount) return;
  diffDrawerRef.value?.open(row);
};

/** 跳转数据模型设计页（路由 /bizModel/design/:id 的参数是业务ID） */
const openModel = (row: SchemaBizModelDiff) => {
  if (!row.businessId) return;
  router.push(`/bizModel/design/${row.businessId}`);
};

/** 平台受管表：表格列口径与原 el-table 保持一致（左对齐，自定义单元格走模板插槽） */
const tableColumns: ColumnProps<SchemaTableRowView>[] = [
  { prop: "table", label: "表名", minWidth: 200, align: "left" },
  { prop: "entityName", label: "实体", minWidth: 170, align: "left" },
  { prop: "dsLabel", label: "数据源", minWidth: 150, align: "left" },
  { prop: "status", label: "状态", width: 120, align: "left" },
  { prop: "diffCount", label: "差异", width: 140, align: "left" },
  { prop: "operation", label: "操作", width: 110, align: "left", fixed: "right" }
];

/** 低代码业务表：模型清单与同步状态 */
const bizColumns: ColumnProps<SchemaBizModelDiff>[] = [
  { prop: "name", label: "模型名称", minWidth: 200, align: "left" },
  { prop: "code", label: "表名/编码", minWidth: 200, align: "left" },
  { prop: "sourceType", label: "类型", width: 130, align: "left" },
  { prop: "needSync", label: "同步状态", width: 120, align: "left" },
  { prop: "operation", label: "操作", width: 140, align: "left", fixed: "right" }
];
</script>

<style lang="scss" scoped>
.schema-sync-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 420px;
  overflow: hidden;
}

.schema-tabs {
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
  }

  :deep(.el-tab-pane) {
    height: 100%;
  }
}

/* 页签内容撑满：工具栏固定，表格内部滚动 */
.panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
}

.toolbar {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

/* 表格占满剩余高度并在内部滚动（父级高度链必须完整，否则 height:100% 不生效） */
.table-wrap {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

/* ProTable 作为纯表格容器：去掉内层卡片外框与空工具栏留白，与外层 card 不重复 */
.schema-table {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  :deep(.card.table-main) {
    flex: 1;
    min-height: 0;
    padding: 0;
    background-color: transparent;
    border: none;
    border-radius: 0;
    box-shadow: none;
  }

  :deep(.table-header) {
    display: none;
  }
}

.toolbar-right {
  display: flex;
  gap: 14px;
  align-items: center;
  margin-left: auto;
}

.filter-switch {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  cursor: pointer;
}

.filter-label {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.scan-meta {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.ds-notice {
  flex: none;
}

.table-name {
  font-family: Consolas, Monaco, monospace;
}

.text-secondary {
  color: var(--el-text-color-secondary);
}

.destructive-tag {
  margin-left: 6px;
}

.dimension-tip {
  font-size: 13px;
  line-height: 20px;
  color: var(--el-text-color-regular);

  .dimension-title {
    margin: 6px 0 2px;
    font-weight: 600;
  }

  .dimension-note {
    margin-top: 8px;
    color: var(--el-text-color-secondary);
  }
}
</style>
