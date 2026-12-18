<template>
  <div class="design-view">
    <!-- 上部：基础视图列表（点击行选中，下方加载其派生视图） -->
    <div class="view-section base-section">
      <ProTable
        ref="baseTableRef"
        :columns="baseColumns"
        :pagination="false"
        :request-api="baseRequestApi"
        :show-search="false"
        :tool-button="['refresh']"
        highlight-current-row
        :current-row-key="selectedBase?.id"
        @row-click="onBaseRowClick"
        @row-dblclick="onViewDblClick"
      >
        <template #tableHeader>
          <span class="section-label">基础视图</span>
          <el-button v-if="!viewOnly" type="primary" circle plain @click="openCreateDialog('base')">
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </template>
      </ProTable>
    </div>

    <!-- 下部：派生视图列表（展示所选基础视图的派生视图，未选择时为空） -->
    <div class="view-section derived-section">
      <ProTable
        v-if="selectedBase"
        :key="selectedBase.id"
        ref="derivedTableRef"
        :columns="derivedColumns"
        :pagination="false"
        :request-api="derivedRequestApi"
        :show-search="false"
        :tool-button="['refresh']"
        @row-dblclick="onViewDblClick"
      >
        <template #tableHeader>
          <span class="section-label">派生视图（基于：{{ selectedBase.name }}）</span>
          <el-button v-if="!viewOnly" type="primary" circle plain @click="openCreateDialog('derived')">
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </template>
      </ProTable>
      <div v-else class="derived-empty card">
        <el-empty description="请在上方选择一个基础视图，查看其派生视图" :image-size="80" />
      </div>
    </div>

    <!-- 视图设计器（全屏对话框） -->
    <el-dialog
      v-model="designerVisible"
      class="designer-fullscreen-dialog"
      append-to-body
      fullscreen
      destroy-on-close
      :close-on-click-modal="false"
      :before-close="onDesignerClose"
    >
      <template #header>
        <span class="designer-dialog-title">设计视图：{{ designerTitle }}</span>
      </template>
      <div v-if="designerTarget" class="designer-alerts">
        <el-alert
          v-if="editingHistoryVersion"
          type="warning"
          :closable="false"
          show-icon
          :title="`基于历史版本 v${editVersionTarget!.version} 编辑，保存将生成新版本；当前生效 v${designerTarget.version ?? 0} 不变`"
        />
        <el-alert
          v-else-if="designerBehind"
          type="error"
          :closable="false"
          show-icon
          :title="`当前生效 v${designerTarget.version ?? 0} 不是最新版本（最新 v${designerTarget.latestVersion ?? 0}）`"
          description="工作流引用的是具体版本；如引用的不是当前生效版本，修改当前生效内容不会影响该工作流。"
        />
      </div>
      <div class="designer-body">
        <Designer
          v-if="designerVisible"
          ref="designerRef"
          :platform="designerPlatform"
          :schema="currentSchema"
          :data-model="designerDataModel"
          field-source-mode="modelOnly"
          :showFullScreen="false"
          :saving="saving"
          @save="onDesignerSave"
        >
          <template #title>
            <el-tooltip
              :enterable="false"
              content="通过对话分析与修改表单结构；校验通过后可一键应用到画布（应用后需自行保存）"
              effect="dark"
              placement="top"
              popper-class="ai-entry-tooltip"
            >
              <el-button size="small" :disabled="!designerTarget" @click="aiPanelVisible = true">
                <Icon icon="ep:magic-stick" width="15" />
                <span class="ai-entry-text">AI 生成</span>
              </el-button>
            </el-tooltip>
          </template>
        </Designer>
      </div>
    </el-dialog>

    <!-- 新增/编辑视图对话框 -->
    <el-dialog
      v-model="formVisible"
      :title="formTitle"
      append-to-body
      width="560px"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="视图名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入视图名称" />
        </el-form-item>
        <el-form-item label="视图编码" prop="code">
          <el-input v-model="form.code" placeholder="请输入视图编码" />
        </el-form-item>
        <el-form-item label="视图类型" prop="type">
          <!-- 视图类型创建后不可修改（基础/普通不可互转，平台不可切换）；派生视图类型由所选基础视图决定 -->
          <el-select
            v-model="form.type"
            :disabled="formMode === 'edit' || formScope === 'derived'"
            placeholder="请选择视图类型"
            style="width: 100%"
            @change="onTypeChange"
          >
            <el-option v-for="item in visibleTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
          <div v-if="formScope === 'derived'" class="type-tip">派生视图类型由所选基础视图决定</div>
        </el-form-item>
        <el-form-item v-if="isNormalView" label="基础视图" prop="baseViewId">
          <el-select v-model="form.baseViewId" placeholder="请选择基础视图" style="width: 100%" @change="onBaseViewChange">
            <el-option v-for="item in baseViewOptions" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="请输入描述" />
        </el-form-item>
        <el-form-item label="是否启用" prop="enable">
          <el-switch v-model="form.enable" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSaving" @click="saveView">确定</el-button>
      </template>
    </el-dialog>

    <!-- 视图预览对话框（合并后的只读渲染） -->
    <el-dialog
      v-model="previewVisible"
      :title="`预览视图：${previewTitle}`"
      append-to-body
      width="70%"
      top="5vh"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
    >
      <div class="preview-body">
        <ViewPreview v-if="previewVisible && previewSchema" :schema="previewSchema" />
      </div>
    </el-dialog>

    <!-- 版本管理对话框（查看 / 恢复 / 删除 / 基于历史版本编辑） -->
    <VersionHistoryDialog
      v-model="versionDialogVisible"
      title="视图版本"
      :fetch-versions="fetchViewVersions"
      :restore="restoreViewVersion"
      :remove="deleteViewVersion"
      :allow-edit="!viewOnly"
      allow-delete
      show-description
      restore-scope-text="该版本的视图设计内容（基础视图 Schema / 普通视图覆盖配置）将写回主表并成为当前生效版本"
      keep-scope-text="不新增版本号（当前生效版本直接切到目标版本）；其他版本内容与版本说明、maxVersion 均不变"
      footer-tip="恢复会重放完整校验（基础视图存在、子表整表绑定、引用完整性），校验失败则阻止；被流程 / 动态页面 / 业务视图引用的版本不可删除。"
      @edit="onVersionEdit"
      @changed="refreshTables"
    />

    <!-- 覆盖配置对话框（普通视图 overrides 差异汇总） -->
    <el-dialog
      v-model="overrideVisible"
      :title="`覆盖配置：${overrideViewName}`"
      append-to-body
      width="640px"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
    >
      <div v-if="overrideSummary.length" class="override-summary">
        <div v-for="(group, idx) in overrideSummary" :key="idx" class="override-group">
          <div class="override-group-title">{{ group.title }}</div>
          <ul class="override-group-list">
            <li v-for="(item, i) in group.items" :key="i">{{ item }}</li>
          </ul>
        </div>
      </div>
      <el-empty v-else description="当前视图无任何覆盖配置（与基础视图完全一致）" :image-size="80" />
      <template #footer>
        <el-button @click="overrideVisible = false">关闭</el-button>
        <el-button v-if="!viewOnly" type="danger" :disabled="!overrideSummary.length" @click="clearOverrides">清空覆盖</el-button>
      </template>
    </el-dialog>

    <!-- AI 表单生成面板（业务表单场景，作用于当前设计视图） -->
    <AiDevPanel
      ref="aiPanelRef"
      v-model:visible="aiPanelVisible"
      :key="FORM_PAGE_SCENE_KEY"
      :scene-key="FORM_PAGE_SCENE_KEY"
      biz-type="bizView"
      :biz-id="designerTarget?.id ?? ''"
      :title="designerTitle || '业务表单'"
      :params="aiSceneParams"
      apply-target="画布"
      @apply="applyAiChanges"
    />
  </div>
</template>

<script lang="tsx" setup>
import { computed, reactive, ref, h, nextTick } from "vue";
import { CirclePlus } from "@element-plus/icons-vue";
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import Designer from "@/components/designer/index.vue";
import { type DesignerPlatform, PageSchema } from "@/components/designer/types";
import type { DataModel } from "@/components/WorkflowEditor/types";
import { REF_ATTR_SEPARATOR } from "@/components/WorkflowEditor/types";
import {
  applyViewOverrides,
  extractViewOverrides,
  detectOverrideConflicts,
  type BizViewOverrides
} from "@/components/designer/utils/viewOverride";
import { collectFieldSourceIssues, formatFieldSourceIssues } from "@/components/designer/utils/fieldSourceValidation";
import ViewPreview from "./ViewPreview.vue";
import VersionHistoryDialog from "@/components/VersionHistoryDialog/index.vue";
import VersionStatusTag from "@/components/VersionStatusTag/index.vue";
import { bizDesignApi } from "@/api/modules/system/bizDesign";
import { collectReadTimeCalcFieldUsages, isReadTimeCalcField } from "@/utils/bizCalcConfig";
import { deepClone } from "@/utils/dataUtil";
import { Icon } from "@iconify/vue/offline";
import AiDevPanel from "@/ai/ui/AiDevPanel.vue";
import type { FormPageSnapshot } from "@/ai/scenes/formPage/workspace";
// 副作用导入：向 AI 内核注册表单页场景
import "@/ai/scenes";

defineOptions({ name: "BizDesignView" });

/** AI 场景键（须与后端 sys_ai_scene.sceneKey 一致） */
const FORM_PAGE_SCENE_KEY = "formPage";

const props = defineProps<{ businessId: string; moduleSystem?: boolean }>();

// 系统模块内视图只读：新增/编辑/设计/清空覆盖入口隐藏，预览/版本管理/覆盖配置汇总保留查看
const viewOnly = computed(() => props.moduleSystem === true);

const baseTableRef = ref<ProTableInstance>();
const derivedTableRef = ref<ProTableInstance>();
/** 当前选中的基础视图（上部列表点击行），下部列表展示其派生视图 */
const selectedBase = ref<BizView>();
/** 正在删除的视图ID（按钮 loading） */
const deletingViewId = ref("");
const designerVisible = ref(false);
const saving = ref(false);
const currentSchema = ref<PageSchema>();
/** 设计器保存目标（普通视图 → 自身[写 overrides]；基础视图 → 自身[写 schema]） */
const designerTarget = ref<BizView>();
/** 设计器标题 */
const designerTitle = ref("");
/** 是否为覆盖模式（普通视图编辑） */
const overrideMode = ref(false);
/** 覆盖模式下用于 diff 的基础 schema 快照 */
const baseSchemaForDiff = ref<PageSchema>();
/** 打开设计器时加载的 pageName（用于判断设计器内是否修改了页面名称） */
const loadedPageName = ref("");
/** 历史版本编辑目标（非空时设计器载入的是历史版本内容，保存只允许生成新版本） */
const editVersionTarget = ref<{ viewId: string; version: number }>();

/** 是否处于历史版本编辑模式（载入版本 != 当前生效版本） */
const editingHistoryVersion = computed(
  () => !!editVersionTarget.value && editVersionTarget.value.version !== (designerTarget.value?.version ?? 0)
);
/** 当前编辑视图的生效版本是否落后于最新版本 */
const designerBehind = computed(
  () => !!designerTarget.value && (designerTarget.value.version ?? 0) < (designerTarget.value.latestVersion ?? 0)
);

// 当前业务全部视图（用于查找基础视图名称及 schema 继承）
const allViewList = ref<BizView[]>([]);
/** 设计器数据模型（打开设计器时加载当前业务的模型字段） */
const designerDataModel = ref<DataModel[]>([]);
/** 读时计算（C3）字段键集合：字段候选已排除，打开旧视图时据此提示历史引用 */
const readTimeCalcFieldKeys = ref<Set<string>>(new Set());
// 设计器组件实例（用于关闭前检查未保存状态）
const designerRef = ref<InstanceType<typeof Designer>>();
const aiPanelRef = ref<InstanceType<typeof AiDevPanel>>();
const aiPanelVisible = ref(false);
/** AI 工作副本：每次改动都会刷新，用户点「应用」时才回灌画布 */
const aiSnapshot = ref<FormPageSnapshot | null>(null);

/** AI 场景参数：读取实时画布 Schema 与模型字段，接收改动后的工作副本，校验条目可定位到画布节点 */
const aiSceneParams = computed(() => ({
  getSchema: () => designerRef.value?.getSchema() ?? currentSchema.value,
  getPlatform: () => designerPlatform.value,
  getBusinessId: () => props.businessId,
  getDataModel: () => designerDataModel.value,
  onSnapshot: (snapshot: FormPageSnapshot) => {
    aiSnapshot.value = snapshot;
  },
  onLocate: (componentId: string) => {
    designerRef.value?.locateComponent(componentId);
  }
}));

/** 应用 AI 改动：回灌画布后自动走保存流程（保存方式仍由用户选择）；保存失败回滚到应用前内容 */
const applyAiChanges = async (done?: (ok: boolean) => void) => {
  const snapshot = aiSnapshot.value;
  if (!snapshot) {
    done?.(false);
    return;
  }
  const prevSchema = currentSchema.value ? deepClone(currentSchema.value) : undefined;
  const appliedSchema = deepClone(snapshot.schema);
  currentSchema.value = appliedSchema;
  await nextTick();
  // schema 导入会自动清掉 dirty，AI 回灌后重新标记为未保存
  designerRef.value?.markDirty();
  const outcome = await runSaveFlow(appliedSchema, true);
  if (outcome === "failed") {
    if (prevSchema) {
      currentSchema.value = prevSchema;
      await nextTick();
    }
    ElMessage.error("保存失败，已回滚到应用前内容");
    done?.(false);
    return;
  }
  if (outcome === "cancelled") {
    ElMessage.info("已应用到画布但未保存，可点击设计器「保存」再存");
    done?.(true);
    return;
  }
  if (outcome === "invalid") {
    ElMessage.warning("已应用到画布，但字段校验未通过，请修正后再保存");
    done?.(true);
    return;
  }
  // 保存成功：AI 内容已落库，清除未保存标记并保持设计器打开
  designerRef.value?.clearDirty();
  aiSnapshot.value = null;
  done?.(true);
};

// 视图类型 → 设计器平台：去掉 base_ 前缀即 pc/mobile/all
const viewTypeToPlatform = (type: BizViewType): DesignerPlatform => type.replace("base_", "") as DesignerPlatform;
/** 是否基础视图（base_*） */
const isBaseType = (type: BizViewType) => type.startsWith("base_");
/** 是否普通（派生）视图（pc/mobile/all） */
const isNormalType = (type: BizViewType) => !isBaseType(type);

/** 设计器平台：由当前设计视图的类型推导 */
const designerPlatform = computed<DesignerPlatform>(() =>
  designerTarget.value ? viewTypeToPlatform(designerTarget.value.type) : "pc"
);

// 视图类型展示配置
const viewTypeMap: Record<BizViewType, { label: string; tag: string }> = {
  base_pc: { label: "基础视图-PC", tag: "warning" },
  base_mobile: { label: "基础视图-移动端", tag: "info" },
  base_all: { label: "基础视图-双平台", tag: "primary" },
  pc: { label: "PC端", tag: "primary" },
  mobile: { label: "移动端", tag: "success" },
  all: { label: "双平台", tag: "warning" }
};

/** 通用列渲染（上下两表共用） */
const renderViewType = (scope: { row: BizView }) => {
  const config = viewTypeMap[scope.row.type];
  return <el-tag type={config?.tag ?? "info"}>{config?.label ?? scope.row.type}</el-tag>;
};
const renderEnable = (scope: { row: BizView }) => (
  <el-tag type={scope.row.enable ? "success" : "danger"}>{scope.row.enable ? "启用" : "禁用"}</el-tag>
);

// 上部：基础视图表格列配置
const baseColumns = reactive<ColumnProps<BizView>[]>([
  { prop: "name", label: "视图名称", minWidth: 140 },
  { prop: "code", label: "视图编码", minWidth: 140 },
  { prop: "type", label: "视图类型", width: 150, render: renderViewType },
  {
    prop: "version",
    label: "版本",
    width: 170,
    render: scope => <VersionStatusTag version={scope.row.version} latestVersion={scope.row.latestVersion} />
  },
  { prop: "description", label: "描述", minWidth: 150, showOverflowTooltip: true },
  { prop: "enable", label: "状态", width: 90, render: renderEnable },
  {
    prop: "operation",
    label: "操作",
    width: 170,
    fixed: "right",
    render: scope => {
      // 系统模块内仅保留预览/版本管理（纯查看），编辑/设计入口隐藏
      if (viewOnly.value) {
        return (
          <>
            <el-tooltip enterable={false} content="预览" effect="dark" placement="top">
              <el-button class="minBtn" icon="View" link type="info" onClick={() => openPreview(scope.row)} />
            </el-tooltip>
            <el-tooltip enterable={false} content="版本管理" effect="dark" placement="top">
              <el-button class="minBtn" icon="Files" link type="primary" onClick={() => openVersionDialog(scope.row)} />
            </el-tooltip>
          </>
        );
      }
      return (
        <>
          <el-tooltip enterable={false} content="预览" effect="dark" placement="top">
            <el-button class="minBtn" icon="View" link type="info" onClick={() => openPreview(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="版本管理" effect="dark" placement="top">
            <el-button class="minBtn" icon="Files" link type="primary" onClick={() => openVersionDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="编辑" effect="dark" placement="top">
            <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => openEditDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="设计" effect="dark" placement="top">
            <el-button class="minBtn" icon="MagicStick" link type="warning" onClick={() => onViewDblClick(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="删除视图" effect="dark" placement="top">
            <el-button
              loading={deletingViewId.value === scope.row.id}
              class="minBtn"
              icon="Delete"
              link
              type="danger"
              onClick={() => removeView(scope.row)}
            />
          </el-tooltip>
        </>
      );
    }
  }
]);

// 下部：派生视图表格列配置
const derivedColumns = reactive<ColumnProps<BizView>[]>([
  { prop: "name", label: "视图名称", minWidth: 140 },
  { prop: "code", label: "视图编码", minWidth: 140 },
  { prop: "type", label: "视图类型", width: 150, render: renderViewType },
  {
    prop: "version",
    label: "版本",
    width: 170,
    render: scope => <VersionStatusTag version={scope.row.version} latestVersion={scope.row.latestVersion} />
  },
  { prop: "description", label: "描述", minWidth: 150, showOverflowTooltip: true },
  { prop: "enable", label: "状态", width: 90, render: renderEnable },
  {
    prop: "operation",
    label: "操作",
    width: 200,
    fixed: "right",
    render: scope => {
      // 系统模块内保留预览/版本管理/覆盖配置（纯查看），编辑/设计/清空覆盖入口隐藏
      if (viewOnly.value) {
        return (
          <>
            <el-tooltip enterable={false} content="预览" effect="dark" placement="top">
              <el-button class="minBtn" icon="View" link type="info" onClick={() => openPreview(scope.row)} />
            </el-tooltip>
            <el-tooltip enterable={false} content="版本管理" effect="dark" placement="top">
              <el-button class="minBtn" icon="Files" link type="primary" onClick={() => openVersionDialog(scope.row)} />
            </el-tooltip>
            <el-tooltip enterable={false} content="覆盖配置" effect="dark" placement="top">
              <el-button class="minBtn" icon="Setting" link type="primary" onClick={() => openOverrideDialog(scope.row)} />
            </el-tooltip>
          </>
        );
      }
      return (
        <>
          <el-tooltip enterable={false} content="预览" effect="dark" placement="top">
            <el-button class="minBtn" icon="View" link type="info" onClick={() => openPreview(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="版本管理" effect="dark" placement="top">
            <el-button class="minBtn" icon="Files" link type="primary" onClick={() => openVersionDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="覆盖配置" effect="dark" placement="top">
            <el-button class="minBtn" icon="Setting" link type="primary" onClick={() => openOverrideDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="编辑" effect="dark" placement="top">
            <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => openEditDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="设计" effect="dark" placement="top">
            <el-button class="minBtn" icon="MagicStick" link type="warning" onClick={() => onViewDblClick(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="删除视图" effect="dark" placement="top">
            <el-button
              loading={deletingViewId.value === scope.row.id}
              class="minBtn"
              icon="Delete"
              link
              type="danger"
              onClick={() => removeView(scope.row)}
            />
          </el-tooltip>
        </>
      );
    }
  }
]);

// 上部：基础视图列表（同时缓存全部视图，供基础视图查找及 schema 继承）
const baseRequestApi = () =>
  bizDesignApi()
    .getViewList(props.businessId)
    .then(res => {
      allViewList.value = res.data ?? [];
      // 保持选中的基础视图与最新数据同步（如重命名后）
      if (selectedBase.value) {
        const selectedId = selectedBase.value.id;
        selectedBase.value = allViewList.value.find(v => v.id === selectedId);
      }
      return { ...res, data: allViewList.value.filter(v => isBaseType(v.type)) };
    });

// 下部：当前选中基础视图的派生视图列表
const derivedRequestApi = () => bizDesignApi().getDerivedViewList(props.businessId, selectedBase.value?.id ?? "");

/** 点击上方行选中基础视图，下方表格通过 :key 自动重建并重新加载 */
const onBaseRowClick = (row: BizView) => {
  if (selectedBase.value?.id === row.id) return;
  selectedBase.value = row;
};

/** 刷新上下两个表格（未选中基础视图时派生表会被 v-if 卸载，不再对旧实例发请求） */
const refreshTables = () => {
  baseTableRef.value?.getTableList();
  if (selectedBase.value) derivedTableRef.value?.getTableList();
};

/** 删除视图（含全部历史版本；被其它配置引用时后端拒绝并列出引用方） */
const removeView = (row: BizView) => {
  ElMessageBox.confirm(`确定删除视图【${row.name}】？删除后不可恢复。`, "删除视图", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      deletingViewId.value = row.id;
      bizDesignApi()
        .deleteView(row.id)
        .then(() => {
          ElMessage.success("删除成功！");
          // 被删的是当前选中的基础视图时清空选中与设计器，避免下方列表继续按已删视图查询
          if (selectedBase.value?.id === row.id) {
            selectedBase.value = undefined;
          }
          refreshTables();
        })
        .finally(() => (deletingViewId.value = ""));
    })
    .catch(() => {});
};

// ===================== 设计器（双击打开） =====================

/** 将模型字段列表转换为设计器 DataModel 结构（OBJECT 类型加载引用模型的字段作为子节点，仅展开一层） */
const convertFieldsToDataModel = async (
  fields: BizDataModelField[],
  visited: Set<string>,
  parentKey?: string,
  readTimeKeys?: Set<string>
): Promise<DataModel[]> => {
  const result: DataModel[] = [];
  for (const field of fields) {
    // 隐藏字段仅设计态配置界面不可见：设计器物料树里不出现（历史引用与运行态不受影响）
    if (field.hidden) continue;
    // 读时计算字段不落库，不能参与过滤/排序/导出/条件判定：设计器字段候选统一排除，历史引用由打开时的提示兜底
    if (isReadTimeCalcField(field)) {
      readTimeKeys?.add(field.fieldKey);
      continue;
    }
    const node: DataModel = {
      id: field.id ?? `virtual_${field.fieldKey}`,
      // 引用模型字段绑定合成键 <OBJECT字段fieldKey>$<引用字段fieldKey>：运行态按该键读取回填的引用行属性（裸字段名取不到值，与主表列重名时还会串值）
      fieldKey: parentKey ? `${parentKey}${REF_ATTR_SEPARATOR}${field.fieldKey}` : field.fieldKey,
      label: field.name,
      type: field.type,
      ...(parentKey ? { refAttr: true } : {})
    };
    // 引用模型的字段不再展开其自身的 OBJECT 引用（运行态只回填一层，深层属性无值）；子表路径不带 parentKey，整表绑定语义不变
    if (!parentKey && field.type === "OBJECT" && field.objectSource === "other_module" && field.refModelId && !visited.has(field.refModelId)) {
      visited.add(field.refModelId);
      const res = await bizDesignApi().getModelFieldList({ modelId: field.refModelId });
      node.children = await convertFieldsToDataModel(res.data ?? [], visited, field.fieldKey, readTimeKeys);
    }
    result.push(node);
  }
  return result;
};

/** 加载当前业务的数据模型（主表字段 + 子表作为 OBJECT 节点嵌套） */
const loadDesignerDataModel = async () => {
  const res = await bizDesignApi().getDataModelList(props.businessId);
  const models = res.data ?? [];
  const mainModel = models.find(m => m.modelType === "main");
  if (!mainModel) {
    designerDataModel.value = [];
    readTimeCalcFieldKeys.value = new Set();
    return;
  }
  const visited = new Set<string>([mainModel.id]);
  const readTimeKeys = new Set<string>();
  // 表单场景接口：主模型追加流程标题虚拟内置字段（可拖入表单绑定发起标题，值不落表）
  const fieldRes = await bizDesignApi().getModelFieldListForForm({ modelId: mainModel.id });
  const mainFields = await convertFieldsToDataModel(fieldRes.data ?? [], visited, undefined, readTimeKeys);
  // 子表模型的字段作为 OBJECT 类型节点追加；标记 subTable/relation 供设计器按组件绑定规则放行整表绑定（fieldKey 用子模型 code，与运行时提交数据的键一致）
  const subModels = models.filter(m => m.modelType === "sub");
  for (const sub of subModels) {
    visited.add(sub.id);
    const subFieldRes = await bizDesignApi().getModelFieldList({ modelId: sub.id });
    mainFields.push({
      id: sub.id,
      fieldKey: sub.code,
      label: sub.name,
      type: "OBJECT",
      subTable: true,
      relation: sub.relation,
      children: await convertFieldsToDataModel(subFieldRes.data ?? [], visited, undefined, readTimeKeys)
    });
  }
  designerDataModel.value = mainFields;
  readTimeCalcFieldKeys.value = readTimeKeys;
};

/**
 * 旧视图引用读时计算字段的提示（非阻断）：
 * 列配置/查询字段/导出列的候选已排除 C3，但已保存的引用不静默删除，打开设计器时列出让配置者处理。
 */
const promptReadTimeCalcLegacy = (schema: PageSchema) => {
  const keys = readTimeCalcFieldKeys.value;
  if (!keys.size) return;
  const usages = collectReadTimeCalcFieldUsages(schema.components ?? [], key => keys.has(key));
  if (!usages.length) return;
  const lines = usages.map(usage => `${usage.label}：${usage.fields.join("、")}`);
  ElMessageBox.alert(
    `当前视图仍有配置引用了读时计算字段（不落库、仅展示，不能参与筛选/排序/导出），请改为落库计算字段或普通字段：\n${lines.join(
      "\n"
    )}`,
    "读时计算字段引用提示",
    { confirmButtonText: "知道了", type: "warning", customStyle: { whiteSpace: "pre-wrap" } }
  );
};

/** 解析视图的 schema JSON，失败时返回空结构 */
const parseSchema = (schemaStr?: string, fallbackName = ""): PageSchema => {
  try {
    return schemaStr ? JSON.parse(schemaStr) : { pageName: fallbackName, components: [] };
  } catch {
    return { pageName: fallbackName, components: [] };
  }
};

/** 解析 overrides JSON，失败时返回 undefined */
const parseOverrides = (overridesStr?: string): BizViewOverrides | undefined => {
  try {
    return overridesStr ? JSON.parse(overridesStr) : undefined;
  } catch {
    return undefined;
  }
};

// 双击视图行，打开设计器
// 普通视图：加载 基础schema + overrides 的合并结果，保存时 diff 写回自身 overrides
// 基础视图：加载自身 schema，保存时直接写回自身 schema
const onViewDblClick = async (row: BizView) => {
  if (viewOnly.value) return;
  editVersionTarget.value = undefined;
  aiPanelVisible.value = false;
  aiSnapshot.value = null;
  const isNormal = isNormalType(row.type);
  if (isNormal && row.baseViewId) {
    const baseView = allViewList.value.find(v => v.id === row.baseViewId);
    if (!baseView) {
      ElMessage.warning("未找到关联的基础视图，请先配置基础视图");
      return;
    }
    const baseSchema = parseSchema(baseView.schema, baseView.name);
    const overrides = parseOverrides(row.overrides);
    currentSchema.value = applyViewOverrides(baseSchema, overrides);
    baseSchemaForDiff.value = deepClone(baseSchema);
    designerTarget.value = deepClone(row);
    overrideMode.value = true;
    loadedPageName.value = currentSchema.value.pageName;
    designerTitle.value = `${row.name}（基础：${baseView.name}）`;
  } else {
    const schema = parseSchema(row.schema, row.name);
    currentSchema.value = schema;
    baseSchemaForDiff.value = undefined;
    designerTarget.value = deepClone(row);
    overrideMode.value = false;
    loadedPageName.value = schema.pageName;
    designerTitle.value = row.name;
  }
  await loadDesignerDataModel();
  if (currentSchema.value) promptReadTimeCalcLegacy(currentSchema.value);
  designerVisible.value = true;
};

/** 保存结果：成功 / 用户取消 / 字段校验未通过 / 请求失败 */
type SaveOutcome = "saved" | "cancelled" | "invalid" | "failed";

// 执行保存（asNewVersion = 保存为新版本；keepOpen = 成功后保持设计器打开）
const doSaveView = async (schema: PageSchema, asNewVersion: boolean, keepOpen = false): Promise<SaveOutcome> => {
  const target = designerTarget.value!;
  const prevTarget = deepClone(target);
  if (overrideMode.value && baseSchemaForDiff.value) {
    // 普通视图：diff 提取差异写入 overrides（不动 schema）
    const diff = extractViewOverrides(baseSchemaForDiff.value, schema);
    target.overrides = Object.keys(diff).length ? JSON.stringify(diff) : "";
  } else {
    // 基础视图：直接写回 schema
    target.schema = JSON.stringify(schema);
  }

  // 设计器内修改了页面名称 → 同步视图名称
  if (schema.pageName && schema.pageName !== loadedPageName.value) {
    target.name = schema.pageName;
  }

  const isBaseSave = !overrideMode.value;
  const savedTarget = deepClone(target);
  const request = asNewVersion ? bizDesignApi().saveViewAsNewVersion(target) : bizDesignApi().addOrUpdateView(target);

  try {
    await request;
    ElMessage.success(asNewVersion ? "已保存为新版本！" : "已更新当前版本！");
    editVersionTarget.value = undefined;
    if (!keepOpen) designerVisible.value = false;
    refreshTables();
    // 基础视图保存后触发冲突检测
    if (isBaseSave) checkConflictsAfterBaseSave(savedTarget);
    return "saved";
  } catch {
    // 保存失败：撤销视图对象上本次的内存改动，避免留下未落库的脏状态
    Object.assign(target, prevTarget);
    return "failed";
  } finally {
    saving.value = false;
  }
};

/**
 * 保存流程：字段名校验 → 选择保存方式 → 执行保存
 *
 * @param schema   待保存的页面 Schema
 * @param keepOpen 保存成功后是否保持设计器打开（AI 应用路径传 true）
 * @returns 保存结果
 */
const runSaveFlow = async (schema: PageSchema, keepOpen = false): Promise<SaveOutcome> => {
  if (!designerTarget.value || saving.value) return "failed";
  // 业务视图：字段名必须来自数据模型且与字段键一致，保存前阻断（后端同口径二次校验）
  const fieldIssues = collectFieldSourceIssues(schema, designerDataModel.value);
  if (fieldIssues.length) {
    ElMessageBox.alert(
      `以下控件未按要求绑定数据模型字段，请到属性面板重新选择模型字段后再保存：\n${formatFieldSourceIssues(fieldIssues)}`,
      "字段名校验未通过",
      { type: "warning", confirmButtonText: "知道了", customStyle: { whiteSpace: "pre-wrap" } }
    );
    return "invalid";
  }
  saving.value = true;

  let asNewVersion = false;
  if (editingHistoryVersion.value) {
    // 历史版本编辑：只能保存为新版本（历史版本行内容不变）
    const loadedVersion = editVersionTarget.value!.version;
    try {
      await ElMessageBox.confirm(
        h("div", { style: "line-height: 1.8" }, [
          h("p", {}, `当前基于历史版本 v${loadedVersion} 编辑，保存将生成新版本并设为当前生效版本。`),
          h("p", {}, `不会修改历史版本 v${loadedVersion} 的内容；当前生效 v${designerTarget.value.version ?? 0} 在保存前保持不变。`)
        ]),
        "保存为新版本",
        { type: "warning", confirmButtonText: "保存为新版本", cancelButtonText: "取消" }
      );
    } catch {
      saving.value = false;
      return "cancelled";
    }
    asNewVersion = true;
  } else {
    // 当前版本编辑：可选择「更新当前版本」或「保存为新版本」
    const target = designerTarget.value;
    try {
      await ElMessageBox({
        title: "保存方式",
        message: h("div", { style: "line-height: 1.8" }, [
          h("p", {}, `更新当前版本：直接修改当前生效版本 v${target.version} 的内容，使用该版本的流程立即看到变化；版本号不变。`),
          h("p", {}, "保存为新版本：生成新的版本并设为当前生效版本，历史版本内容不变；工作流引用其他版本时不受影响。")
        ]),
        showCancelButton: true,
        showClose: true,
        distinguishCancelAndClose: true,
        confirmButtonText: "更新当前版本",
        cancelButtonText: "保存为新版本",
        type: "warning"
      });
    } catch (action) {
      // distinguishCancelAndClose 下 cancel 按钮走 reject("cancel")（close/ESC 为 "close"）
      if (action !== "cancel") {
        saving.value = false;
        return "cancelled";
      }
      asNewVersion = true;
    }
  }

  return doSaveView(schema, asNewVersion, keepOpen);
};

// 设计器保存
const onDesignerSave = (schema: PageSchema) => {
  void runSaveFlow(schema);
};

// ===================== 版本管理（历史版本列表 + 编辑历史版本） =====================

const versionDialogVisible = ref(false);
/** 版本弹窗当前视图（用于拉取版本列表与基于版本编辑） */
const versionViewTarget = ref<BizView>();

// 打开版本管理对话框
const openVersionDialog = (row: BizView) => {
  versionViewTarget.value = deepClone(row);
  versionDialogVisible.value = true;
};

/** 版本列表请求（VersionHistoryDialog 按页拉取；version 倒序由后端固定） */
const fetchViewVersions = (pageNum: number, pageSize: number) =>
  bizDesignApi().getViewVersions({ viewId: versionViewTarget.value!.id, pageNum, pageSize });

/** 恢复历史版本（版本号不变，仅切当前生效指针） */
const restoreViewVersion = (version: number) => bizDesignApi().restoreViewVersion(versionViewTarget.value!.id, version);

/** 删除非生效版本（被流程/页面/视图引用时后端阻止并列出引用方） */
const deleteViewVersion = (version: number) => bizDesignApi().deleteViewVersion(versionViewTarget.value!.id, version);

// 进入版本编辑：当前版本=常规编辑（保存可选更新当前版本/保存为新版本）；历史版本=只允许保存为新版本
const onVersionEdit = (row: { version: number }) => openVersionEditor(row as BizViewVersion);

const openVersionEditor = async (ver: BizViewVersion) => {
  const view = versionViewTarget.value;
  if (!view) return;
  versionDialogVisible.value = false;
  aiPanelVisible.value = false;
  aiSnapshot.value = null;
  const isCurrent = ver.version === view.version;
  const isBase = isBaseType(view.type);
  try {
    const res = await bizDesignApi().getViewSchemaByCode({ businessId: view.businessId, code: view.code, version: ver.version });
    currentSchema.value = res.data;
  } catch {
    ElMessage.warning("该版本内容加载失败！");
    return;
  }
  if (isBase) {
    baseSchemaForDiff.value = undefined;
    overrideMode.value = false;
  } else {
    // 普通视图：以“基础视图当前 schema”为 diff 基准（不还原历史基础视图，保持简单）
    const baseView = allViewList.value.find(v => v.id === view.baseViewId);
    baseSchemaForDiff.value = baseView ? deepClone(parseSchema(baseView.schema, baseView.name)) : undefined;
    overrideMode.value = true;
  }
  designerTarget.value = deepClone(view);
  // 仅历史版本标记为版本编辑目标：当前版本的编辑与双击设计行为一致
  editVersionTarget.value = isCurrent ? undefined : { viewId: view.id, version: ver.version };
  loadedPageName.value = currentSchema.value.pageName;
  designerTitle.value = isCurrent ? `${view.name}（编辑当前版本 v${ver.version}）` : `${view.name}（编辑历史版本 v${ver.version}）`;
  await loadDesignerDataModel();
  if (currentSchema.value) promptReadTimeCalcLegacy(currentSchema.value);
  designerVisible.value = true;
};

/** 关闭设计器对话框前检查：有未保存修改或 AI 正在生成时弹出确认 */
const onDesignerClose = (done: () => void) => {
  const aiRunning = aiPanelRef.value?.isRunning === true;
  const hasUnsaved = designerRef.value?.hasUnsavedChanges === true;
  if (!aiRunning && !hasUnsaved) {
    done();
    return;
  }
  const message = aiRunning
    ? hasUnsaved
      ? "AI 正在生成，且当前视图设计有未保存的修改，关闭后生成将中断、修改将丢失，确定要关闭吗？"
      : "AI 正在生成，关闭后生成将中断，确定要关闭吗？"
    : "当前视图设计有未保存的修改，关闭后将丢失，确定要关闭吗？";
  ElMessageBox.confirm(message, "提示", {
    type: "warning",
    confirmButtonText: "确定关闭",
    cancelButtonText: "继续编辑"
  })
    .then(() => done())
    .catch(() => {});
};

/** 基础视图保存成功后，检测引用它的普通视图中失效的覆盖项 */
const checkConflictsAfterBaseSave = (baseView: BizView) => {
  const newBaseSchema = parseSchema(baseView.schema, baseView.name);
  const children = allViewList.value.filter(v => v.baseViewId === baseView.id);
  const messages: string[] = [];
  children.forEach(child => {
    const overrides = parseOverrides(child.overrides);
    const conflicts = detectOverrideConflicts(newBaseSchema, overrides);
    if (conflicts.length) {
      messages.push(`【${child.name}】`);
      conflicts.forEach(c => messages.push(`  · ${c}`));
    }
  });
  if (messages.length) {
    ElMessageBox.alert(messages.join("\n"), "覆盖配置冲突提示", {
      confirmButtonText: "知道了",
      customStyle: { whiteSpace: "pre-wrap" }
    });
  }
};

// ===================== 视图预览 =====================

const previewVisible = ref(false);
const previewSchema = ref<PageSchema>();
const previewTitle = ref("");

/** 打开预览（调用 getViewSchema 获取合并后的 schema） */
const openPreview = (row: BizView) => {
  previewTitle.value = row.name;
  bizDesignApi()
    .getViewSchema(row.id)
    .then(res => {
      previewSchema.value = res.data;
      previewVisible.value = true;
    });
};

// ===================== 覆盖配置（差异汇总 + 清空） =====================

const overrideVisible = ref(false);
const overrideViewName = ref("");
const overrideViewTarget = ref<BizView>();
const overrideSummary = ref<{ title: string; items: string[] }[]>([]);

/** 根据 overrides 和基础 schema 生成差异汇总 */
const buildOverrideSummary = (overrides: BizViewOverrides | undefined, baseSchema: PageSchema) => {
  const groups: { title: string; items: string[] }[] = [];
  if (!overrides) return groups;

  if (overrides.page && Object.keys(overrides.page).length) {
    groups.push({ title: "页面级变更", items: Object.keys(overrides.page).map(k => `修改了 ${k}`) });
  }
  if (overrides.removed?.length) {
    groups.push({
      title: `删除的组件（${overrides.removed.length}）`,
      items: overrides.removed.map(id => {
        const label = findLabelInSchema(baseSchema, id);
        return label ? `${label}（${id}）` : id;
      })
    });
  }
  if (overrides.modified && Object.keys(overrides.modified).length) {
    groups.push({
      title: `修改的组件（${Object.keys(overrides.modified).length}）`,
      items: Object.entries(overrides.modified).map(([id, patch]) => {
        const label = findLabelInSchema(baseSchema, id);
        const keys = Object.keys(patch).join("、");
        return label ? `${label}：修改了 ${keys}` : `${id}：修改了 ${keys}`;
      })
    });
  }
  if (overrides.added?.length) {
    groups.push({
      title: `新增的组件（${overrides.added.length}）`,
      items: overrides.added.map(a => a.component.label || a.component.id)
    });
  }
  if (overrides.order && Object.keys(overrides.order).length) {
    groups.push({ title: "顺序调整", items: [`${Object.keys(overrides.order).length} 个容器的子组件顺序发生变化`] });
  }
  return groups;
};

/** 在 schema 组件树中按 ID 查找组件 label */
const findLabelInSchema = (schema: PageSchema, id: string): string => {
  const search = (list: PageSchema["components"]): string => {
    for (const comp of list) {
      if (comp.id === id) return comp.label || comp.type;
      if (comp.children?.length) {
        const found = search(comp.children);
        if (found) return found;
      }
    }
    return "";
  };
  return search(schema.components ?? []);
};

/** 打开覆盖配置对话框 */
const openOverrideDialog = (row: BizView) => {
  overrideViewTarget.value = deepClone(row);
  overrideViewName.value = row.name;
  const baseView = allViewList.value.find(v => v.id === row.baseViewId);
  const baseSchema = parseSchema(baseView?.schema, baseView?.name ?? "");
  const overrides = parseOverrides(row.overrides);
  overrideSummary.value = buildOverrideSummary(overrides, baseSchema);
  overrideVisible.value = true;
};

/** 清空覆盖 */
const clearOverrides = () => {
  if (!overrideViewTarget.value) return;
  ElMessageBox.confirm("确定清空该视图的所有覆盖配置？清空后视图将与基础视图完全一致。", "提示", { type: "warning" }).then(() => {
    overrideViewTarget.value!.overrides = "";
    bizDesignApi()
      .addOrUpdateView(overrideViewTarget.value!)
      .then(() => {
        ElMessage.success("已清空覆盖配置");
        overrideVisible.value = false;
        refreshTables();
      });
  });
};

// ===================== 新增/编辑视图对话框 =====================

const formVisible = ref(false);
const formSaving = ref(false);
const formMode = ref<"create" | "edit">("create");
const formRef = ref<FormInstance>();
const baseViewOptions = ref<BizView[]>([]);
/** 打开编辑对话框时记录的视图名称（用于检测名称是否变更以同步 pageName） */
const originalFormName = ref("");

const viewTypeOptions = [
  { label: "基础视图-PC", value: "base_pc" },
  { label: "基础视图-移动端", value: "base_mobile" },
  { label: "基础视图-双平台", value: "base_all" },
  { label: "PC端", value: "pc" },
  { label: "移动端", value: "mobile" },
  { label: "双平台", value: "all" }
];

const initForm = (): BizView => ({
  id: "",
  businessId: props.businessId,
  name: "",
  code: "",
  type: "pc",
  baseViewId: "",
  schema: "",
  overrides: "",
  version: 1,
  description: "",
  enable: true
});

const form = reactive<BizView>(initForm());

// 是否为普通视图（需要选择基础视图）
const isNormalView = computed(() => isNormalType(form.type));

const rules = reactive<FormRules<BizView>>({
  name: [{ required: true, message: "请输入视图名称", trigger: "blur" }],
  code: [{ required: true, message: "请输入视图编码", trigger: "blur" }],
  type: [{ required: true, message: "请选择视图类型", trigger: "change" }],
  baseViewId: [{ required: true, message: "请选择基础视图", trigger: "change" }]
});

/** 加载指定平台的基础视图选项 */
const loadBaseViewOptions = (platform: DesignerPlatform) => {
  bizDesignApi()
    .getBaseViewList(props.businessId, platform)
    .then(res => (baseViewOptions.value = res.data ?? []));
};

/** 表单入口范围：base = 上方新增（仅基础类型）；derived = 下方新增（仅普通类型）；edit = 不限制 */
const formScope = ref<"base" | "derived" | "edit">("edit");

// 当前入口可见的视图类型选项
const visibleTypeOptions = computed(() => {
  if (formScope.value === "base") return viewTypeOptions.filter(o => o.value.startsWith("base_"));
  if (formScope.value === "derived") return viewTypeOptions.filter(o => !o.value.startsWith("base_"));
  return viewTypeOptions;
});

// 表单对话框标题
const formTitle = computed(() => {
  if (formMode.value === "edit") return "编辑视图";
  return formScope.value === "base" ? "新增基础视图" : "新增视图";
});

// 打开新增对话框（base = 上方新增基础视图；derived = 下方新增派生视图）
const openCreateDialog = (scope: "base" | "derived") => {
  formMode.value = "create";
  formScope.value = scope;
  Object.assign(form, initForm());
  originalFormName.value = "";
  baseViewOptions.value = [];
  if (scope === "base") {
    form.type = "base_pc";
  } else {
    // 派生视图：根据选中基础视图推断平台（双平台基础视图→all），并预填 baseViewId
    const platform: DesignerPlatform = selectedBase.value ? viewTypeToPlatform(selectedBase.value.type) : "pc";
    form.type = platform;
    form.baseViewId = selectedBase.value?.id ?? "";
    loadBaseViewOptions(platform);
  }
  formVisible.value = true;
};

// 打开编辑对话框
const openEditDialog = (row: BizView) => {
  formMode.value = "edit";
  formScope.value = "edit";
  Object.assign(form, deepClone(row));
  originalFormName.value = row.name;
  baseViewOptions.value = [];
  // 若为普通视图，加载对应平台的基础视图选项
  if (isNormalType(row.type)) {
    loadBaseViewOptions(viewTypeToPlatform(row.type));
  }
  formVisible.value = true;
};

// 视图类型变化时重新加载对应平台的基础视图
const onTypeChange = (type: BizViewType) => {
  form.baseViewId = "";
  baseViewOptions.value = [];
  if (isNormalType(type)) {
    loadBaseViewOptions(viewTypeToPlatform(type));
  }
};

// 基础视图变更时，派生视图类型跟随其平台（base_pc→pc / base_mobile→mobile / base_all→all）
const onBaseViewChange = (baseViewId: string) => {
  const base = baseViewOptions.value.find(v => v.id === baseViewId);
  if (base && isNormalType(form.type)) {
    form.type = viewTypeToPlatform(base.type);
  }
};

/**
 * 视图名称 → pageName 同步：
 * 基础视图：写入 schema.pageName；普通视图：写入 overrides.page.pageName
 */
const syncNameToPageName = (payload: BizView) => {
  if (!payload.name || payload.name === originalFormName.value) return;
  const isNormal = isNormalType(payload.type);
  if (isNormal) {
    const overrides: BizViewOverrides = parseOverrides(payload.overrides) ?? {};
    overrides.page = { ...(overrides.page ?? {}), pageName: payload.name };
    payload.overrides = JSON.stringify(overrides);
  } else {
    const schema = parseSchema(payload.schema, payload.name);
    schema.pageName = payload.name;
    payload.schema = JSON.stringify(schema);
  }
};

// 保存视图（新增或编辑）
const saveView = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  if (isNormalView.value && !form.baseViewId) {
    ElMessage.warning("请选择基础视图");
    return;
  }
  formSaving.value = true;
  const payload = deepClone(form);
  if (!isNormalView.value) payload.baseViewId = "";
  // 名称变更时同步 pageName
  syncNameToPageName(payload);
  bizDesignApi()
    .addOrUpdateView(payload)
    .then(() => {
      ElMessage.success(formMode.value === "create" ? "新增成功！" : "保存成功！");
      formVisible.value = false;
      refreshTables();
    })
    .finally(() => (formSaving.value = false));
};
</script>

<style lang="scss" scoped>
.design-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: var(--element-spacing);

  .type-tip {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    color: var(--el-text-color-secondary);
  }

  .view-section {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .base-section {
    flex: 1;
  }

  .derived-section {
    flex: 1;
  }

  .derived-empty {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
  }

  .section-label {
    margin-right: 12px;
    font-size: 14px;
    font-weight: bold;
  }
}

.designer-dialog-title {
  font-size: 16px;
  font-weight: bold;
}

.ai-entry-text {
  margin-left: 4px;
}

.designer-alerts {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 6px;
}

.designer-body {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.preview-body {
  height: 65vh;
  min-height: 0;
}

.override-summary {
  max-height: 400px;
  overflow: auto;
}

.override-group {
  margin-bottom: 12px;

  .override-group-title {
    font-weight: bold;
    margin-bottom: 6px;
    color: var(--el-text-color-primary);
  }

  .override-group-list {
    margin: 0;
    padding-left: 20px;
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 1.8;
  }
}
</style>

<!-- 全屏设计器对话框：append-to-body 后脱离组件 DOM，需非 scoped 样式 -->
<style lang="scss">
.designer-fullscreen-dialog {
  display: flex;
  flex-direction: column;
  overflow: hidden;

  .el-dialog__body {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
}

.ai-entry-tooltip {
  max-width: 280px;
  white-space: normal;
  line-height: 1.6;
}
</style>
