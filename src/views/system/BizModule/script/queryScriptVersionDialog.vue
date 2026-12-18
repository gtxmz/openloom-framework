<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="`版本历史：${scriptName}`"
    append-to-body
    destroy-on-close
    draggable
    width="min(960px, 96vw)"
  >
    <div class="version-body">
      <ProTable
        ref="proTableRef"
        :columns="columns"
        :page-size="10"
        :request-api="getVersionPageRequest"
        :show-search="false"
        :tool-button="['refresh']"
      />
    </div>
    <div class="version-footer-tip">回滚会把历史版本内容恢复为当前生效内容，绑定该脚本的查询方案立即生效。</div>

    <!-- 版本内容只读预览 -->
    <el-dialog
      v-model="previewVisible"
      :close-on-click-modal="false"
      :title="`脚本内容预览 v${previewVersion}`"
      append-to-body
      class="script-version-preview-dialog"
      destroy-on-close
      draggable
      width="min(1000px, 94vw)"
    >
      <div class="preview-body">
        <MonacoEditor v-if="previewContent" :minimap="false" disabled height="100%" language="java" :model-value="previewContent" />
        <el-empty v-else description="该版本未返回脚本内容" />
      </div>
    </el-dialog>
  </el-dialog>
</template>

<script lang="tsx" setup>
import { reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import { bizQueryScriptApi } from "@/api/modules/system/bizQueryScript";
import { compileStatusMeta } from "./queryScriptConst";

defineOptions({ name: "BizQueryScriptVersionDialog" });

const emits = defineEmits<{ (e: "onDataChange"): void }>();

const proTableRef = ref<ProTableInstance>();
const showDialog = ref(false);
const scriptId = ref("");
const scriptName = ref("");
// 列表行的当前生效版本，用于标记「当前生效」
const currentVersion = ref(0);

const previewVisible = ref(false);
const previewVersion = ref(0);
const previewContent = ref("");

const getVersionPageRequest = (params: { pageNum: number; pageSize: number }) =>
  bizQueryScriptApi().getPageVersions({
    scriptId: scriptId.value,
    pageNum: params.pageNum,
    pageSize: params.pageSize
  });

const columns = reactive<ColumnProps<QueryScriptVersion>[]>([
  {
    prop: "version",
    label: "版本",
    width: 100,
    render: scope => (
      <el-tag size="small" type={scope.row.version === currentVersion.value ? "success" : "info"}>
        v{scope.row.version}
      </el-tag>
    )
  },
  {
    prop: "compileStatus",
    label: "编译状态",
    minWidth: 130,
    render: scope => {
      const meta = compileStatusMeta(scope.row.compileStatus);
      const tag = (
        <el-tag size="small" type={meta.type}>
          {meta.label}
        </el-tag>
      );
      return scope.row.compileMsg ? (
        <el-tooltip content={scope.row.compileMsg} effect="dark" enterable={false} placement="top">
          {tag}
        </el-tooltip>
      ) : (
        tag
      );
    }
  },
  { prop: "publishTime", label: "发布时间", width: 170 },
  {
    prop: "publishByName",
    label: "发布人",
    width: 120,
    render: scope => <span>{scope.row.publishByName || scope.row.publishBy || "-"}</span>
  },
  {
    prop: "operation",
    label: "操作",
    width: 100,
    fixed: "right",
    render: scope => (
      <>
        <el-tooltip content="预览脚本内容" effect="dark" enterable={false} placement="top">
          <el-button class="minBtn" icon="View" link type="primary" onClick={() => openPreview(scope.row)} />
        </el-tooltip>
        {scope.row.version !== currentVersion.value && (
          <el-tooltip content="回滚到此版本" effect="dark" enterable={false} placement="top">
            <el-button class="minBtn" icon="RefreshLeft" link type="primary" onClick={() => rollbackTo(scope.row)} />
          </el-tooltip>
        )}
      </>
    )
  }
]);

const openPreview = (row: QueryScriptVersion) => {
  previewVersion.value = row.version;
  previewContent.value = row.content ?? "";
  previewVisible.value = true;
};

const rollbackTo = (row: QueryScriptVersion) => {
  ElMessageBox.confirm(
    `确定回滚到版本 v${row.version} 吗？回滚后该版本内容将成为当前生效内容。`,
    "回滚确认",
    { confirmButtonText: "回滚", cancelButtonText: "取消", type: "warning" }
  )
    .then(() => bizQueryScriptApi().rollback({ id: scriptId.value, version: row.version }))
    .then(() => {
      ElMessage.success(`已回滚到 v${row.version}`);
      emits("onDataChange");
      showDialog.value = false;
    })
    // 用户取消与接口失败都走这里：失败提示由全局拦截器统一弹出
    .catch(() => undefined);
};

/**
 * 打开版本历史
 *
 * @param row 脚本列表行（需要 id、name 与当前生效版本）
 */
const acceptParams = (row: QueryScriptVO) => {
  scriptId.value = row.id;
  scriptName.value = row.name;
  currentVersion.value = row.currentVersion ?? 0;
  showDialog.value = true;
  // destroy-on-close 下 ProTable 挂载后自动拉取，无需手动请求
};

defineExpose({ acceptParams });
</script>

<style lang="scss" scoped>
.version-body {
  height: 58vh;
  min-height: 320px;
  overflow: hidden;
}

.version-footer-tip {
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>

<style lang="scss">
.script-version-preview-dialog {
  .el-dialog__body {
    padding: 12px 16px;
  }

  .preview-body {
    height: 60vh;
    min-height: 300px;

    .editorContainer {
      height: 100% !important;
    }
  }
}
</style>
