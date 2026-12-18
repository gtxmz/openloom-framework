<template>
  <div class="manual-panel">
    <el-form :model="formData" label-width="80px" :disabled="disabled">
      <!-- 节点名称 -->
      <el-form-item label="节点名称">
        <el-input v-model="formData.name" placeholder="请输入节点名称" @change="handleNameChange" />
      </el-form-item>

      <!-- 审批人来源 -->
      <el-form-item label="审批人">
        <el-select
          v-model="formData.assigneeType"
          placeholder="选择审批人来源"
          style="width: 100%"
          @change="handleAssigneeTypeChange"
        >
          <el-option label="上级" value="level" />
          <el-option label="模型字段" value="model" />
          <el-option label="自定义" value="custom" />
          <el-option label="由上一节点指定人员" value="prev" />
        </el-select>
      </el-form-item>

      <!-- 逐级审批（仅“上级”来源可见：未达目标等级自动转交其上级，达标者本人审批后节点结束） -->
      <template v-if="formData.assigneeType === 'level'">
        <el-form-item label="逐级审批">
          <el-switch v-model="formData.levelAscend" @change="handleLevelAscendChange" />
          <div class="permission-tip">关闭：仅直属上级审批一次；开启：未达目标等级的审批人审批后自动转交其上级</div>
        </el-form-item>
        <el-form-item v-if="formData.levelAscend" label="目标等级" label-width="100px">
          <el-input-number
            v-model="formData.levelAscendThreshold"
            :min="1"
            :step="1"
            :precision="0"
            style="width: 120px"
          />
          <div class="permission-tip">
            达标者本人审批完成后节点结束；无上级（已到顶）时当级审批后结束；审批等级数值越大级别越高，在人员档案维护（未维护按
            0）；逐级审批固定为或签、逐轮单人推进，完成条件不生效
          </div>
        </el-form-item>
      </template>

      <!-- 自定义审批人（选择“自定义”时显示，可添加角色/岗位/部门/人员） -->
      <template v-if="formData.assigneeType === 'custom'">
        <el-form-item label="角色">
          <SelectRole v-model="formData.customAssignees.roleCodes" value-field="code" :limit="99" :disabled="disabled" placeholder="请选择角色" />
        </el-form-item>
        <el-form-item label="岗位">
          <SelectPost v-model="formData.customAssignees.postCodes" value-field="code" :multiple="true" :disabled="disabled" placeholder="请选择岗位" />
        </el-form-item>
        <el-form-item label="部门">
          <SelectDept v-model="formData.customAssignees.deptCodes" value-field="code" :multiple="true" :disabled="disabled" placeholder="请选择部门" />
        </el-form-item>
        <el-form-item label="人员">
          <SelectUser v-model="formData.customAssignees.accounts" value-field="account" :limit="99" :disabled="disabled" placeholder="请选择人员" />
        </el-form-item>
      </template>

      <!-- 模型字段审批人（选择“模型字段”时显示，仅可选 ID/数组类型字段） -->
      <el-form-item v-if="formData.assigneeType === 'model'" label="模型字段">
        <el-tree-select
          v-model="formData.modelFieldId"
          :data="modelFieldTree"
          placeholder="请选择模型字段"
          default-expand-all
          clearable
          :render-after-expand="false"
          style="width: 100%"
        />
        <div class="permission-tip">仅可选择 ID / 数组(max) / 数组(1000) 类型的字段作为审批人</div>
      </el-form-item>

      <!-- 由上一节点指定人员（选择“由上一节点指定人员”时显示：允许指定多人 + 人员范围三组筛选） -->
      <template v-if="formData.assigneeType === 'prev'">
        <el-form-item label="允许指定多人" label-width="100px">
          <el-switch v-model="formData.allowMultiple" />
          <div class="permission-tip">关闭：提交时弹窗单选一人；开启：弹窗可多选，到位后按本节点审批方式（或签/会签）判定完成</div>
        </el-form-item>
        <el-form-item label="角色">
          <SelectRole v-model="formData.prevAssigneeScope.roleCodes" value-field="code" :limit="99" :disabled="disabled" placeholder="请选择角色（不选不限）" />
        </el-form-item>
        <el-form-item label="岗位">
          <SelectPost v-model="formData.prevAssigneeScope.postCodes" value-field="code" :multiple="true" :disabled="disabled" placeholder="请选择岗位（不选不限）" />
        </el-form-item>
        <el-form-item label="部门">
          <SelectDept v-model="formData.prevAssigneeScope.deptCodes" value-field="code" :multiple="true" :disabled="disabled" placeholder="请选择部门（不选不限）" />
          <div class="permission-tip">
            人员范围（不选=不限）：同时配置角色、岗位、部门时须同时满足（取交集）；同一项多选为任一命中即可；岗位、部门自动包含下级。
          </div>
        </el-form-item>
        <el-form-item label="提示人员范围" label-width="100px">
          <el-switch v-model="formData.prevScopeTip" />
          <div class="permission-tip">开启后选人弹窗列出具体角色/岗位/部门名称；关闭时仅提示存在人员范围、不列明细；未配置范围时不展示。范围筛选与服务端校验照旧生效</div>
        </el-form-item>
      </template>

      <!-- 未匹配到人员时的操作（缺省报错：阻断本次操作并提示） -->
      <el-form-item label="未匹配到人员" label-width="100px">
        <el-radio-group v-model="formData.emptyAssigneeAction">
          <el-radio value="skip">跳过</el-radio>
          <el-radio value="error">报错</el-radio>
        </el-radio-group>
        <div class="permission-tip">报错：阻断本次操作并提示错误；跳过：节点自动放行并通知发起人</div>
      </el-form-item>

      <!-- 审批方式（逐级审批按逐轮单人推进，固定或签） -->
      <el-form-item label="审批方式">
        <el-radio-group v-model="formData.approvalMode">
          <el-radio value="or">或签</el-radio>
          <el-radio value="and" :disabled="levelAscendActive">会签</el-radio>
        </el-radio-group>
        <div v-if="levelAscendActive" class="permission-tip">逐级审批每轮仅一位审批人，审批方式固定为或签</div>
      </el-form-item>

      <!-- 完成条件（或签/会签时显示；逐级审批下禁用） -->
      <el-form-item label="完成条件">
        <div class="completion-config">
          <el-select v-model="formData.completionType" style="width: 120px" :disabled="levelAscendActive">
            <el-option label="指定人数" value="count" />
            <el-option label="指定比例" value="percent" />
          </el-select>
          <el-input-number
            v-model="formData.completionValue"
            :min="1"
            :max="formData.completionType === 'percent' ? 100 : 999"
            style="width: 120px"
            :disabled="levelAscendActive"
          />
          <span class="completion-unit">{{ formData.completionType === "percent" ? "%" : "人" }}</span>
        </div>
        <div class="completion-tip">{{ levelAscendActive ? "逐级审批按逐轮单人推进，完成条件不生效" : completionTip }}</div>
      </el-form-item>

      <!-- 操作权限 -->
      <el-form-item label="操作权限">
        <el-checkbox-group v-model="formData.permissions" class="permission-group">
          <el-checkbox value="reject" label="退回" />
          <el-checkbox value="transfer" label="转办" />
          <el-checkbox value="cc" label="抄送" />
          <el-checkbox value="save" label="保存" />
          <el-checkbox value="addSign" label="加签" :disabled="disabled || !addSignEnabled" />
          <el-checkbox value="void" label="作废" disabled />
        </el-checkbox-group>
        <div v-if="!addSignEnabled" class="permission-tip">加签：仅审批方式为会签时可用</div>
        <div class="permission-tip">作废：连接作废节点后自动勾选，断开后自动取消</div>
      </el-form-item>

      <!-- 驳回策略（仅勾选退回权限时可见；多选：候选目标合并去重后由审批人在退回弹窗中选择） -->
      <el-form-item v-if="formData.permissions.includes('reject')" label="驳回策略">
        <el-checkbox-group v-model="formData.rejectStrategies" class="permission-group">
          <el-checkbox value="prev" label="上一节点" />
          <el-checkbox value="initiator" label="发起人" />
          <el-checkbox value="specified" label="指定节点" />
        </el-checkbox-group>
        <div v-if="formData.rejectStrategies.includes('specified')" class="permission-tip reject-target-tip">
          {{ rejectTargetTip }}
        </div>
      </el-form-item>

      <!-- 表单字段权限（未启用时保持历史「全部字段可编辑」行为，存量流程零迁移） -->
      <FieldPermEditor
        v-model="fieldPerm"
        :fields="fieldPermFields"
        :metas="dataModel"
        :roles="roles"
        :disabled="disabled"
      />

      <!-- 视图配置（PC/移动端视图 + 版本两级选择，绑定保存为 {code, version}） -->
      <ViewConfigSelector
        ref="viewSelector"
        :view-list="viewList"
        :pc-view="nodePcView"
        :mobile-view="nodeMobileView"
        :disabled="disabled"
        @change="handleViewChange"
      />

      <!-- 超时配置 -->
      <el-form-item label="超时处理">
        <div class="timeout-config">
          <el-input-number v-model="formData.timeoutHours" :min="0" :max="720" placeholder="小时" />
          <span class="timeout-unit">小时</span>
          <el-select v-model="formData.timeoutAction" placeholder="超时动作" style="flex: 1; min-width: 120px">
            <el-option label="自动通过" value="auto_pass" />
            <el-option label="自动驳回" value="auto_reject" />
            <el-option label="仅提醒" value="notify" />
          </el-select>
        </div>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import type LogicFlow from "@logicflow/core";
import type {
  AssigneeType,
  EmptyAssigneeAction,
  ApprovalMode,
  RejectStrategy,
  TimeoutAction,
  ViewOption,
  ManualPermission,
  CompletionType,
  DataModel,
  WorkflowRoleOption
} from "../types";
import { isSystemFieldKey } from "../types";
import SelectRole from "@/components/SelectRole/index.vue";
import SelectPost from "@/components/SelectPost/index.vue";
import SelectDept from "@/components/SelectDept/index.vue";
import SelectUser from "@/components/SelectUser/index.vue";
import FieldPermEditor from "./FieldPermEditor.vue";
import ViewConfigSelector from "./ViewConfigSelector.vue";
import type { ConditionFieldOption, FieldPermConfig } from "@/components/ConditionGroupEditor/types";
import { deepClone } from "@/utils/dataUtil";

const props = withDefaults(
  defineProps<{
    node: any;
    lf: LogicFlow | null;
    viewList?: ViewOption[];
    dataModel?: DataModel[];
    /** 可用角色列表（规则生效条件中的角色条件用） */
    roles?: WorkflowRoleOption[];
    disabled?: boolean;
  }>(),
  {
    viewList: () => [],
    dataModel: () => [],
    roles: () => [],
    disabled: false
  }
);

/** 默认权限列表 */
const DEFAULT_PERMISSIONS: ManualPermission[] = ["reject", "transfer", "cc", "save"];

const formData = reactive({
  name: "",
  assigneeType: "level" as AssigneeType,
  allowMultiple: false,
  prevScopeTip: false,
  /** 逐级审批（仅 assigneeType=level 生效）：未达目标等级的审批人审批后自动转交其上级 */
  levelAscend: false,
  /** 逐级审批目标等级（审批等级数值越大级别越高，达到即结束本节点） */
  levelAscendThreshold: 1,
  modelFieldId: "",
  emptyAssigneeAction: "error" as EmptyAssigneeAction,
  approvalMode: "and" as ApprovalMode,
  completionType: "percent" as CompletionType,
  completionValue: 100,
  rejectStrategies: ["prev"] as RejectStrategy[],
  permissions: [...DEFAULT_PERMISSIONS] as ManualPermission[],
  timeoutHours: 0,
  timeoutAction: "notify" as TimeoutAction,
  customAssignees: {
    roleCodes: [] as string[],
    postCodes: [] as string[],
    deptCodes: [] as string[],
    accounts: [] as string[]
  },
  prevAssigneeScope: {
    roleCodes: [] as string[],
    postCodes: [] as string[],
    deptCodes: [] as string[]
  }
});

/** 字段权限（v-model 给 FieldPermEditor；undefined=未启用，回落历史「全部字段可编辑」） */
const fieldPerm = ref<FieldPermConfig>();

/** 视图配置子组件句柄（用户改选后取归一化视图引用落库；回显由子组件自行处理） */
const viewSelector = ref<InstanceType<typeof ViewConfigSelector>>();
/** 当前视图绑定原始值（节点直通值，兼容旧视图ID字符串；用户改选后由子组件归一化回写） */
const nodePcView = ref<unknown>();
const nodeMobileView = ref<unknown>();

/** 加签权限是否可用（仅会签时） */
const addSignEnabled = computed(() => formData.approvalMode === "and");

/** 逐级审批是否生效（仅“上级”来源且开关开启）：固定或签，完成条件不生效 */
const levelAscendActive = computed(() => formData.assigneeType === "level" && formData.levelAscend);

/** 切换审批人来源：离开“上级”时清理逐级配置，避免残留触发发布告警 */
const handleAssigneeTypeChange = (type: string) => {
  if (type !== "level") {
    formData.levelAscend = false;
    formData.levelAscendThreshold = 0;
  }
};

/** 开启逐级审批：固定或签并补齐目标等级（逐轮单人审批） */
const handleLevelAscendChange = (value: string | number | boolean) => {
  if (!value) return;
  formData.approvalMode = "or";
  if (!Number.isInteger(formData.levelAscendThreshold) || formData.levelAscendThreshold < 1) {
    formData.levelAscendThreshold = 1;
  }
};

/** 模型字段树（el-tree-select 数据源）：仅 ID/数组类型字段可选，其余置灰 */
const buildFieldTree = (models: DataModel[]): any[] =>
  models.map(m => ({
    value: m.id,
    label: `[${m.type}]${m.label}`,
    disabled: m.type !== "ID" && m.type !== "ARRAY_MAX" && m.type !== "ARRAY_1000",
    children: m.children && m.children.length > 0 ? buildFieldTree(m.children) : undefined
  }));
const modelFieldTree = computed(() => buildFieldTree(props.dataModel || []));

/**
 * 字段权限规则的自引用判定字段：仅主表层平铺（含子表整表）。
 * 求值上下文是主表数据行（子表明细挂在子模型 code 下），因此 OBJECT 引用的子字段与子表列都不可选；
 * 子表列只作为权限目标（由 FieldPermEditor 从 metas 构造 `code$列` 目标），不进入条件求值上下文。
 */
const fieldPermFields = computed<ConditionFieldOption[]>(() =>
  (props.dataModel || [])
    .filter(m => !isSystemFieldKey(m.fieldKey))
    .map(m => ({
      fieldKey: m.fieldKey,
      label: m.label,
      type: m.type,
      dictId: m.dictId,
      subTable: !!m.subTable
    }))
);

/** 当前节点是否连接了作废节点（决定“作废”权限是否自动勾选，该选项始终禁用不可手动操作） */
const voidEnabled = ref(false);

/** 检查当前节点是否有出边连接到作废节点 */
const checkVoidConnection = () => {
  if (!props.lf || !props.node) {
    voidEnabled.value = false;
    return;
  }
  const outgoing = props.lf.getNodeOutgoingEdge(props.node.id) || [];
  voidEnabled.value = outgoing.some((edge: any) => {
    const targetNode = props.lf?.graphModel?.getNodeModelById(edge.targetNodeId) as any;
    return targetNode?.type === "workflow-void";
  });
};

/** 驳回线变更版本号：画布边属性非响应式，右键切换驳回线后靠 document 事件自增驱动提示重算 */
const rejectEdgeVersion = ref(0);

/** 本节点连出的驳回线目标节点名（「指定节点」策略的运行时候选来源） */
const collectRejectTargetNames = (): string[] => {
  if (!props.lf || !props.node) return [];
  const outgoing = props.lf.getNodeOutgoingEdge(props.node.id) || [];
  return outgoing
    .filter((edge: any) => edge.properties?.isReject)
    .map((edge: any) => (props.lf?.graphModel?.getNodeModelById(edge.targetNodeId) as any)?.text?.value)
    .filter((name: unknown): name is string => typeof name === "string" && name.length > 0);
};

/** 「指定节点」策略提示：联动展示驳回线目标，未连线时提示补线 */
const rejectTargetTip = computed(() => {
  void rejectEdgeVersion.value;
  const names = collectRejectTargetNames();
  return names.length > 0
    ? `退回目标：${names.join("、")}（由本节点连出的驳回线决定）`
    : "尚未连接驳回线：请把本节点连出的连线设为驳回线，目标节点即退回目标";
});

/** 画布右键切换驳回线后刷新目标提示 */
const handleRejectEdgeChange = () => {
  rejectEdgeVersion.value++;
};

/** 完成条件提示文案 */
const completionTip = computed(() => {
  if (formData.completionType === "percent") {
    return formData.approvalMode === "or"
      ? `或签：${formData.completionValue}% 的审批人完成即通过`
      : `会签：${formData.completionValue}% 的审批人完成即通过`;
  }
  return formData.approvalMode === "or"
    ? `或签：${formData.completionValue} 人完成即通过`
    : `会签：${formData.completionValue} 人完成即通过`;
});

// 审批方式切换时联动权限和完成条件
watch(
  () => formData.approvalMode,
  mode => {
    // 加签仅会签可用：切走时移除并取消勾选
    if (mode !== "and" && formData.permissions.includes("addSign")) {
      formData.permissions = formData.permissions.filter(p => p !== "addSign");
    }
    // 重置完成条件默认值：或签默认1人，会签默认全部（用比例100%表示）
    if (mode === "or") {
      formData.completionType = "count";
      formData.completionValue = 1;
    } else {
      formData.completionType = "percent";
      formData.completionValue = 100;
    }
  }
);

//
watch(
  () => formData.completionType,
  type => {
    if (type === "percent") {
      if (formData.completionValue > 100) {
        formData.completionValue = 100;
      }
    }
  }
);

// 作废权限联动：连接作废节点时自动勾选，断开时自动取消
watch(voidEnabled, enabled => {
  if (enabled && !formData.permissions.includes("void")) {
    formData.permissions = [...formData.permissions, "void"];
  } else if (!enabled && formData.permissions.includes("void")) {
    formData.permissions = formData.permissions.filter(p => p !== "void");
  }
});

// 监听节点变化，更新表单
watch(
  () => props.node,
  node => {
    if (node) {
      formData.name = node.text?.value || "";
      formData.assigneeType = node.properties?.assigneeType || "level";
      formData.allowMultiple = node.properties?.allowMultiple === true;
      formData.prevScopeTip = node.properties?.prevScopeTip === true;
      formData.levelAscend = node.properties?.levelAscend === true;
      formData.levelAscendThreshold = node.properties?.levelAscendThreshold ?? 1;
      formData.modelFieldId = node.properties?.modelFieldId || "";
      formData.emptyAssigneeAction = node.properties?.emptyAssigneeAction === "skip" ? "skip" : "error";
      formData.approvalMode = node.properties?.approvalMode || "and";
      formData.rejectStrategies = Array.isArray(node.properties?.rejectStrategies)
        ? [...node.properties.rejectStrategies]
        : ["prev"];
      // 视图绑定直通给子组件回显（兼容新格式 {code, version} 与旧格式 视图ID字符串）
      nodePcView.value = node.properties?.pcView;
      nodeMobileView.value = node.properties?.mobileView;
      formData.timeoutHours = node.properties?.timeout?.hours || 0;
      formData.timeoutAction = node.properties?.timeout?.action || "notify";
      // 完成条件
      const cc = node.properties?.completionCondition;
      if (cc) {
        formData.completionType = cc.type || (formData.approvalMode === "or" ? "count" : "percent");
        formData.completionValue = cc.value ?? (formData.approvalMode === "or" ? 1 : 100);
      } else {
        formData.completionType = formData.approvalMode === "or" ? "count" : "percent";
        formData.completionValue = formData.approvalMode === "or" ? 1 : 100;
      }
      // 权限列表（兼容历史 allowReject 字段）
      const perms = node.properties?.permissions;
      if (Array.isArray(perms)) {
        formData.permissions = [...perms];
      } else {
        // 历史数据兼容：allowReject !== false 时默认含退回
        const legacy: ManualPermission[] = [...DEFAULT_PERMISSIONS];
        if (node.properties?.allowReject === false) {
          formData.permissions = legacy.filter(p => p !== "reject");
        } else {
          formData.permissions = legacy;
        }
      }
      const ca = node.properties?.customAssignees || {};
      formData.customAssignees.roleCodes = ca.roleCodes || [];
      formData.customAssignees.postCodes = ca.postCodes || [];
      formData.customAssignees.deptCodes = ca.deptCodes || [];
      formData.customAssignees.accounts = ca.accounts || [];
      const prevScope = node.properties?.prevAssigneeScope || {};
      formData.prevAssigneeScope.roleCodes = prevScope.roleCodes || [];
      formData.prevAssigneeScope.postCodes = prevScope.postCodes || [];
      formData.prevAssigneeScope.deptCodes = prevScope.deptCodes || [];
      // 字段权限回显：为空表示节点未启用（历史「全部字段可编辑」行为）
      fieldPerm.value = node.properties?.fieldPerm ? deepClone(node.properties.fieldPerm) : undefined;
      // 检查作废节点连接状态
      checkVoidConnection();
    }
  },
  { immediate: true, deep: true }
);

/** 表单与视图配置写入节点属性 */
const syncNode = () => {
  if (props.disabled || !props.node || !props.lf) return;

  props.lf.setProperties(props.node.id, {
    assigneeType: formData.assigneeType,
    allowMultiple: formData.allowMultiple,
    prevScopeTip: formData.prevScopeTip,
    levelAscend: formData.levelAscend,
    levelAscendThreshold: formData.levelAscendThreshold,
    modelFieldId: formData.modelFieldId,
    emptyAssigneeAction: formData.emptyAssigneeAction,
    approvalMode: formData.approvalMode,
    completionCondition: { type: formData.completionType, value: formData.completionValue },
    rejectStrategies: [...formData.rejectStrategies],
    permissions: [...formData.permissions],
    pcView: nodePcView.value,
    mobileView: nodeMobileView.value,
    customAssignees: {
      roleCodes: formData.customAssignees.roleCodes,
      postCodes: formData.customAssignees.postCodes,
      deptCodes: formData.customAssignees.deptCodes,
      accounts: formData.customAssignees.accounts
    },
    prevAssigneeScope: {
      roleCodes: formData.prevAssigneeScope.roleCodes,
      postCodes: formData.prevAssigneeScope.postCodes,
      deptCodes: formData.prevAssigneeScope.deptCodes
    },
    fieldPerm: fieldPerm.value ? deepClone(fieldPerm.value) : undefined,
    timeout:
      formData.timeoutHours > 0
        ? {
            hours: formData.timeoutHours,
            action: formData.timeoutAction
          }
        : undefined
  });
};

/** 视图改选/清空后：同步绑定值并落库（取子组件归一化的 {code, version}） */
const handleViewChange = () => {
  const refs = viewSelector.value?.getViewRefs();
  nodePcView.value = refs?.pcView;
  nodeMobileView.value = refs?.mobileView;
  syncNode();
};

// 监听表单/字段权限变化，更新节点
watch([formData, fieldPerm], syncNode, { deep: true });

// 监听连线变化，刷新作废权限可用状态（驳回线目标提示另由画布右键切换事件驱动）
const edgeEvents = ["edge:add", "edge:delete", "edge:adjust", "edge:exchange-node"];
onMounted(() => {
  edgeEvents.forEach(evt => props.lf?.on(evt, checkVoidConnection));
  document.addEventListener("wf:reject-edge-change", handleRejectEdgeChange);
});
onBeforeUnmount(() => {
  edgeEvents.forEach(evt => props.lf?.off(evt, checkVoidConnection));
  document.removeEventListener("wf:reject-edge-change", handleRejectEdgeChange);
});

const handleNameChange = (value: string) => {
  if (!props.node || !props.lf) return;
  props.lf.updateText(props.node.id, value);
  // 触发自定义事件让节点 Vue 组件更新显示名称
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: props.node.id, text: value } }));
};
</script>

<style scoped lang="scss">
.manual-panel {
  padding: 12px;

  .completion-config {
    display: flex;
    gap: 8px;
    align-items: center;

    .completion-unit {
      font-size: 12px;
      color: #909399;
    }
  }

  // el-form-item__content 是 flex 容器：显式占满整行，说明文字才会换行并与控件拉开间距
  .completion-tip,
  .permission-tip {
    width: 100%;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.5;
    color: #909399;
  }

  .permission-group {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
  }

  .timeout-config {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;

    .timeout-unit {
      font-size: 12px;
      color: #909399;
      width: 25px;
    }
  }
}
</style>
