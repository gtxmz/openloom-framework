<template>
  <el-dialog
    v-model="visible"
    :title="title"
    append-to-body
    width="900px"
    destroy-on-close
    draggable
    :close-on-click-modal="false"
  >
    <div class="version-header">
      <span
        >当前生效：<el-tag size="small" type="success">v{{ currentVersion }}</el-tag></span
      >
      <span
        >最新版本：<el-tag size="small" type="info">v{{ latestVersion }}</el-tag></span
      >
      <span v-if="draftUpdateTime" class="muted">草稿保存于 {{ draftUpdateTime }}</span>
      <span v-if="versionBehind" class="behind-hint">
        <el-icon><WarningFilled /></el-icon>
        当前生效版本不是最新版本
      </span>
    </div>
    <div class="version-table">
      <ProTable
        ref="tableRef"
        :columns="columns"
        :request-api="requestApi"
        :pagination="pagination"
        :page-size="pageSize"
        :show-search="false"
        :tool-button="false"
      />
    </div>
    <div v-if="footerTip" class="version-footer-tip">{{ footerTip }}</div>
  </el-dialog>
</template>

<script setup lang="tsx">
import { computed, h, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { WarningFilled } from "@element-plus/icons-vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";

defineOptions({ name: "VersionHistoryDialog" });

interface VersionRow {
  id?: string | number;
  version: number;
  createBy?: string | number;
  createByName?: string;
  createTime?: string;
  description?: string;
}

const props = withDefaults(
  defineProps<{
    /** 拉取版本分页数据（返回 VersionList 结构） */
    fetchVersions: (pageNum: number, pageSize: number) => Promise<any>;
    /** 恢复历史版本（不传则不显示恢复入口） */
    restore?: (version: number) => Promise<any>;
    /** 删除非生效版本（不传则不显示删除入口） */
    remove?: (version: number) => Promise<any>;
    /** 是否允许基于历史版本编辑（仅业务视图） */
    allowEdit?: boolean;
    /** 是否允许删除非生效版本 */
    allowDelete?: boolean;
    /** 是否允许版本对比（打开使用方自定义的对比弹窗） */
    allowDiff?: boolean;
    title?: string;
    /** 是否展示版本说明列（业务视图） */
    showDescription?: boolean;
    /** 恢复确认中「将恢复」的范围说明 */
    restoreScopeText?: string;
    /** 恢复确认中「不会改变」的范围说明 */
    keepScopeText?: string;
    /** 草稿保存时间提示（仅动态页面/动态接口） */
    draftUpdateTime?: string;
    /** 对话框底部说明 */
    footerTip?: string;
    pageSize?: number;
    /** 是否显示分页（任务版本最多 20 条，不分页） */
    pagination?: boolean;
  }>(),
  {
    allowEdit: false,
    allowDelete: false,
    allowDiff: false,
    title: "版本管理",
    showDescription: false,
    restoreScopeText: "",
    keepScopeText: "",
    draftUpdateTime: "",
    footerTip: "",
    pageSize: 10,
    pagination: true
  }
);

const emit = defineEmits<{
  (e: "edit", row: VersionRow): void;
  (e: "diff", row: VersionRow): void;
  (e: "changed"): void;
}>();

const visible = defineModel<boolean>({ default: false });

const tableRef = ref<ProTableInstance>();
const currentVersion = ref(0);
const latestVersion = ref(0);

const versionBehind = computed(() => currentVersion.value < latestVersion.value);
const actionWidth = computed(() => {
  let width = 90;
  if (props.allowDiff) width += 40;
  if (props.allowEdit) width += 30;
  if (props.remove && props.allowDelete) width += 50;
  return width;
});

/** ProTable 请求适配：版本接口返回 { currentVersion, latestVersion, list, total } */
const requestApi = async (params: any) => {
  const pageNum = Number(params?.pageNum ?? 1);
  const size = Number(params?.pageSize ?? props.pageSize);
  const res = await props.fetchVersions(pageNum, size);
  const data: VersionList<VersionRow> = res?.data ?? res;
  currentVersion.value = data?.currentVersion ?? 0;
  latestVersion.value = data?.latestVersion ?? 0;
  const list = data?.list ?? [];
  const total = Number(data?.total ?? 0);
  return { data: props.pagination ? { data: list, total } : list };
};

const columns = computed<ColumnProps<VersionRow>[]>(() => {
  const cols: ColumnProps<VersionRow>[] = [
    {
      prop: "version",
      label: "版本",
      minWidth: 90,
      render: scope => (
        <el-tag type={scope.row.version === currentVersion.value ? "success" : "info"} size="small">
          v{scope.row.version}
        </el-tag>
      )
    },
    {
      prop: "state",
      label: "状态",
      minWidth: 170,
      render: scope => (
        <>
          {scope.row.version === currentVersion.value && (
            <el-tag type="success" size="small">
              当前生效
            </el-tag>
          )}
          {scope.row.version === latestVersion.value && latestVersion.value !== currentVersion.value && (
            <el-tag type="info" size="small" class="state-tag">
              最新
            </el-tag>
          )}
          {scope.row.version !== currentVersion.value && scope.row.version !== latestVersion.value && (
            <el-tag size="small">历史</el-tag>
          )}
        </>
      )
    }
  ];
  if (props.showDescription) {
    cols.push({ prop: "description", label: "版本说明", minWidth: 160, showOverflowTooltip: true });
  }
  cols.push(
    { prop: "createTime", label: "发布时间", minWidth: 180 },
    {
      prop: "createByName",
      label: "发布人",
      minWidth: 110,
      render: scope => <span>{scope.row.createByName || scope.row.createBy || "-"}</span>
    },
    {
      prop: "operation",
      label: "操作",
      width: actionWidth.value,
      fixed: "right",
      render: scope => (
        <>
          {props.restore && scope.row.version !== currentVersion.value && (
            <el-tooltip enterable={false} content="恢复为当前生效版本" effect="dark" placement="top">
              <el-button class="minBtn" icon="RefreshLeft" link type="primary" onClick={() => restoreRow(scope.row)} />
            </el-tooltip>
          )}
          {props.allowEdit && (
            <el-tooltip enterable={false} content="基于该版本编辑（保存生成新版本）" effect="dark" placement="top">
              <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => emit("edit", scope.row)} />
            </el-tooltip>
          )}
          {props.allowDiff && (
            <el-tooltip enterable={false} content="对比该版本差异" effect="dark" placement="top">
              <el-button class="minBtn" icon="Switch" link type="primary" onClick={() => emit("diff", scope.row)} />
            </el-tooltip>
          )}
          {props.remove && props.allowDelete && scope.row.version !== currentVersion.value && (
            <el-tooltip enterable={false} content="删除该版本" effect="dark" placement="top">
              <el-button class="minBtn" icon="Delete" link type="danger" onClick={() => deleteRow(scope.row)} />
            </el-tooltip>
          )}
        </>
      )
    }
  );
  return cols;
});

const scopeMessage = (row: VersionRow) => {
  const lines = [`确定将版本 v${row.version} 恢复为当前生效版本吗？`];
  if (props.restoreScopeText) {
    lines.push("", "将恢复：", props.restoreScopeText);
  }
  if (props.keepScopeText) {
    lines.push("", "不会改变：", props.keepScopeText);
  }
  return lines;
};

const confirmMessage = (lines: string[]) =>
  h(
    "div",
    { style: "line-height: 1.9" },
    lines.map(text => h("div", { style: text ? "" : "height: 6px" }, text))
  );

const refresh = () => tableRef.value?.getTableList();

/** 删除后刷新；若当前页已空则回退一页 */
const refreshAfterDelete = () => {
  const table = tableRef.value as any;
  if (!table) return;
  const { pageNum = 1, pageSize = props.pageSize, total = 0 } = table.pageable ?? {};
  if (pageNum > 1 && (pageNum - 1) * pageSize >= total - 1) {
    table.handleCurrentChange?.(pageNum - 1);
  } else {
    table.getTableList();
  }
};

const restoreRow = (row: VersionRow) => {
  ElMessageBox.confirm(confirmMessage(scopeMessage(row)), "恢复确认", {
    confirmButtonText: "恢复",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      props.restore!(row.version).then(() => {
        ElMessage.success(`已恢复为 v${row.version}`);
        refresh();
        emit("changed");
      });
    })
    .catch(() => undefined);
};

const deleteRow = (row: VersionRow) => {
  ElMessageBox.confirm(
    confirmMessage([
      `确定删除版本 v${row.version} 吗？`,
      "删除后不可恢复；当前生效版本不可删除，版本号不会复用，后续发布继续递增。"
    ]),
    "删除确认",
    { confirmButtonText: "删除", cancelButtonText: "取消", type: "warning" }
  )
    .then(() => {
      props.remove!(row.version).then(() => {
        ElMessage.success(`已删除版本 v${row.version}`);
        refreshAfterDelete();
        emit("changed");
      });
    })
    .catch(() => undefined);
};

defineExpose({ refresh });
</script>

<style scoped lang="scss">
.version-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  .muted {
    color: var(--el-text-color-secondary);
  }
  .behind-hint {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--el-color-danger);
  }
}
.state-tag {
  margin-left: 4px;
}
.version-table {
  height: 380px;
}
.version-footer-tip {
  color: #909399;
  font-size: 12px;
  margin-top: 8px;
}
</style>
