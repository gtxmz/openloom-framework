<template>
  <div class="mobile-flow-form">
    <!-- 顶部返回栏：标题 + 实例状态；受限待办会话（OA免登进入）无处可返回，不展示返回箭头 -->
    <van-nav-bar :title="pageTitle" :left-arrow="showBackButton" @click-left="goBack">
      <template #right>
        <van-tag v-if="stateInfo" :type="stateTagType" size="medium">{{ stateInfo.label }}</van-tag>
      </template>
    </van-nav-bar>

    <!-- 同一实例并行多条待办（会签/加签/退回重新生成）：点切换条选择要办理的待办，URL 不变 -->
    <div
      v-if="pageMode === 'task' && (flowData?.myPendingTasks?.length ?? 0) > 1"
      class="task-switch-bar"
      @click="taskSwitchVisible = true"
    >
      <span class="task-switch-label">当前节点：{{ flowData?.nodeName }}</span>
      <span class="task-switch-hint">切换待办<van-icon name="arrow" /></span>
    </div>

    <!-- 标签头：表单 / 流程图 / 处理意见 / 数据变更；均分占满，文字宽度为下限，放不下时整条横向滚动 -->
    <van-tabs
      ref="tabsRef"
      v-model:active="activeTab"
      class="flow-tabs"
      :ellipsis="false"
      :line-width="tabsLineWidth"
    >
      <van-tab v-for="tab in tabs" :key="tab.name" :name="tab.name" :title="tab.label" />
    </van-tabs>

    <div class="page-body">
      <van-loading v-if="loading" class="page-loading" size="24">加载中…</van-loading>

      <template v-else>
        <van-notice-bar v-if="pendingEditHint" left-icon="info-o" :text="pendingEditHint" wrapable class="hint-bar" />

        <!-- 业务模型已删除：悬挂待办仅作可读提示 -->
        <van-empty v-if="pageMode === 'modelMissing'" image="error" description="该流程业务模型已被删除，请联系管理员处理" />

        <!-- 页面不可用：加载失败/无权限/未配置工作流等，不提供任何提交能力 -->
        <van-empty v-else-if="pageMode === 'unavailable'" image="error" :description="unavailableHint" />

        <!-- 删除流程审批：只展示删除提示与原因，不渲染业务表单（审批通过后删除数据） -->
        <template v-else-if="isDeleteFlowReview">
          <div class="pane pane-scroll delete-flow-review">
            <van-notice-bar
              left-icon="warning-o"
              text="本条流程审批通过后将删除对应业务数据及其附件，请确认是否批准。"
              wrapable
            />
            <van-cell-group v-if="flowData?.deleteReason" inset>
              <van-cell title="删除原因" :label="flowData.deleteReason" />
            </van-cell-group>
          </div>
        </template>

        <!-- 发起删除申请：只填删除原因，审批通过后删除数据 -->
        <template v-else-if="pageMode === 'deleteFlow'">
          <div class="pane pane-scroll delete-flow-submit">
            <van-notice-bar
              left-icon="warning-o"
              text="删除申请审批通过后将删除该业务数据及其附件，删除后不可恢复。"
              wrapable
            />
            <van-field
              v-model="deleteReason"
              label="删除原因"
              type="textarea"
              rows="4"
              maxlength="500"
              show-word-limit
              placeholder="请输入删除原因（选填）"
            />
          </div>
        </template>

        <template v-else>
          <!-- 表单 -->
          <div v-if="activeTab === 'form'" class="pane pane-scroll">
            <PageRenderer
              v-if="renderSchema"
              :key="rendererKey"
              ref="rendererRef"
              :schema="renderSchema"
              :initial-data="initialData"
              device="mobile"
              @change="onRendererChange"
            />
            <div v-else-if="isEditableMode" class="fallback-form">
              <!-- 新增/流程编辑无可编辑视图：fail-closed，不把只读占位当表单提交 -->
              <van-empty image="search" description="未配置表单视图，请在电脑端办理" />
            </div>
            <div v-else-if="visibleAutoFields.length" class="fallback-form">
              <van-notice-bar
                v-if="pageMode === 'task'"
                class="fallback-tip"
                left-icon="info-o"
                text="未配置移动端表单视图，如需修改请在电脑端办理"
                wrapable
              />
              <van-cell-group inset>
                <van-cell v-for="f in visibleAutoFields" :key="f.fieldKey" :title="f.name" :value="formatDisplay(initialData?.[f.fieldKey])" />
              </van-cell-group>
            </div>
            <van-empty v-else image="search" description="暂无可展示的表单内容" />
          </div>

          <!-- 流程图（只读，支持双指缩放与拖动） -->
          <div v-else-if="activeTab === 'flow'" class="pane pane-fill">
            <MobileFlowChart :definition="flowDefinition" :status="flowStatus" />
          </div>

          <!-- 处理意见 -->
          <MobileFlowRecords
            v-else-if="activeTab === 'records'"
            class="pane pane-scroll"
            :instance-id="currentInstanceId"
            :refresh-token="recordsRefreshToken"
          />

          <!-- 数据变更 -->
          <MobileFlowChanges
            v-else-if="activeTab === 'changes'"
            class="pane pane-scroll"
            :model-id="changeModelId"
            :data-id="changeDataId"
            :instance-id="currentInstanceId"
            :refresh-token="recordsRefreshToken"
          />
        </template>
      </template>
    </div>

    <!-- 底部操作栏（办理态 / 新增 / 流程编辑）：统一浅底、无彩色、竖线分隔 -->
    <div v-if="showActionBar" ref="actionBarRef" class="action-bar" @click.capture="onActionBarClick">
      <template v-if="pageMode === 'deleteFlow'">
        <van-button class="bar-btn" :disabled="actionLoading" @click="goBack">取消</van-button>
        <van-button class="bar-btn" type="danger" :loading="submitting" :disabled="actionLoading" @click="handleDeleteSubmit">
          提交删除申请
        </van-button>
      </template>
      <template v-else-if="pageMode === 'create'">
        <van-button class="bar-btn" :disabled="actionLoading" @click="goBack">取消</van-button>
        <van-button v-if="workflowIdQuery" class="bar-btn" :loading="saveLoading" :disabled="actionLoading" @click="handleCreateSave">
          保存
        </van-button>
        <van-button class="bar-btn" :loading="submitting" :disabled="actionLoading" @click="handleCreateSubmit">
          提交
        </van-button>
      </template>
      <template v-else-if="pageMode === 'flowEdit'">
        <van-button class="bar-btn" :disabled="actionLoading" @click="goBack">取消</van-button>
        <van-button class="bar-btn" :loading="submitting" :disabled="actionLoading" @click="handleFlowEditSubmit">
          提交
        </van-button>
      </template>
      <template v-else-if="isStartNodeTask">
        <div class="bar-comment" :class="{ 'is-disabled': actionLoading }" aria-label="处理意见" @click="openComment">
          <van-badge :dot="hasCommentDraft">
            <van-icon name="edit" size="20" />
          </van-badge>
        </div>
        <template v-if="isFlowDraftInstance">
          <van-button class="bar-btn" :loading="saveLoading" :disabled="actionLoading" @click="handleFlowSave">保存</van-button>
          <van-button class="bar-btn" :loading="submitting" :disabled="actionLoading" @click="handleResubmit">提交</van-button>
        </template>
        <template v-else>
          <van-button v-if="hasPerm('save')" class="bar-btn" :loading="saveLoading" :disabled="actionLoading" @click="handleFlowSave">
            保存
          </van-button>
          <van-button class="bar-btn" :loading="submitting" :disabled="actionLoading" @click="handleResubmit">重新提交</van-button>
        </template>
        <!-- 删除入口由开始节点删除策略实时决定（草稿排除 never，退回态仅 always），与后端同源 -->
        <van-button v-if="showCancelDraftBtn" class="bar-btn" :loading="draftDeleting" :disabled="actionLoading" @click="handleCancelDraft">
          删除
        </van-button>
      </template>
      <template v-else>
        <div class="bar-comment" :class="{ 'is-disabled': actionLoading }" aria-label="处理意见" @click="openComment">
          <van-badge :dot="hasCommentDraft">
            <van-icon name="edit" size="20" />
          </van-badge>
        </div>
        <van-button
          v-for="btn in inlineTaskActions"
          :key="btn.key"
          class="bar-btn"
          :loading="btn.loading"
          :disabled="actionLoading"
          @click="btn.run"
        >
          {{ btn.label }}
        </van-button>
        <van-button
          v-if="moreTaskActions.length"
          class="bar-btn bar-more"
          :loading="moreTriggerLoading"
          :disabled="actionLoading"
          @click="openMoreSheet"
        >
          <van-icon v-if="!moreTriggerLoading" name="ellipsis" size="20" />
        </van-button>
      </template>
    </div>

    <!-- 处理意见填写：底边抬到操作栏上沿、层级低于操作栏，保证操作栏可直接提交 -->
    <van-popup
      v-model:show="commentVisible"
      position="bottom"
      round
      :z-index="1990"
      :style="commentPopupStyle"
    >
      <div class="panel">
        <van-nav-bar
          title="处理意见"
          left-text="清空"
          right-text="完成"
          @click-left="clearCommentDraft"
          @click-right="commentVisible = false"
        />
        <div class="panel-body">
          <MobileCommentEditor ref="commentEditorRef" v-model="commentDraft" placeholder="填写处理意见（选填），提交时一并提交" />
        </div>
      </div>
    </van-popup>

    <!-- 更多操作 -->
    <van-action-sheet v-model:show="moreSheetVisible" :actions="moreSheetActions" cancel-text="取消" @select="onMoreSelect" />

    <!-- 同实例多待办：选择本次办理的待办 -->
    <van-action-sheet
      v-model:show="taskSwitchVisible"
      title="选择要办理的待办"
      :actions="pendingTaskActions"
      cancel-text="取消"
      @select="onPendingTaskSelect"
    />

    <!-- 退回 / 作废 / 转办 / 加签 / 抄送 -->
    <van-popup v-model:show="operateDialog.visible" position="bottom" round :style="{ height: '76%' }">
      <div class="panel">
        <van-nav-bar
          :title="operateTitle"
          left-text="取消"
          right-text="确定"
          :right-disabled="operateDialog.submitting"
          @click-left="operateDialog.visible = false"
          @click-right="submitOperate"
        />
        <div class="panel-body">
          <van-cell
            v-if="operateNeedsUser"
            title="选择人员"
            :value="operateTargetText || '请选择'"
            is-link
            @click="openOperateUserPicker"
          />
          <!-- 退回目标：候选由后端按节点驳回策略计算，多于一个时须由审批人选择 -->
          <van-radio-group
            v-if="operateDialog.action === 'reject' && rejectTargetOptions.length > 1"
            v-model="operateDialog.targetNodeId"
          >
            <van-cell-group inset title="退回目标（必选）">
              <van-cell
                v-for="item in rejectTargetOptions"
                :key="item.nodeId"
                :title="item.nodeName"
                clickable
                @click="operateDialog.targetNodeId = item.nodeId"
              >
                <template #right-icon>
                  <van-radio :name="item.nodeId" />
                </template>
              </van-cell>
            </van-cell-group>
          </van-radio-group>
          <div class="operate-comment">
            <div class="operate-label">{{ commentRequired ? "意见（必填）" : "意见（选填）" }}</div>
            <MobileCommentEditor v-model="commentDraft" :placeholder="commentRequired ? '请输入意见' : '请输入意见（选填）'" />
          </div>
        </div>
      </div>
    </van-popup>

    <!-- 指定下级处理人（由上一节点指定人员） -->
    <van-popup
      v-model:show="prevDialog.visible"
      position="bottom"
      round
      :style="{ height: '80%' }"
      :close-on-click-overlay="false"
      @update:show="onPrevDialogShowChange"
    >
      <div class="panel">
        <van-nav-bar title="指定处理人" left-text="取消" right-text="确定" @click-left="cancelPrevAssignees" @click-right="confirmPrevAssignees" />
        <div class="panel-body">
          <van-cell
            v-for="(item, index) in prevDialog.items"
            :key="item.nodeId"
            :title="item.nodeName"
            :label="formatPrevScopeTip(item)"
            :value="prevTargetText(item.userIds)"
            is-link
            @click="openPrevPicker(index)"
          />
        </div>
      </div>
    </van-popup>

    <!-- 人员选择（办理动作与指定处理人共用） -->
    <MobileUserPicker
      v-model:show="userPicker.show"
      :title="userPicker.title"
      :multiple="userPicker.multiple"
      :limit="userPicker.limit"
      :model-value="userPicker.value"
      :dept-ids="userPicker.deptIds"
      :post-ids="userPicker.postIds"
      :role-ids="userPicker.roleIds"
      @confirm="onUserPickerConfirm"
    />

    <!-- 并发冲突差异对照 -->
    <van-popup v-model:show="conflictDiff.visible" position="bottom" round :style="{ height: '72%' }">
      <div class="panel">
        <van-nav-bar title="数据已被他人修改" left-text="关闭" right-text="填回表单" @click-left="conflictDiff.visible = false" @click-right="applyConflictValues" />
        <div class="panel-body">
          <div v-for="item in conflictDiff.items" :key="item.fieldKey" class="diff-item">
            <div class="diff-field">{{ item.fieldName }}</div>
            <div class="diff-row"><span class="diff-label">我的值</span><span class="diff-value">{{ formatDisplay(item.mine) }}</span></div>
            <div class="diff-row"><span class="diff-label">当前值</span><span class="diff-value is-current">{{ formatDisplay(item.current) }}</span></div>
          </div>
          <van-empty v-if="!conflictDiff.items.length" image="search" description="无差异项" />
        </div>
      </div>
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, provide, reactive, ref, watch } from "vue";
import type { Component, ComponentPublicInstance } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageRenderer from "@/components/designer/renderer/PageRenderer.vue";
import { RUNTIME_STATES_KEY, createRuntimeStates } from "@/components/designer/hooks/useRuntimeState";
import { PREVIEW_MODE_KEY } from "@/components/designer/materials/useFormItem";
import { provideUploadContext, type UploadContext } from "@/components/designer/hooks/useUploadContext";
import { mobileRendererMap } from "@/components/designer/materials/mobileRendererMap";
import { mobileSafePcRenderers } from "@/components/designer/materials/mobileSafePcRenderers";
import MobileUserPicker from "@/components/designer/materials/mobile/MobileUserPicker.vue";
import type { PageSchema } from "@/components/designer/types";
import type { FlowInstanceStatus, WorkflowDefinition } from "@/components/WorkflowEditor/types";
import { collectPermDeps } from "@/components/ConditionGroupEditor/evaluate";
import type { FieldTypes } from "@/components/ConditionGroupEditor/types";
import { flowApi } from "@/api/modules/system/flow";
import { bizDataApi } from "@/api/modules/system/bizData";
import { common as commonApi } from "@/api/modules/system/common";
import type { Result } from "@/api/interface";
import {
  autoFormFields,
  normalizeBizData,
  pickDirtyData,
  pickMainModelData
} from "@/components/designer/materials/biz/bizFormData";
import { renderTitleTemplate } from "@/components/designer/utils/createFormTitle";
import { useUserStore } from "@/stores/modules/user";
import { FLOW_STATE_MAP, canDeleteStartTask, isFlowDraft } from "@/utils/flowState";
import { formatPrevScopeTip } from "@/utils/flowPrevScope";
import { Message } from "@/utils/message";
import { hasFlowCommentText, isEmptyFlowComment } from "@/utils/flowComment";
import { normalizeFlowComment } from "@/utils/flowRecord";
import { createBizDataLoadedTrigger } from "@/utils/bizDataLoadedEvent";
import { buildFlowTaskActions, type FlowTaskActionKey } from "@/utils/flowTaskActions";
import { isTodoSession } from "@/utils/todoLogin";
import {
  applyFieldPermToSchema,
  buildFieldPermSnapshot,
  collectUnsupportedRequired,
  editableForSubmitByPerm,
  filterSubRowsForSubmit as filterSubRowsForSubmitByPerm,
  isFieldHiddenByPerm,
  validateSubTableRequired as validateSubTableRequiredByPerm,
  type FieldPermContext,
  type FieldPermSnapshot,
  type FlowPageMode
} from "@/utils/flowFormPerm";
import MobileFlowChart from "./MobileFlowChart.vue";
import MobileFlowRecords from "./MobileFlowRecords.vue";
import MobileFlowChanges from "./MobileFlowChanges.vue";
import MobileCommentEditor from "./MobileCommentEditor.vue";

defineOptions({ name: "MobileFlowForm" });

type PageMode = "task" | "detail" | "create" | "flowEdit" | "deleteFlow" | "modelMissing" | "unavailable";
type OperateAction = "reject" | "transfer" | "addSign" | "cc" | "void";

provide(PREVIEW_MODE_KEY, true);
provide(RUNTIME_STATES_KEY, createRuntimeStates());

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

/** 返回箭头：受限待办会话（OA 待办免登进入）没有可返回的来源页面，不展示 */
const showBackButton = !isTodoSession();

// ==================== 状态 ====================

const loading = ref(false);
const submitting = ref(false);
const saveLoading = ref(false);
/** 新增提交幂等键：同一提交会话内复用，成功或表单重置后清空，避免双击/重试生成重复数据 */
const submitRequestId = ref("");
/** 草稿删除中：独立于保存的进度态，操作区互斥 */
const draftDeleting = ref(false);
const actionLoading = computed(() => submitting.value || saveLoading.value || draftDeleting.value);

const activeTab = ref<"form" | "flow" | "records" | "changes">("form");
const pageMode = ref<PageMode>("detail");
/** 页面不可用原因（unavailable 模式展示） */
const unavailableHint = ref("");
/** 删除申请原因（deleteFlow 模式提交） */
const deleteReason = ref("");
const flowData = ref<FlowFormData | null>(null);
/** 发起/流程编辑/无实例详情的表单元数据：与 flowData 互斥，二者择一作为表单与字段权限来源 */
const startForm = ref<BizStartForm | null>(null);
/** 新增实景草稿容器ID（prepareDraft 返回，上传上下文据此归属附件） */
const draftId = ref<string | null>(null);
/** 无流程实例的详情数据行（实例详情接口无实例时由 /bizData/get 取回） */
const detailData = ref<Record<string, any> | null>(null);
const rendererKey = ref(0);
const recordsRefreshToken = ref(0);

const rendererRef = ref<InstanceType<typeof PageRenderer>>();
/** 视图表单实时值镜像：字段权限动态条件按此求值 */
const rendererData = reactive<Record<string, any>>({});

/** 处理意见草稿（HTML，与 PC 同构）：处理意见弹层与退回/转办等操作弹层共用 */
const commentDraft = ref("");
const commentVisible = ref(false);
const hasCommentDraft = computed(() => !isEmptyFlowComment(commentDraft.value));
/** 底部操作栏：量测高度用，供处理意见弹层让出底边 */
const actionBarRef = ref<HTMLElement>();
/** 操作栏实测高度（随按钮样式/横竖屏/安全区变化），弹层底边停在其上沿 */
const actionBarHeight = ref(0);
/** 处理意见弹层 z-index 1990：低于操作栏 1995，其余 Vant 弹层仍为 2001+；显式传值不消耗全局计数 */
const commentPopupStyle = computed(() => ({ height: "62%", bottom: `${actionBarHeight.value}px` }));
/** 处理意见编辑器实例：清空时需调用 reset() 才能中止在途图片上传（草稿本就为空时置空不会触发其 watch） */
const commentEditorRef = ref<{ reset: () => void }>();

const moreSheetVisible = ref(false);

/** 同实例多待办：切换面板开关与候选项 */
const taskSwitchVisible = ref(false);
const pendingTaskActions = computed(() =>
  (flowData.value?.myPendingTasks ?? []).map(task => ({ name: task.nodeName || String(task.id), taskId: task.id }))
);

/** 选择待办：只重载表单，不改变 URL */
async function onPendingTaskSelect(action: any) {
  taskSwitchVisible.value = false;
  if (!action?.taskId) return;
  loading.value = true;
  try {
    await loadInstanceDetail(currentInstanceId.value, String(action.taskId));
  } finally {
    loading.value = false;
  }
}

const operateDialog = reactive({
  visible: false,
  submitting: false,
  action: "" as "" | OperateAction,
  /** 退回目标节点ID（仅退回且候选多于一个时由用户选择） */
  targetNodeId: ""
});

/** 当前节点的退回候选目标（服务端下发；候选唯一时直接退回，无需选择） */
const rejectTargetOptions = computed<FlowRejectTarget[]>(() => flowData.value?.rejectTargets ?? []);

const transferUserId = ref("");
const operateUserIds = ref<string[]>([]);

const conflictDiff = reactive({
  visible: false,
  items: [] as { fieldKey: string; fieldName: string; mine: any; current: any }[]
});

// ==================== query 参数 ====================

const instanceIdQuery = computed(() => (route.query.instanceId as string) || "");
const modelIdQuery = computed(() => (route.query.modelId as string) || "");
const dataIdQuery = computed(() => (route.query.id as string) || "");
const businessIdQuery = computed(() => (route.query.businessId as string) || "");
const workflowIdQuery = computed(() => (route.query.workflowId as string) || "");
//业务列表配置的新增页标题模板（支持 {businessName} 等变量，仅 create 模式消费）
const createFormTitleQuery = computed(() => (route.query.createFormTitle as string) || "");
const detailViewCode = computed(() => (route.query.detailViewCode as string) || "");
const detailViewVersion = computed(() => (route.query.detailViewVersion as string) || "");

/** 主表模型ID：运行态行/发起表单响应优先，URL 参数兜底（未配工作流的新增只从响应回带模型ID） */
const modelId = computed(() => flowData.value?.modelId || startForm.value?.modelId || modelIdQuery.value);

const currentTaskId = computed(() => flowData.value?.myTaskId || "");
const currentInstanceId = computed(() => flowData.value?.instanceId || "");

/** 上传上下文：新增走附件草稿容器；流程实例下的附件归属由后端反查数据行（与 PC 办理页同一口径） */
const uploadContext = computed<UploadContext | null>(() => {
  if (pageMode.value === "create") {
    return draftId.value ? { type: "BIZ_DATA_DRAFT", id: draftId.value, modelId: modelId.value || undefined } : null;
  }
  if (flowData.value?.instanceId) {
    return { type: "FLOW", id: flowData.value.instanceId, modelId: modelId.value || undefined };
  }
  const dataId = flowData.value?.dataId || dataIdQuery.value;
  if (dataId) return { type: "BIZ_DATA", id: dataId, modelId: modelId.value || undefined };
  return null;
});
provideUploadContext(uploadContext);

// ==================== 派生数据 ====================

const fields = computed<BizDataModelField[]>(() => flowData.value?.fields ?? startForm.value?.fields ?? []);
const autoFields = computed(() => autoFormFields(fields.value));

const savedBaseline = ref<Record<string, any> | null>(null);
const savedVersion = ref<string | null>(null);
const initialData = computed(
  () => savedBaseline.value ?? flowData.value?.data ?? detailData.value ?? startForm.value?.data ?? {}
);
const baselineVersion = computed(
  () =>
    savedVersion.value ??
    (flowData.value?.version == null ? null : String(flowData.value.version)) ??
    (detailData.value?.version == null ? null : String(detailData.value.version)) ??
    (startForm.value?.dataVersion == null ? null : String(startForm.value.dataVersion))
);

const permSet = computed(() => new Set(flowData.value?.permissions ?? []));
const editableSet = computed(() => new Set(flowData.value?.editableFields ?? []));
const hasFlowContext = computed(() => !!flowData.value?.progress);
const flowDefinition = computed<WorkflowDefinition | null>(
  () => (flowData.value?.progress?.definition as WorkflowDefinition) ?? null
);
const flowStatus = computed<FlowInstanceStatus | null>(
  () => (flowData.value?.progress?.status ?? null) as unknown as FlowInstanceStatus | null
);

const isStartNodeTask = computed(() => {
  const nodeId = flowData.value?.nodeId;
  const nodes = flowDefinition.value?.nodes;
  if (!nodeId || !nodes) return false;
  return nodes.some(node => node.id === nodeId && node.type === "start");
});

/** 开始节点任务来自草稿实例（DRAFT：保存 / 提交 / 删除） */
const isFlowDraftInstance = computed(() => isFlowDraft(flowData.value?.state));

/** 开始节点属性（实时版本行）：删除策略用于删除入口显隐与确认文案 */
const startNodeProps = computed(
  () => (flowDefinition.value?.nodes?.find(node => node.type === "start")?.properties ?? {}) as { deletePolicy?: unknown }
);

/** 开始节点删除入口：与后端 canCancelInstance 同源（草稿排除 never，退回态仅 always 放行） */
const showCancelDraftBtn = computed(() => canDeleteStartTask(flowData.value?.state, startNodeProps.value.deletePolicy));

const pageTitle = computed(() => {
  if (flowData.value?.title) return flowData.value.title;
  if (pageMode.value === "create") {
    const template = createFormTitleQuery.value.trim();
    if (!template) return "新增业务数据";
    const rendered = renderTitleTemplate(template, {
      businessName: startForm.value?.businessName ?? "",
      userName: userStore.userInfo?.userName ?? "",
      userRealName: userStore.userInfo?.name ?? ""
    }).trim();
    return rendered || "新增业务数据";
  }
  if (pageMode.value === "flowEdit") return "编辑业务数据";
  if (pageMode.value === "deleteFlow") return "删除业务数据";
  return pageMode.value === "task" ? "流程办理" : "流程详情";
});

const stateInfo = computed(() => (flowData.value?.state ? FLOW_STATE_MAP[flowData.value.state] : null));

/** 新增 / 流程编辑（表单可写模式） */
const isEditableMode = computed(() => pageMode.value === "create" || pageMode.value === "flowEdit");
/**
 * 删除流程审批展示标记：本实例为删除业务数据的流程（task 办理态或 detail 查看态）。
 * 命中时只展示删除提示与原因，不渲染业务表单（后端已不下发数据/schema/权限）。
 */
const isDeleteFlowReview = computed(
  () => !!flowData.value?.deleteFlow && (pageMode.value === "task" || pageMode.value === "detail")
);
/** 底部操作栏：办理态有数据即显示；新增/流程编辑须有可编辑视图且已绑定工作流；删除发起恒显示 */
const showActionBar = computed(() => {
  if (loading.value) return false;
  if (pageMode.value === "task") return !!flowData.value;
  if (pageMode.value === "deleteFlow") return true;
  if (isEditableMode.value) return !!renderSchema.value && !!workflowIdQuery.value;
  return false;
});

const stateTagType = computed<"primary" | "success" | "warning" | "danger" | "default">(() => {
  switch (stateInfo.value?.type) {
    case "success":
      return "success";
    case "warning":
      return "warning";
    case "danger":
      return "danger";
    case "primary":
      return "primary";
    default:
      return "default";
  }
});

/** 编辑流程在途提示：审批中的修改尚未写入正式数据 */
const pendingEditHint = computed(() => {
  if (!flowData.value?.pendingEdit) return "";
  if (pageMode.value === "task") return "以下为审批中的修改内容，通过后生效";
  if (pageMode.value === "detail") return "修改审批中：当前显示正式数据，通过后生效";
  return "";
});

/** 标签页：流程图/处理意见仅流程上下文下出现；数据变更按有无记录出现 */
const tabs = computed(() => {
  const items: { name: "form" | "flow" | "records" | "changes"; label: string }[] = [{ name: "form", label: "表单" }];
  if (hasFlowContext.value) {
    items.push({ name: "flow", label: "流程图" }, { name: "records", label: "处理意见" });
  }
  if (hasChanges.value) items.push({ name: "changes", label: "数据变更" });
  return items;
});

/** 页签下划线宽度：撑满当前页签（页签均分或按文字宽度保底时都跟随实际宽度） */
const tabsRef = ref<ComponentPublicInstance>();
const tabsLineWidth = ref<number>();

function syncTabsLineWidth() {
  const root = tabsRef.value?.$el as HTMLElement | undefined;
  const activeTabEl = root?.querySelector<HTMLElement>(".van-tab--active");
  tabsLineWidth.value = activeTabEl ? activeTabEl.getBoundingClientRect().width : undefined;
}

const visibleAutoFields = computed(() => autoFields.value.filter(f => !fieldHidden(f.fieldKey)));

function hasPerm(perm: string): boolean {
  return permSet.value.has(perm);
}

// ==================== 数据变更探测 ====================

const changesTotal = ref(0);
const hasChanges = computed(() => changesTotal.value > 0);

// 页签数量与当前页签变化后重新量测下划线宽度（流程图/处理意见/数据变更页签随数据加载出现）
watch([activeTab, tabs], () => void nextTick(syncTabsLineWidth));
const changeModelId = computed(() => flowData.value?.modelId ?? modelIdQuery.value);
const changeDataId = computed(() => flowData.value?.dataId ?? dataIdQuery.value);

async function probeChanges() {
  const modelId = changeModelId.value;
  const dataId = changeDataId.value;
  if (!modelId || !dataId) {
    changesTotal.value = 0;
    return;
  }
  try {
    const { data } = await bizDataApi().changes({
      modelId: String(modelId),
      dataId: String(dataId),
      pageNum: 1,
      pageSize: 1
    });
    changesTotal.value = Number(data?.total ?? 0);
  } catch {
    changesTotal.value = 0;
  }
}

// ==================== 字段权限（与 PC 同一套纯逻辑） ====================

/** 当前生效的字段权限配置：发起/流程编辑取开始节点配置（getStartForm 下发），任务/详情取当前节点配置 */
const fieldPerm = computed(() => {
  if (pageMode.value === "create" || pageMode.value === "flowEdit") return startForm.value?.fieldPerm ?? null;
  return flowData.value?.fieldPerm ?? null;
});
const fieldPermRoleCodes = computed<string[]>(() => {
  if (pageMode.value === "create" || pageMode.value === "flowEdit") return startForm.value?.fieldPermRoleCodes ?? [];
  return flowData.value?.fieldPermRoleCodes ?? [];
});
const fieldTypes = computed<FieldTypes>(() => {
  const map: FieldTypes = {};
  for (const f of fields.value) map[f.fieldKey] = f.type;
  return map;
});
const permDeps = computed(() => collectPermDeps(fieldPerm.value));

const permCtx = computed<Record<string, unknown>>(() => {
  const picked: Record<string, any> = {};
  for (const key of permDeps.value) {
    if (key in rendererData) picked[key] = rendererData[key];
    else picked[key] = initialData.value?.[key];
  }
  return normalizeBizData(picked, fields.value);
});

/** 字段权限求值模式：不可用/删除申请页不渲染可编辑表单，统一按详情只读口径求值 */
const permPageMode = computed<FlowPageMode>(() => {
  switch (pageMode.value) {
    case "task":
    case "detail":
    case "create":
    case "flowEdit":
    case "modelMissing":
      return pageMode.value;
    default:
      return "detail";
  }
});

const fieldPermCtx = computed<FieldPermContext>(() => ({
  mode: permPageMode.value,
  perm: fieldPerm.value,
  roleCodes: fieldPermRoleCodes.value,
  ctx: permCtx.value,
  types: fieldTypes.value
}));

const permSnapshot = computed<FieldPermSnapshot | null>(() => {
  const src = flowData.value?.schema;
  return buildFieldPermSnapshot(fieldPermCtx.value, fields.value, src?.components);
});

const permStateKey = computed(() => (permSnapshot.value ? JSON.stringify(permSnapshot.value) : ""));

function fieldHidden(fieldKey: string): boolean {
  return isFieldHiddenByPerm(fieldPermCtx.value, fieldKey);
}

const billNoFields = computed(() => new Set(fields.value.filter(f => f.type === "BILL_NO").map(f => f.fieldKey)));
/** 计算字段key集合：服务端在写库前重算覆盖，页面恒只读且不进提交载荷 */
const calcFieldKeys = computed(() => new Set(fields.value.filter(f => f.calcEnabled === true).map(f => f.fieldKey)));
const FLOW_TITLE_FIELD = "flow_title";

const renderSchema = computed<PageSchema | null>(() => {
  const src = flowData.value?.schema ?? startForm.value?.schema ?? null;
  if (!src) return null;
  const cloned = JSON.parse(JSON.stringify(src)) as PageSchema;
  // 独立页自带滚动，关闭页面级下拉刷新避免手势冲突
  cloned.pageProps = { ...(cloned.pageProps ?? {}), pullRefresh: false };
  const stateKey = permStateKey.value;
  const snapshot = stateKey ? (JSON.parse(stateKey) as FieldPermSnapshot) : null;
  applyFieldPermToSchema(cloned.components ?? [], snapshot, {
    permCtx: fieldPermCtx.value,
    billNoFields: billNoFields.value,
    flowTitleField: FLOW_TITLE_FIELD,
    editableFields: editableSet.value,
    lockedFields: calcFieldKeys.value
  });
  return cloned;
});

function onRendererChange() {
  Object.assign(rendererData, rendererRef.value?.getData());
}

function resetRendererData(source?: Record<string, any> | null) {
  for (const key of Object.keys(rendererData)) delete rendererData[key];
  Object.assign(rendererData, source ?? initialData.value);
}

/**
 * 业务视图「表单数据加载完成」事件：数据回填后由本页主动触发（移动端宿主）。
 * 与 PC 同一 helper：nextTick 等新实例挂载、token 防快速切换串号。
 */
const fireDataLoaded = createBizDataLoadedTrigger({
  getRenderer: () => rendererRef.value,
  getSnapshot: source => ({
    data: source ?? initialData.value,
    pageMode: pageMode.value,
    businessId: flowData.value?.businessId ?? businessIdQuery.value,
    dataId: flowData.value?.dataId ?? dataIdQuery.value,
    instanceId: flowData.value?.instanceId ?? instanceIdQuery.value,
    taskId: flowData.value?.myTaskId || "",
    device: "mobile"
  })
});

function initFormState(source?: Record<string, any> | null) {
  savedBaseline.value = null;
  savedVersion.value = null;
  resetRendererData(source);
  void fireDataLoaded(source);
}

function advanceBaseline(dirty: Record<string, any>, version?: string | number | null) {
  savedBaseline.value = { ...initialData.value, ...dirty };
  if (version != null) savedVersion.value = String(version);
}

function insertedNewSubRows(dirty: Record<string, any>): boolean {
  const subKeys: string[] = flowData.value?.subModelKeys ?? startForm.value?.subModelKeys ?? [];
  return subKeys.some(
    key => Array.isArray(dirty[key]) && dirty[key].some((row: any) => row == null || row.id == null || row.id === "")
  );
}

// ==================== 数据加载 ====================

/**
 * 归一实例页路由：只保留实例ID（查看人展示用的详情视图编码/版本跟随保留），
 * 页面身份与业务上下文均由实例接口回带，URL 不再承载 mode。
 *
 * @param instanceId 目标流程实例ID
 */
function normalizeInstanceRoute(instanceId = currentInstanceId.value) {
  if (!instanceId) return;
  if (route.query.instanceId === instanceId && !route.query.mode) return;
  const query: Record<string, string> = { instanceId };
  if (detailViewCode.value) query.detailViewCode = detailViewCode.value;
  if (detailViewVersion.value) query.detailViewVersion = detailViewVersion.value;
  void router.replace({ path: "/mobileFlowForm", query });
}

/**
 * 加载实例表单页：审批态还是查看态由服务端判定（当前登录人在本实例还有待办即审批态）。
 *
 * @param instanceId 流程实例ID
 * @param taskId     指定办理的待办任务（同实例多条待办切换用，缺省取服务端给出的最新一条）
 */
async function loadInstanceDetail(instanceId: string, taskId?: string) {
  commentDraft.value = "";
  const { data } = await flowApi().instanceDetail({
    instanceId,
    device: "mobile",
    detailViewCode: detailViewCode.value || undefined,
    detailViewVersion: detailViewVersion.value || undefined,
    taskId: taskId || undefined
  });
  normalizeInstanceRoute(instanceId);
  flowData.value = data;
  if (data?.modelMissing) {
    changesTotal.value = 0;
    pageMode.value = "modelMissing";
    return;
  }
  pageMode.value = data?.mode === "task" ? "task" : "detail";
  activeTab.value = "form";
  rendererKey.value++;
  recordsRefreshToken.value++;
  initFormState(data?.data);
  void probeChanges();
}

async function loadDetailByData() {
  const { data: summary } = await flowApi().instanceByData({ modelId: modelId.value, dataId: dataIdQuery.value });
  if (summary?.myPendingTaskId && summary.instanceId) {
    // 当前用户有待办：URL 归一为实例入口，页面身份交给服务端判定
    normalizeInstanceRoute(summary.instanceId);
    await loadInstanceDetail(summary.instanceId, summary.myPendingTaskId);
    return;
  }
  if (summary?.instanceId) {
    await loadInstanceDetail(summary.instanceId);
    return;
  }
  //无流程实例：只读展示业务数据；表单元数据与变更探测并行（供「数据变更」页签显隐）
  pageMode.value = "detail";
  const [res] = await Promise.all([
    bizDataApi().get({ modelId: modelId.value, id: dataIdQuery.value }),
    probeChanges()
  ]);
  detailData.value = res.data ?? null;
  if (businessIdQuery.value) {
    const { data } = await bizDataApi().getStartForm({ businessId: businessIdQuery.value });
    startForm.value = data ?? null;
    //业务组件配置了详情视图则覆盖自动表单 schema（未配置/视图失效时维持自动表单）
    const detailSchema = await loadDetailViewSchema();
    if (detailSchema && startForm.value) startForm.value.schema = detailSchema;
  }
  rendererKey.value++;
  initFormState(res.data ?? null);
}

/**
 * 详情视图 schema（无流程实例的详情展示、未配工作流的新增表单）：取业务组件配置的详情视图（编码+版本，缺省最新）。
 * 走 /bizData/getViewSchema 运行态接口（page/get/start 任一权限即可），未配置/失效/失败时返回 null 由调用方回落。
 */
async function loadDetailViewSchema(): Promise<PageSchema | null> {
  if (!detailViewCode.value || !businessIdQuery.value) return null;
  try {
    const { data } = await bizDataApi().getViewSchema({
      businessId: businessIdQuery.value,
      code: detailViewCode.value,
      version: detailViewVersion.value ? Number(detailViewVersion.value) : undefined
    });
    return data ?? null;
  } catch {
    return null;
  }
}

/** 新增：开始节点表单元数据（移动视图优先，未配置回落 PC 视图）+ 附件草稿容器 */
async function loadCreate() {
  // 系统不允许无工作流直接新增：未绑定工作流时直接置为不可用，不请求表单也不允许提交
  if (!workflowIdQuery.value) {
    pageMode.value = "unavailable";
    unavailableHint.value = "当前入口未绑定工作流，系统不允许无工作流直接新增业务数据，请联系管理员配置工作流";
    return;
  }
  pageMode.value = "create";
  const { data } = await bizDataApi().getStartForm({
    businessId: businessIdQuery.value,
    workflowId: workflowIdQuery.value,
    device: "mobile"
  });
  startForm.value = data ?? null;
  //附件草稿容器：模型ID可能只随响应下发（URL 未带），须先取元数据再建草稿
  const mId = startForm.value?.modelId || modelIdQuery.value;
  if (mId) {
    const { data: draft } = await commonApi().prepareDraft({ businessId: businessIdQuery.value, modelId: mId });
    if (draft) draftId.value = draft;
  }
  rendererKey.value++;
  initFormState();
}

/** 流程编辑：现有数据 + 开始节点字段权限（提交即落库进审批，dataVersion 作乐观锁基线） */
async function loadFlowEdit() {
  if (!workflowIdQuery.value || !dataIdQuery.value) {
    pageMode.value = "unavailable";
    unavailableHint.value = "缺少工作流或业务数据，无法发起编辑流程";
    return;
  }
  pageMode.value = "flowEdit";
  const { data } = await bizDataApi().getStartForm({
    businessId: businessIdQuery.value,
    workflowId: workflowIdQuery.value,
    dataId: dataIdQuery.value,
    device: "mobile"
  });
  startForm.value = data ?? null;
  rendererKey.value++;
  initFormState(data?.data);
}

/**
 * 删除流程发起：加载删除工作流（校验工作流可用），页面只填删除原因。
 * 未配置工作流/缺数据直接置不可用，不提供提交入口。
 */
async function loadDeleteFlow() {
  if (!workflowIdQuery.value || !dataIdQuery.value) {
    pageMode.value = "unavailable";
    unavailableHint.value = "缺少删除工作流或业务数据，无法发起删除申请";
    return;
  }
  pageMode.value = "deleteFlow";
  const { data } = await bizDataApi().getStartForm({
    businessId: businessIdQuery.value,
    workflowId: workflowIdQuery.value,
    dataId: dataIdQuery.value,
    device: "mobile"
  });
  startForm.value = data ?? null;
  rendererKey.value++;
  initFormState(data?.data);
}

/**
 * 提交删除申请：数据在途校验（RUNNING/REJECTED）由后端统一把关，存在在途流程即拒绝发起。
 * 成功后进入审批并返回来源页，业务数据在审批通过前保持不变。
 */
async function handleDeleteSubmit() {
  if (actionLoading.value) return;
  if (!workflowIdQuery.value) {
    Message.warning("当前入口未配置删除工作流，无法提交");
    return;
  }
  submitting.value = true;
  try {
    //「由上一节点指定人员」：删除提交将到达的 prev 人工节点先弹窗选人，取消=终止本次提交
    const nextAssignees = await promptPrevAssignees({
      workflowId: workflowIdQuery.value,
      modelId: modelId.value,
      dataId: dataIdQuery.value
    });
    if (nextAssignees === null) return;
    await bizDataApi().deleteSubmit({
      modelId: modelId.value,
      dataId: dataIdQuery.value,
      workflowId: workflowIdQuery.value,
      reason: deleteReason.value.trim() || undefined,
      nextAssignees
    });
    Message.success("删除申请已提交");
    closeTaskPage();
  } finally {
    submitting.value = false;
  }
}

// ==================== 表单校验 / 载荷 ====================

function collectRemovedFileIds(): string[] {
  return rendererRef.value?.getRemovedFileIds?.() ?? [];
}

function commitFileRegistry() {
  rendererRef.value?.commitFileRegistry?.();
}

/** 移动端可编辑控件判定：有移动渲染器或属于移动安全 PC 渲染器白名单 */
function isMobileEditableType(type: string): boolean {
  return !!(mobileRendererMap as Record<string, Component>)[type] || !!mobileSafePcRenderers[type];
}

function filterSubRowsForSubmit(subKey: string, rows: any[]): any[] {
  const table = permSnapshot.value?.tables[subKey];
  return filterSubRowsForSubmitByPerm(rows, table, !!fieldPerm.value);
}

function editableForSubmit(fieldKey: string): boolean {
  return editableForSubmitByPerm(fieldPermCtx.value, fieldKey, {
    billNoFields: billNoFields.value,
    flowTitleField: FLOW_TITLE_FIELD,
    editableFields: editableSet.value,
    lockedFields: calcFieldKeys.value
  });
}

function collectDirtyFormData(): Record<string, any> {
  if (!renderSchema.value || !rendererRef.value) return {};
  const raw = rendererRef.value.getData() ?? {};
  return pickDirtyData(raw, initialData.value ?? {}, fields.value, {
    subKeys: flowData.value?.subModelKeys ?? startForm.value?.subModelKeys ?? [],
    editable: editableForSubmit,
    subRowFilter: filterSubRowsForSubmit
  });
}

/**
 * 发起/流程编辑用的全量载荷（无基线可比，也拿不到版本号）。
 * 发起人字段权限：只读/隐藏字段不进载荷（后端按权限拒绝越权键）；未启用权限时 editableForSubmit 恒放行。
 */
function collectFormData(): Record<string, any> {
  const fl = fields.value;
  const subKeys = flowData.value?.subModelKeys ?? startForm.value?.subModelKeys ?? [];
  const pickEditable = (data: Record<string, any>) =>
    Object.fromEntries(Object.entries(data).filter(([key]) => editableForSubmit(key)));
  const raw = rendererRef.value?.getData() ?? {};
  const data = pickEditable(pickMainModelData(normalizeBizData(raw, fl), fl, subKeys));
  for (const key of subKeys) {
    if (Array.isArray(data[key])) data[key] = filterSubRowsForSubmit(key, data[key]);
  }
  return data;
}

function validateSubTableRequired(): string | null {
  if (!fieldPerm.value || !rendererRef.value) return null;
  return validateSubTableRequiredByPerm(permSnapshot.value, rendererRef.value.getData() ?? {});
}

async function validateForm(): Promise<boolean> {
  if (renderSchema.value) {
    try {
      await rendererRef.value?.validate();
    } catch (e: any) {
      activeTab.value = "form";
      if (typeof e?.message === "string" && e.message) Message.warning(e.message);
      return false;
    }
    const unsupported = collectUnsupportedRequired(renderSchema.value.components ?? [], isMobileEditableType);
    if (unsupported.length) {
      activeTab.value = "form";
      Message.warning(`以下必填控件暂不支持移动端编辑：${unsupported.join("、")}`);
      return false;
    }
  }
  const subError = validateSubTableRequired();
  if (subError) {
    activeTab.value = "form";
    Message.warning(subError);
    return false;
  }
  return true;
}

// ==================== 指定处理人（由上一节点指定人员） ====================

interface PrevItem {
  nodeId: string;
  nodeName: string;
  allowMultiple: boolean;
  scope?: FlowPrevAssigneeScope;
  /** 是否展示范围明细（节点配置开关：开=列具体角色/岗位/部门，关=只提示有限定） */
  prevScopeTip: boolean;
  /** 范围明细名称（开关开启时后端下发，按配置顺序） */
  scopeRoleNames?: string[];
  scopePostNames?: string[];
  scopeDeptNames?: string[];
  userIds: string[];
}

const prevDialog = reactive({
  visible: false,
  items: [] as PrevItem[]
});
let prevDialogResolve: ((payload: Record<string, string[]> | null) => void) | null = null;

async function probePrevNodes(params: FlowProbePrevParams): Promise<FlowPrevAssignee[]> {
  try {
    const { data } = await flowApi().probePrevAssignees(params);
    return data ?? [];
  } catch {
    return [];
  }
}

/**
 * 提交前探测并弹窗指定下游 prev 人工节点的处理人。
 *
 * @returns 用户确认的 nextAssignees 载荷；无候选返回 undefined；用户取消返回 null（终止提交）
 */
async function promptPrevAssignees(params: FlowProbePrevParams): Promise<Record<string, string[]> | null | undefined> {
  const candidates = await probePrevNodes(params);
  if (!candidates.length) return undefined;
  return new Promise(resolve => {
    prevDialog.items = candidates.map(c => ({
      nodeId: c.nodeId,
      nodeName: c.nodeName,
      allowMultiple: !!c.allowMultiple,
      scope: c.scope,
      prevScopeTip: c.prevScopeTip === true,
      scopeRoleNames: c.scopeRoleNames,
      scopePostNames: c.scopePostNames,
      scopeDeptNames: c.scopeDeptNames,
      userIds: []
    }));
    prevDialogResolve = resolve;
    prevDialog.visible = true;
  });
}

function settlePrevAssignees(payload: Record<string, string[]> | null) {
  const resolve = prevDialogResolve;
  prevDialogResolve = null;
  prevDialog.visible = false;
  resolve?.(payload);
}

function confirmPrevAssignees() {
  const empty = prevDialog.items.find(item => item.userIds.length === 0);
  if (empty) {
    Message.warning(`请为「${empty.nodeName}」选择处理人`);
    return;
  }
  const payload: Record<string, string[]> = {};
  prevDialog.items.forEach(item => (payload[item.nodeId] = [...item.userIds]));
  settlePrevAssignees(payload);
}

function cancelPrevAssignees() {
  settlePrevAssignees(null);
}

/** 弹框关闭兜底：任何关闭路径都结算挂起的提交 Promise，避免底部按钮永久 loading */
function onPrevDialogShowChange(value: boolean) {
  if (!value) settlePrevAssignees(null);
}

function prevTargetText(userIds: string[]): string {
  return userIds.length ? `已选择 ${userIds.length} 人` : "请选择";
}

/* ==================== 人员选择弹层（共用） ==================== */

const userPicker = reactive({
  show: false,
  title: "选择人员",
  multiple: false,
  limit: 0,
  value: "" as string | string[],
  deptIds: [] as string[],
  postIds: [] as string[],
  roleIds: [] as string[],
  target: "" as "" | "transfer" | "addSign" | "cc" | "prev",
  prevIndex: -1
});

function openUserPicker(config: {
  target: "transfer" | "addSign" | "cc" | "prev";
  title: string;
  multiple: boolean;
  value: string | string[];
  deptIds?: string[];
  postIds?: string[];
  roleIds?: string[];
  prevIndex?: number;
}) {
  userPicker.target = config.target;
  userPicker.title = config.title;
  userPicker.multiple = config.multiple;
  userPicker.limit = 0;
  userPicker.value = config.value;
  userPicker.deptIds = config.deptIds ?? [];
  userPicker.postIds = config.postIds ?? [];
  userPicker.roleIds = config.roleIds ?? [];
  userPicker.prevIndex = config.prevIndex ?? -1;
  userPicker.show = true;
}

function onUserPickerConfirm(value: string | string[]) {
  const ids = Array.isArray(value) ? value.filter(Boolean) : value ? [value] : [];
  switch (userPicker.target) {
    case "transfer":
      transferUserId.value = ids[0] ?? "";
      break;
    case "addSign":
    case "cc":
      operateUserIds.value = ids;
      break;
    case "prev":
      if (userPicker.prevIndex >= 0 && prevDialog.items[userPicker.prevIndex]) {
        prevDialog.items[userPicker.prevIndex].userIds = ids;
      }
      break;
    default:
      break;
  }
}

function openOperateUserPicker() {
  if (operateDialog.action === "transfer") {
    openUserPicker({ target: "transfer", title: "选择转办人", multiple: false, value: transferUserId.value });
    return;
  }
  if (operateDialog.action === "addSign" || operateDialog.action === "cc") {
    openUserPicker({
      target: operateDialog.action,
      title: operateDialog.action === "addSign" ? "选择加签人" : "选择抄送人",
      multiple: true,
      value: [...operateUserIds.value]
    });
  }
}

function openPrevPicker(index: number) {
  const item = prevDialog.items[index];
  if (!item) return;
  openUserPicker({
    target: "prev",
    title: item.nodeName,
    multiple: item.allowMultiple,
    value: [...item.userIds],
    deptIds: item.scope?.deptIds,
    postIds: item.scope?.postIds,
    roleIds: item.scope?.roleIds,
    prevIndex: index
  });
}

// ==================== 审批动作 ====================

const operateTitle = computed(() => {
  const map: Record<OperateAction, string> = {
    reject: "退回",
    transfer: "转办",
    addSign: "加签",
    cc: "抄送",
    void: "作废"
  };
  return operateDialog.action ? map[operateDialog.action] : "";
});

const commentRequired = computed(() => operateDialog.action === "reject" || operateDialog.action === "void");
const operateNeedsUser = computed(() => ["transfer", "addSign", "cc"].includes(operateDialog.action));

const operateTargetText = computed(() => {
  if (operateDialog.action === "transfer") {
    return transferUserId.value ? "已选择 1 人" : "";
  }
  return operateUserIds.value.length ? `已选择 ${operateUserIds.value.length} 人` : "";
});

/** 动作执行表：与动作表 key 一一对应，避免模板与更多面板写死分支 */
const actionRunners: Record<FlowTaskActionKey, () => void> = {
  approve: () => void handleApprove(),
  reject: () => openOperateDialog("reject"),
  void: () => openOperateDialog("void"),
  save: () => void handleFlowSave(),
  transfer: () => openOperateDialog("transfer"),
  addSign: () => openOperateDialog("addSign"),
  cc: () => openOperateDialog("cc")
};

/** 布尔快照：computed 内读取，v-for 内嵌套 ref 不会被模板自动解包 */
function loadingOf(key: FlowTaskActionKey): boolean {
  return key === "approve" ? submitting.value : key === "save" ? saveLoading.value : false;
}

/** 人工节点按钮全集（固定顺序，与 PC 同口径）；处理意见入口另占 1 个可见位，不计入 */
const taskActions = computed(() =>
  buildFlowTaskActions(hasPerm).map(def => ({ ...def, loading: loadingOf(def.key), run: actionRunners[def.key] }))
);
/** 行内按钮取前 2，其余收进「更多」；无剩余项时不渲染「更多」 */
const inlineTaskActions = computed(() => taskActions.value.slice(0, 2));
const moreTaskActions = computed(() => taskActions.value.slice(2));
const moreSheetActions = computed(() => moreTaskActions.value.map(a => ({ name: a.label, key: a.key })));
/** 「保存」被收进「更多」时，请求中的进度反馈由「更多」触发器承担 */
const moreTriggerLoading = computed(() => saveLoading.value && moreTaskActions.value.some(a => a.key === "save"));

function syncActionBarHeight() {
  actionBarHeight.value = actionBarRef.value?.offsetHeight ?? 0;
}

/** 视口变化：操作栏高度与页签下划线宽度都依赖实际渲染尺寸 */
function syncViewportMetrics() {
  syncActionBarHeight();
  syncTabsLineWidth();
}

function openComment() {
  if (actionLoading.value) return;
  // 二次点击图标即收起（切换语义）
  if (commentVisible.value) {
    commentVisible.value = false;
    return;
  }
  // 必须先量测再打开，否则首帧 bottom:0 会把操作栏遮住
  syncActionBarHeight();
  commentVisible.value = true;
}

/**
 * 操作栏捕获期收口：点提交类按钮/空白处先收起处理意见弹层。
 * 意见图标自身负责开关，捕获期需跳过，否则会变成「先关再开」闪一下又不消失。
 */
function onActionBarClick(event: MouseEvent) {
  if ((event.target as Element | null)?.closest(".bar-comment")) return;
  if (commentVisible.value) commentVisible.value = false;
}

/** 清空并停留：走编辑器 reset() 以中止在途上传，再把草稿置空（空值也兜住红点/badge） */
function clearCommentDraft() {
  commentEditorRef.value?.reset();
  commentDraft.value = "";
}

function openMoreSheet() {
  if (actionLoading.value) return;
  moreSheetVisible.value = true;
}

function onMoreSelect(action: any) {
  moreSheetVisible.value = false;
  if (!action?.key) return;
  moreTaskActions.value.find(a => a.key === action.key)?.run();
}

function openOperateDialog(action: OperateAction) {
  operateDialog.action = action;
  operateUserIds.value = [];
  transferUserId.value = "";
  // 退回目标默认选中第一个候选（多候选弹层内可改；单候选不展示控件但同样带上目标）
  operateDialog.targetNodeId = action === "reject" ? rejectTargetOptions.value[0]?.nodeId || "" : "";
  operateDialog.visible = true;
}

async function submitOperate() {
  const action = operateDialog.action;
  if (!action) return;
  if (commentRequired.value && !hasFlowCommentText(commentDraft.value)) {
    Message.warning("请输入意见");
    return;
  }
  if (action === "transfer" && !transferUserId.value) {
    Message.warning("请选择转办人");
    return;
  }
  if ((action === "addSign" || action === "cc") && operateUserIds.value.length === 0) {
    Message.warning("请选择人员");
    return;
  }
  if (action === "reject" && rejectTargetOptions.value.length > 1 && !operateDialog.targetNodeId) {
    Message.warning("请选择退回目标");
    return;
  }
  const params: FlowOperateParams = {
    taskId: currentTaskId.value,
    instanceId: currentInstanceId.value,
    comment: normalizeFlowComment(commentDraft.value)
  };
  if (action === "transfer") params.assigneeIds = [transferUserId.value];
  if (action === "addSign" || action === "cc") params.assigneeIds = [...operateUserIds.value];
  // 退回目标：候选唯一时也显式带上（后端要求多候选必传，单候选可选）
  if (action === "reject" && operateDialog.targetNodeId) params.targetNodeId = operateDialog.targetNodeId;

  operateDialog.visible = false;
  operateDialog.submitting = true;
  try {
    const { data } = await flowApi()[action](params);
    Message.success("操作成功");
    commentDraft.value = "";
    if (action === "reject" && data === false) {
      // 退回后实例已无我的办理中任务，与 PC 端同口径：关闭页签，关不掉则转只读详情
      closeTaskPage();
      return;
    }
    if (action === "addSign" || action === "cc") {
      await loadInstanceDetail(currentInstanceId.value, currentTaskId.value);
    } else {
      // 退回/转办/作废后本人任务结束：URL 归一为实例入口，按服务端判定重载
      await loadInstanceDetail(currentInstanceId.value);
    }
  } catch {
    // 失败由全局拦截提示；保留草稿供重试
  } finally {
    operateDialog.submitting = false;
  }
}

async function handleApprove() {
  if (submitting.value || saveLoading.value) return;
  if (!(await validateForm())) return;
  const dirty = collectDirtyFormData();
  submitting.value = true;
  try {
    const nextAssignees = await promptPrevAssignees({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty
    });
    if (nextAssignees === null) return;
    const { data } = await flowApi().approve({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty,
      version: baselineVersion.value ?? undefined,
      comment: normalizeFlowComment(commentDraft.value),
      nextAssignees,
      removedFileIds: collectRemovedFileIds()
    });
    commitFileRegistry();
    Message.success("已批准");
    commentDraft.value = "";
    if (data === false) {
      // 实例已无我的办理中任务（办结/下一节点他人），与 PC 端同口径：关闭页签，关不掉则转只读详情
      closeTaskPage();
      return;
    }
    await loadInstanceDetail(currentInstanceId.value);
  } catch (err) {
    await recoverConcurrentModify(err, dirty);
    await recoverFieldPermConflict(err);
  } finally {
    submitting.value = false;
  }
}

async function handleResubmit() {
  if (submitting.value || saveLoading.value) return;
  if (!(await validateForm())) return;
  const dirty = collectDirtyFormData();
  submitting.value = true;
  try {
    const nextAssignees = await promptPrevAssignees({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty
    });
    if (nextAssignees === null) return;
    await flowApi().submit({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty,
      version: baselineVersion.value ?? undefined,
      comment: normalizeFlowComment(commentDraft.value),
      nextAssignees,
      removedFileIds: collectRemovedFileIds()
    });
    commitFileRegistry();
    Message.success(isFlowDraftInstance.value ? "已提交" : "已重新提交");
    commentDraft.value = "";
    await loadInstanceDetail(currentInstanceId.value);
  } catch (err) {
    await recoverConcurrentModify(err, dirty);
    await recoverFieldPermConflict(err);
  } finally {
    submitting.value = false;
  }
}

async function handleFlowSave() {
  if (saveLoading.value) return;
  const dirty = collectDirtyFormData();
  saveLoading.value = true;
  try {
    const { data } = await flowApi().save({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty,
      version: baselineVersion.value ?? undefined,
      removedFileIds: collectRemovedFileIds()
    });
    commitFileRegistry();
    if (insertedNewSubRows(dirty)) {
      await loadInstanceDetail(currentInstanceId.value, currentTaskId.value);
    } else {
      advanceBaseline(dirty, data);
    }
    Message.success("已保存");
  } catch (err) {
    await recoverConcurrentModify(err, dirty);
    await recoverFieldPermConflict(err);
  } finally {
    saveLoading.value = false;
  }
}

// ==================== 新增 / 流程编辑提交 ====================

/**
 * 删除（开始节点任务，DRAFT/REJECTED 由开始节点删除策略决定）：二次确认后返回列表；
 * 新增已入库渠道会连带删除业务数据，确认文案据此区分
 */
async function handleCancelDraft() {
  if (actionLoading.value) return;
  try {
    await Message.confirm(
      flowData.value?.deleteDataOnCancel ? "删除后流程与业务数据均不可恢复，确定删除？" : "删除后不可恢复，确定删除？",
      "删除",
      {
        confirmButtonText: "删除",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  draftDeleting.value = true;
  try {
    await flowApi().cancelDraft({ taskId: currentTaskId.value, instanceId: currentInstanceId.value });
    Message.success("已删除");
    closeTaskPage();
  } finally {
    draftDeleting.value = false;
  }
}

/**
 * 新增「保存」：只落未生效数据并生成 DRAFT 实例（不做必填校验）。
 * 成功后原地切到该草稿的开始节点办理态（同路由仅 query 变化不会重挂载）。
 */
async function handleCreateSave() {
  if (actionLoading.value) return;
  if (!workflowIdQuery.value) {
    Message.warning("当前入口未配置工作流，无法保存草稿");
    return;
  }
  saveLoading.value = true;
  try {
    const { data: result } = await bizDataApi().saveDraft({
      businessId: businessIdQuery.value,
      workflowId: workflowIdQuery.value,
      data: collectFormData(),
      sourceDraftId: draftId.value ?? undefined,
      removedFileIds: collectRemovedFileIds()
    });
    commitFileRegistry();
    Message.success("已保存草稿");
    if (!result?.instanceId) return;
    startForm.value = null;
    draftId.value = null;
    await loadInstanceDetail(String(result.instanceId), result.taskId ? String(result.taskId) : undefined);
  } finally {
    saveLoading.value = false;
  }
}

async function handleCreateSubmit() {
  await doCreate();
}

/** 新增提交：必须携带工作流（系统不允许无工作流直接新增），保存并同事务发起流程 */
async function doCreate() {
  if (actionLoading.value) return;
  // 无工作流一律拒绝：直接生效场景应配置无审批工作流，而不是绕过流程
  if (!workflowIdQuery.value) {
    Message.warning("当前入口未配置工作流，无法提交");
    return;
  }
  if (!(await validateForm())) return;
  submitting.value = true;
  try {
    const formData = collectFormData();
    //发起流程：「由上一节点指定人员」从开始节点探测，取消=终止本次提交
    const preset = await promptPrevAssignees({ workflowId: workflowIdQuery.value, data: formData });
    if (preset === null) return;
    if (!submitRequestId.value) {
      submitRequestId.value = crypto.randomUUID();
    }
    const { data: result } = await bizDataApi().save({
      modelId: modelId.value,
      requestId: submitRequestId.value,
      data: formData,
      startFlow: { workflowId: workflowIdQuery.value, nextAssignees: preset },
      draftId: draftId.value ?? undefined,
      removedFileIds: collectRemovedFileIds()
    });
    submitRequestId.value = "";
    commitFileRegistry();
    Message.success(result?.billNo ? `保存成功，单据号：${result.billNo}` : "保存成功");
    //返回来源页（业务列表），页面重新可见信号会触发列表回到第一页重取
    goBack();
  } finally {
    submitting.value = false;
  }
}

/** 提交流程编辑：保存改动并发起编辑流程（提交即落库进审批，成功后返回来源页） */
async function handleFlowEditSubmit() {
  if (submitting.value || saveLoading.value) return;
  if (!(await validateForm())) return;
  submitting.value = true;
  try {
    const formData = collectFormData();
    //「由上一节点指定人员」：本次编辑将到达的 prev 人工节点先弹窗选人，取消=终止本次提交
    const nextAssignees = await promptPrevAssignees({
      workflowId: workflowIdQuery.value,
      modelId: modelId.value,
      dataId: dataIdQuery.value,
      data: formData
    });
    if (nextAssignees === null) return;
    await bizDataApi().editSubmit({
      modelId: modelId.value,
      dataId: dataIdQuery.value,
      workflowId: workflowIdQuery.value,
      data: formData,
      version: baselineVersion.value ?? undefined,
      nextAssignees,
      removedFileIds: collectRemovedFileIds()
    });
    commitFileRegistry();
    Message.success("提交成功");
    //返回来源页（业务列表/详情），页面重新可见信号触发来源页重新拉取，可直接看到最新审批状态
    goBack();
  } catch (err) {
    if (await recoverFlowEditConcurrentModify(err)) return;
    throw err;
  } finally {
    submitting.value = false;
  }
}

// ==================== 冲突恢复 ====================

const FIELD_PERM_CONFLICT_TITLE = "字段权限冲突";
const CONCURRENT_MODIFY_TITLE = "数据已被他人修改";
const CONFLICT_STASH_PREFIX = "bizForm:concurrent-conflict:";

function stashConflictDirty(taskId: string, dirty: Record<string, any>) {
  try {
    sessionStorage.setItem(CONFLICT_STASH_PREFIX + taskId, JSON.stringify(dirty));
  } catch {
    // 隐私模式/超配额：退化为普通重载，不弹差异对照
  }
}

function takeConflictStash(taskId: string): Record<string, any> | null {
  const key = CONFLICT_STASH_PREFIX + taskId;
  const raw = sessionStorage.getItem(key);
  sessionStorage.removeItem(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, any>) : null;
  } catch {
    return null;
  }
}

/**
 * 字段权限冲突恢复：重载任务拿到最新权限（错误内容由全局通知展示）。
 *
 * @returns true 表示该错误已识别并处理
 */
async function recoverFieldPermConflict(err: unknown): Promise<boolean> {
  if ((err as Result | null)?.title !== FIELD_PERM_CONFLICT_TITLE) return false;
  const taskId = currentTaskId.value;
  if (!taskId) return true;
  try {
    await Message.confirm("节点字段权限已更新，重新加载表单后才能继续操作", FIELD_PERM_CONFLICT_TITLE, {
      confirmButtonText: "重新加载",
      cancelButtonText: "稍后"
    });
  } catch {
    return true;
  }
  await loadInstanceDetail(currentInstanceId.value, taskId);
  return true;
}

/**
 * 并发修改冲突恢复：先暂存脏字段再重载，重载后逐项对照（我的值 / 当前值）。
 *
 * @param err   接口错误体
 * @param dirty 本次被拒的脏字段载荷
 * @returns true 表示该错误已识别并处理
 */
async function recoverConcurrentModify(err: unknown, dirty: Record<string, any>): Promise<boolean> {
  if ((err as Result | null)?.title !== CONCURRENT_MODIFY_TITLE) return false;
  const taskId = currentTaskId.value;
  if (!taskId) return true;
  let refill = true;
  try {
    await Message.confirm("本次改动与他人改动撞了同一字段，重新加载后才能继续提交", CONCURRENT_MODIFY_TITLE, {
      confirmButtonText: "重新加载并对照差异",
      cancelButtonText: "放弃我的修改"
    });
  } catch {
    refill = false;
  }
  if (refill) stashConflictDirty(taskId, dirty);
  await loadInstanceDetail(currentInstanceId.value, taskId);
  if (refill) showConflictDiff(taskId);
  return true;
}

/**
 * 并发冲突恢复（流程编辑）：他人改动撞了同字段时，用户确认后重载表单（冲突字段已由全局错误通知点名）。
 * 编辑发起场景不做逐项对照，与 PC 同口径。
 *
 * @param err 接口错误体
 * @returns true 表示该错误已识别并处理
 */
async function recoverFlowEditConcurrentModify(err: unknown): Promise<boolean> {
  if ((err as Result | null)?.title !== CONCURRENT_MODIFY_TITLE) return false;
  try {
    await Message.confirm("本次改动与他人改动撞了同一字段，重新加载表单查看最新数据", CONCURRENT_MODIFY_TITLE, {
      confirmButtonText: "重新加载",
      cancelButtonText: "稍后"
    });
  } catch {
    return true;
  }
  await loadFlowEdit();
  return true;
}

function showConflictDiff(taskId: string) {
  const dirty = takeConflictStash(taskId);
  if (!dirty) return;
  const current = initialData.value ?? {};
  const nameByKey = new Map(fields.value.map(f => [f.fieldKey, f.name]));
  conflictDiff.items = Object.entries(dirty).map(([key, value]) => ({
    fieldKey: key,
    fieldName: nameByKey.get(key) ?? key,
    mine: value,
    current: current[key]
  }));
  conflictDiff.visible = conflictDiff.items.length > 0;
}

/** 把「我的值」写回表单：基线仍是重载后的现值，写回后这些字段会重新被判为脏 */
function applyConflictValues() {
  const data: Record<string, any> = {};
  conflictDiff.items.forEach(item => (data[item.fieldKey] = item.mine));
  rendererRef.value?.setData(data);
  Object.assign(rendererData, data);
  conflictDiff.visible = false;
  Message.success("已填回表单，请确认后重新提交");
}

// ==================== 展示辅助 ====================

function formatDisplay(value: any): string {
  if (value === null || value === undefined || value === "") return "--";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (Array.isArray(value)) return value.length ? value.join("、") : "--";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function goBack() {
  const back = (window.history.state as { back?: string } | null)?.back;
  if (back) router.back();
  else router.replace("/");
}

/**
 * 本人已无办理中任务后的去向：优先关闭页签（与 PC 端一致）。
 * window.close() 只能关闭脚本打开的页签；关闭失败时受限待办会话原地转只读详情——
 * 受限会话仅放行办理页，返回会被守卫拦截并停在失效的办理态（仍可点审批/退回，只能靠后端报错兜住）。
 */
function closeTaskPage() {
  const instanceId = currentInstanceId.value;
  window.close();
  setTimeout(() => {
    if (isTodoSession() && instanceId) {
      // 受限待办会话无处可退：原地重载实例页，无待办时服务端返回只读详情口径
      void loadInstanceDetail(instanceId);
      return;
    }
    goBack();
  }, 150);
}

// ==================== 初始化 ====================

onMounted(async () => {
  window.addEventListener("resize", syncViewportMetrics);
  syncTabsLineWidth();
  loading.value = true;
  try {
    const mode = (route.query.mode as string) || "";
    if (mode === "create") {
      if (!businessIdQuery.value) {
        pageMode.value = "unavailable";
        unavailableHint.value = "缺少业务参数";
        return;
      }
      await loadCreate();
      return;
    }
    if (mode === "flowEdit") {
      if (!businessIdQuery.value || !dataIdQuery.value) {
        pageMode.value = "unavailable";
        unavailableHint.value = "缺少业务或数据参数";
        return;
      }
      await loadFlowEdit();
      return;
    }
    if (mode === "deleteFlow") {
      if (!businessIdQuery.value || !dataIdQuery.value) {
        pageMode.value = "unavailable";
        unavailableHint.value = "缺少业务或数据参数";
        return;
      }
      await loadDeleteFlow();
      return;
    }
    if (instanceIdQuery.value) {
      // 实例入口：审批还是查看由服务端按「我是否还有该实例待办」判定
      await loadInstanceDetail(instanceIdQuery.value);
      return;
    }
    if (modelIdQuery.value && dataIdQuery.value) {
      // 业务数据入口（列表「详情」）：有实例转实例入口，无实例只读展示数据
      await loadDetailByData();
      return;
    }
    pageMode.value = "unavailable";
    unavailableHint.value = "缺少流程实例或业务数据参数，无法打开页面";
  } catch (err) {
    // 加载失败（无权限/数据不存在/接口异常）：降级为不可用页，禁止任何提交
    pageMode.value = "unavailable";
    unavailableHint.value = "表单加载失败或无权访问该业务数据，请返回后重试";
    console.warn("[mobile-flow-form] 页面加载失败", err);
  } finally {
    loading.value = false;
  }
});

onUnmounted(() => {
  window.removeEventListener("resize", syncViewportMetrics);
});
</script>

<style scoped lang="scss">
.mobile-flow-form {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  background: #f7f8fa;
}

.flow-tabs {
  flex-shrink: 0;
  background: #fff;

  // 页签占满宽度均分，文字宽度为最低宽度（不换行不截断）；窄屏放不下时整条横向滚动
  :deep(.van-tabs__nav--complete) {
    padding-right: 0;
    padding-left: 0;
  }

  :deep(.van-tab) {
    flex: 1 1 0;
    min-width: max-content;
    white-space: nowrap;
  }
}

// 多待办切换条：当前节点名 + 切换提示，点击弹出底部选择面板
.task-switch-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 16px;
  background: #fff;
  border-bottom: 1px solid var(--van-border-color, #ebedf0);
}

.task-switch-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: var(--van-text-color, #323233);
}

.task-switch-hint {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 13px;
  color: var(--van-primary-color, #1989fa);
}

.page-body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.page-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 100%;
  color: #969799;
}

.hint-bar {
  flex-shrink: 0;
}

.pane {
  flex: 1;
  min-height: 0;

  &-scroll {
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }

  &-fill {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
}

.fallback-form {
  padding: 12px 0;
}

.fallback-tip {
  margin-bottom: 12px;
}

.action-bar {
  position: relative;
  /* 高于处理意见弹层(1990)，低于 Vant 其它弹层/提示(2001+)；
     依赖祖先链无 transform/filter/will-change/z-index，改布局祖先(.page-body/.mobile-content)务必回归 */
  z-index: 1995;
  flex-shrink: 0;
  display: flex;
  align-items: stretch;
  padding: 5px 0 calc(5px + env(safe-area-inset-bottom));
  background: #f7f8fa;
  border-top: 1px solid #ebedf0;
  box-sizing: border-box;
}

/* 按钮间竖线：只出现在相邻子项之间（首尾天然无线）；Vant 的 ::before 是点按遮罩，必须用 ::after */
.action-bar > * + *::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 0;
  width: 1px;
  height: 18px;
  margin-top: -9px;
  background: #dcdee0;
  pointer-events: none;
}

/* 处理意见入口：纯图标窄位，不参与主按钮均分 */
.bar-comment {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 44px;
  width: 44px;
  color: #323233;

  &.is-disabled {
    opacity: 0.5;
  }

  &:active {
    opacity: 0.7;
  }
}

/* 文字按钮：去掉 Vant 底色/边框/主色，各占均分宽度 */
.bar-btn {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: 40px;
  margin: 0;
  padding: 0 8px;
  border: none;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  color: #323233;
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;

  :deep(.van-loading__spinner) {
    color: inherit;
  }
}

.bar-more {
  flex: 0 0 48px;
  width: 48px;
  padding: 0;
  color: #646566;
}

.panel {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.panel-body {
  flex: 1;
  min-height: 0;
  padding: 12px 16px 24px;
  overflow-y: auto;
}

.operate-comment {
  margin-top: 8px;
  background: #fff;
  border-radius: 8px;

  .operate-label {
    padding: 10px 16px 4px;
    font-size: 13px;
    color: #646566;
  }
}

.diff-item {
  padding: 10px 0;
  border-bottom: 1px solid #f2f3f5;

  &:last-child {
    border-bottom: none;
  }

  .diff-field {
    margin-bottom: 6px;
    font-size: 14px;
    font-weight: 500;
    color: #323233;
  }

  .diff-row {
    display: flex;
    gap: 8px;
    font-size: 12px;
    line-height: 1.6;

    .diff-label {
      flex-shrink: 0;
      color: #969799;
    }

    .diff-value {
      color: #323233;
      word-break: break-word;

      &.is-current {
        color: #1989fa;
      }
    }
  }
}
</style>
