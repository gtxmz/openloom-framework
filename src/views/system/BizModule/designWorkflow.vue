<template>
  <div class="design-workflow">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="false"
      :request-api="workflowRequestApi"
      :show-search="false"
      :tool-button="['refresh']"
      @row-dblclick="onWorkflowDblClick"
    >
      <template #tableHeader>
        <el-tooltip
          v-if="!viewOnly"
          :disabled="canAddWorkflow"
          :content="addWorkflowDisabledReason"
          effect="dark"
          placement="top"
        >
          <span>
            <el-button type="primary" circle plain :disabled="!canAddWorkflow" @click="openCreateDialog">
              <Icon icon="ep:plus" width="20" />
            </el-button>
          </span>
        </el-tooltip>
      </template>
    </ProTable>

    <!-- 工作流设计器（全屏对话框） -->
    <el-dialog
      v-model="editorVisible"
      class="workflow-fullscreen-dialog"
      append-to-body
      fullscreen
      destroy-on-close
      :close-on-click-modal="false"
    >
      <template #header>
        <span class="workflow-dialog-title">
          设计工作流：{{ currentWorkflow?.name }}{{ editVersionTarget ? `（编辑版本 v${editVersionTarget.version}）` : "" }}
        </span>
      </template>
      <div class="workflow-body">
        <WorkflowEditor
          v-if="editorVisible"
          v-model="currentDefinition"
          :saving="saving"
          :view-list="viewOptions"
          :script-list="scriptOptions"
          :data-model="dataModel"
          :subprocess-businesses="subprocessBusinesses"
          :subprocess-loader="subprocessLoader"
          @save="onWorkflowSave"
        />
      </div>
    </el-dialog>

    <!-- 新增/编辑工作流对话框（编辑模式可改名称/描述/流程标题规则，启停走行内开关） -->
    <el-dialog
      v-model="createVisible"
      :title="dialogMode === 'create' ? '新增工作流' : '编辑工作流'"
      append-to-body
      width="640px"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
    >
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-width="100px">
        <el-form-item label="工作流名称" prop="name">
          <el-input v-model="createForm.name" placeholder="请输入工作流名称" />
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input v-model="createForm.description" type="textarea" :rows="2" placeholder="请输入描述" />
        </el-form-item>
        <el-form-item label="流程标题规则" prop="flowTitleRule">
          <FlowTitleRuleEditor v-model="createForm.flowTitleRule" />
        </el-form-item>
        <el-form-item label="结束消息通知" prop="finishNotifyEnabled">
          <el-switch v-model="createForm.finishNotifyEnabled" active-text="发送" inactive-text="不发送" />
        </el-form-item>
        <el-form-item v-if="dialogMode === 'create'" label="是否启用" prop="enable">
          <el-switch v-model="createForm.enable" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button
          :loading="creating"
          type="primary"
          @click="dialogMode === 'create' ? saveNewWorkflow() : saveEditWorkflow()"
          >确定</el-button
        >
      </template>
    </el-dialog>

    <!-- 发布工作流对话框 -->
    <el-dialog
      v-model="publishVisible"
      title="发布工作流"
      append-to-body
      width="560px"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
    >
      <el-form label-width="90px">
        <el-form-item label="发布方式">
          <el-radio-group v-model="publishForm.mode">
            <el-radio value="RELEASE">全新发布（版本号 +1，不影响在途流程）</el-radio>
            <el-radio value="RELEASE_EDIT">修改发布（仅配置调整，覆盖当前版本）</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="publishForm.mode === 'RELEASE_EDIT'">
          <el-alert
            type="warning"
            :closable="false"
            show-icon
            title="修改发布仅允许配置调整，发布后立即作用于在途流程；检测到结构变化会被拒绝，请改用「全新发布」。"
          />
        </el-form-item>
        <el-form-item label="版本说明">
          <el-input v-model="publishForm.description" type="textarea" :rows="2" placeholder="请输入版本说明（可选）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="publishVisible = false">取消</el-button>
        <el-button :loading="publishing" type="primary" @click="submitPublish">发布</el-button>
      </template>
    </el-dialog>

    <!-- 版本管理对话框（回退 + 编辑历史版本） -->
    <el-dialog
      v-model="versionDialogVisible"
      title="版本管理"
      append-to-body
      width="760px"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
    >
      <div style="height: 480px">
        <ProTable
          ref="versionTableRef"
          :columns="versionColumns"
          :request-api="versionRequestApi"
          :show-search="false"
          :tool-button="false"
          :page-size="10"
        />
      </div>
      <div style="color: #909399; font-size: 12px; margin-top: 8px">
        设为当前版本仅改变当前生效版本（可升可降），草稿内容保留；编辑版本将覆盖该版本记录，不影响草稿与其他版本。
      </div>
    </el-dialog>
  </div>
</template>

<script lang="tsx" setup>
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import WorkflowEditor from "@/components/WorkflowEditor/index.vue";
import type {
  WorkflowDefinition,
  ViewOption,
  ScriptOption,
  DataModel,
  SubprocessBusinessOption,
  SubprocessDataLoader
} from "@/components/WorkflowEditor/types";
import { REF_ATTR_SEPARATOR } from "@/components/WorkflowEditor/types";
import { bizDesignApi, createEmptyDefinition } from "@/api/modules/system/bizDesign";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import { deepClone } from "@/utils/dataUtil";
import { isReadTimeCalcField } from "@/utils/bizCalcConfig";
import { flowTitleRuleToString } from "./helper";
import FlowTitleRuleEditor from "./FlowTitleRuleEditor.vue";
import { Icon } from "@iconify/vue/offline";

defineOptions({ name: "BizDesignWorkflow" });

const props = defineProps<{ businessId: string; moduleSystem?: boolean }>();

// 系统模块内工作流只读：新增/发布/设计/删除/启停入口隐藏，版本清单保留查看
const viewOnly = computed(() => props.moduleSystem === true);

const proTableRef = ref<ProTableInstance>();
const editorVisible = ref(false);
const saving = ref(false);
const currentWorkflow = ref<BizWorkflow>();
const currentDefinition = ref<WorkflowDefinition | null>(null);
/** 可选视图列表（供人工节点绑定 PC/移动视图） */
const viewOptions = ref<ViewOption[]>([]);
/** 可选任务节点脚本列表（供任务节点选择，来自业务「脚本」页） */
const scriptOptions = ref<ScriptOption[]>([]);
/** 数据模型字段列表（供人工节点“模型字段”审批人与表单字段权限配置） */
const dataModel = ref<DataModel[]>([]);
/** 子流程候选所属业务列表（供子流程节点跨业务选择） */
const subprocessBusinesses = ref<SubprocessBusinessOption[]>([]);

/**
 * 子流程配置的数据加载回调（宿主注入，框架包不依赖业务 API）。
 * locateWorkflow 走工作流详情接口反查归属业务，供跨业务回显定位；查询失败由全局拦截器提示，返回 null 走“已失效”提示。
 */
const subprocessLoader = computed<SubprocessDataLoader>(() => ({
  currentBusinessId: props.businessId,
  loadWorkflows: businessId =>
    bizDesignApi()
      .getWorkflowList(businessId)
      .then(res => (res.data ?? []).map(w => ({ id: w.id, name: w.name, published: w.published }))),
  loadDataModel: businessId => loadDataModelFor(businessId),
  locateWorkflow: workflowId =>
    bizDesignApi()
      .getWorkflowDetail(workflowId)
      .then(res => {
        const workflow = res.data?.workflow;
        return workflow?.businessId
          ? { id: workflow.id, name: workflow.name, businessId: workflow.businessId, published: workflow.published }
          : null;
      })
      .catch(() => null)
}));

/**
 * 工作流准入：主表模型不得为数据库视图（只读），与后端 assertMainModelWritable 同口径。
 * version 字段行可选：勾选则流程办理走乐观锁 CAS 与不相交合并，未勾选按 id 直写。
 * 分区切换走 v-else-if 重挂载，onMounted 重新执行——用户切换主表数据来源后切回即自动解除禁用。
 */
const canAddWorkflow = ref(true);
/** 禁用原因：业务未配置主表模型 / 主表为数据库视图（只读），tooltip 动态区分 */
const addWorkflowDisabledReason = ref("");

onMounted(async () => {
  if (viewOnly.value) return;
  const res = await bizDesignApi().getDataModelList(props.businessId);
  const mainModel = (res.data ?? []).find(m => m.modelType === "main");
  if (!mainModel) {
    canAddWorkflow.value = false;
    addWorkflowDisabledReason.value = "业务未配置主表数据模型";
    return;
  }
  if (mainModel.sourceType === "dbView") {
    canAddWorkflow.value = false;
    addWorkflowDisabledReason.value = "主表模型为数据库视图（只读），无法新增工作流";
  }
});

// 工作流表格列配置
const columns = reactive<ColumnProps<BizWorkflow>[]>([
  { prop: "name", label: "工作流名称", minWidth: 150 },
  { prop: "version", label: "版本号", width: 90 },
  {
    prop: "publishStatus",
    label: "发布状态",
    width: 130,
    render: scope => {
      const row = scope.row;
      if (row.hasDraft) {
        return <el-tag type="warning">有未发布修改</el-tag>;
      }
      if (row.published) {
        return <el-tag type="success">已发布</el-tag>;
      }
      return <el-tag type="info">未发布</el-tag>;
    }
  },
  { prop: "description", label: "描述", minWidth: 200, showOverflowTooltip: true },
  {
    prop: "flowTitleRule",
    label: "流程标题规则",
    minWidth: 200,
    showOverflowTooltip: true,
    render: scope => <span>{flowTitleRuleToString(scope.row.flowTitleRule)}</span>
  },
  {
    prop: "enable",
    label: "状态",
    width: 90,
    render: scope => (
      <el-switch model-value={scope.row.enable} disabled={viewOnly.value} onChange={(val: boolean) => toggleWorkflow(scope.row, val)} />
    )
  },
  {
    prop: "operation",
    label: "操作",
    width: 150,
    fixed: "right",
    render: scope => {
      // 系统模块内仅保留版本管理（纯查看），发布/设计/删除入口隐藏
      if (viewOnly.value) {
        return (
          <el-tooltip enterable={false} content="版本管理" effect="dark" placement="top">
            <el-button class="minBtn" icon="Files" link type="primary" onClick={() => openVersionDialog(scope.row)} />
          </el-tooltip>
        );
      }
      return (
        <>
          <el-tooltip enterable={false} content="发布" effect="dark" placement="top">
            <el-button class="minBtn" icon="Promotion" link type="primary" onClick={() => openPublishDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="版本管理" effect="dark" placement="top">
            <el-button class="minBtn" icon="Files" link type="primary" onClick={() => openVersionDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="编辑" effect="dark" placement="top">
            <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => openEditDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="设计" effect="dark" placement="top">
            <el-button class="minBtn" icon="MagicStick" link type="warning" onClick={() => onWorkflowDblClick(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="删除" effect="dark" placement="top">
            <el-button class="minBtn" icon="Delete" link type="danger" onClick={() => deleteWorkflow(scope.row)} />
          </el-tooltip>
        </>
      );
    }
  }
]);

// 请求当前业务的工作流列表
const workflowRequestApi = () => bizDesignApi().getWorkflowList(props.businessId);

// ===================== 新增 / 编辑工作流 =====================

const createVisible = ref(false);
const creating = ref(false);
const createFormRef = ref<FormInstance>();
/** 对话框模式：create新增 / edit编辑（编辑可改名称/描述/流程标题规则，启停走行内开关） */
const dialogMode = ref<"create" | "edit">("create");
/** 编辑目标的列表行快照（payload 以它为基础，definition/version/enable 原样回带） */
const editingRow = ref<BizWorkflow>();

const initCreateForm = (): BizWorkflow => ({
  id: "",
  businessId: props.businessId,
  name: "",
  definition: "",
  version: 0,
  description: "",
  enable: true,
  flowTitleRule: [],
  finishNotifyEnabled: false
});

const createForm = reactive<BizWorkflow>(initCreateForm());

// 流程标题规则自定义校验（非必填：为空时沿用默认拼接；有内容时校验其合法性）
const validateFlowTitleRule = (_rule: any, value: FlowTitleSegment[], callback: (error?: Error) => void) => {
  if (!value || value.length === 0) {
    callback();
    return;
  }
  const emptyText = value.find(segment => segment.type === "text" && !segment.content?.trim());
  if (emptyText) {
    callback(new Error("固定文本组件内容不能为空"));
    return;
  }
  callback();
};

// 校验与后端保存同口径（name @NotBlank + max50、description max500）
const createRules = reactive<FormRules>({
  name: [
    { required: true, message: "请输入工作流名称", trigger: "blur" },
    { max: 50, message: "工作流名称长度不能超过50个字符", trigger: "blur" }
  ],
  description: [{ max: 500, message: "描述长度不能超过500个字符", trigger: "blur" }],
  flowTitleRule: [{ required: false, validator: validateFlowTitleRule, trigger: "change" }]
});

// 打开新增工作流对话框
const openCreateDialog = () => {
  Object.assign(createForm, initCreateForm());
  dialogMode.value = "create";
  editingRow.value = undefined;
  createVisible.value = true;
};

// 打开编辑工作流对话框（复用新增对话框，回显名称/描述/流程标题规则）
const openEditDialog = (row: BizWorkflow) => {
  Object.assign(createForm, initCreateForm());
  createForm.name = row.name;
  createForm.description = row.description ?? "";
  createForm.flowTitleRule = row.flowTitleRule ?? [];
  createForm.finishNotifyEnabled = row.finishNotifyEnabled ?? false;
  dialogMode.value = "edit";
  editingRow.value = row;
  createVisible.value = true;
};

// 保存新工作流（生成含开始/结束节点的空流程定义，可双击行进入设计器编辑）
const saveNewWorkflow = () => {
  createFormRef.value?.validate(valid => {
    if (!valid) return;
    creating.value = true;
    const payload = deepClone(createForm);
    payload.definition = createEmptyDefinition(payload.name);
    bizDesignApi()
      .addOrUpdateWorkflow(payload)
      .then(() => {
        ElMessage.success("新增成功！");
        createVisible.value = false;
        proTableRef.value?.getTableList();
      })
      .finally(() => (creating.value = false));
  });
};

// 保存编辑（名称/描述）：以行快照为 payload 基础——definition/id/version/enable 原样回带，
// 后端修改分支全量更新，且不带 id 会走新增分支、不带 definition 会清空流程定义
const saveEditWorkflow = () => {
  const row = editingRow.value;
  if (!row) return;
  createFormRef.value?.validate(valid => {
    if (!valid) return;
    creating.value = true;
    const payload = {
      ...deepClone(row),
      name: createForm.name,
      description: createForm.description,
      flowTitleRule: createForm.flowTitleRule ?? [],
      finishNotifyEnabled: createForm.finishNotifyEnabled ?? false
    };
    bizDesignApi()
      .addOrUpdateWorkflow(payload)
      .then(() => {
        ElMessage.success("修改成功！");
        createVisible.value = false;
        proTableRef.value?.getTableList();
      })
      .finally(() => (creating.value = false));
  });
};

// 启用 / 停用工作流
const toggleWorkflow = (row: BizWorkflow, enable: boolean) => {
  const target = deepClone(row);
  target.enable = enable;
  bizDesignApi()
    .addOrUpdateWorkflow(target)
    .then(() => {
      ElMessage.success(enable ? "已启用！" : "已停用！");
      proTableRef.value?.getTableList();
    });
};

// 删除工作流
const deleteWorkflow = (row: BizWorkflow) => {
  ElMessageBox.confirm(`确定删除工作流【${row.name}】？`, "警告", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  }).then(() => {
    bizDesignApi()
      .deleteWorkflow(row.id)
      .then(() => {
        ElMessage.success("删除成功！");
        proTableRef.value?.getTableList();
      });
  });
};

/** 加载设计器所需的选项数据（视图 / 任务节点脚本 / 数据模型字段），两条打开设计器的入口共用 */
const loadDesignerOptions = () => {
  // 加载可选视图（含基础视图，供人工节点选择；PC/移动端可选性由 ManualPanel 控制）
  bizDesignApi()
    .getViewList(props.businessId)
    .then(res => {
      viewOptions.value = (res.data ?? []).map(v => ({
        id: v.id,
        name: v.name,
        code: v.code,
        type: v.type as ViewOption["type"],
        version: v.version
      }));
    });
  // 加载可选任务节点脚本（供任务节点选择：触发事件=任务节点且启用）
  bizDesignApi()
    .getScriptList(props.businessId)
    .then(res => {
      scriptOptions.value = (res.data ?? [])
        .filter(s => s.event === "taskNode" && s.enable)
        .map(s => ({ id: s.id, name: s.name }));
    });
  // 加载子流程候选业务列表（供子流程节点跨业务选择）
  bizModuleApi()
    .getBusinessList({})
    .then(res => {
      subprocessBusinesses.value = (res.data ?? []).map(b => ({ id: b.id, name: b.name }));
    });
  // 加载数据模型字段（供人工节点“模型字段”审批人与字段权限配置）
  loadDesignerDataModel();
};

// 双击工作流行（或点击设计按钮），加载详情后打开设计器
const onWorkflowDblClick = (row: BizWorkflow) => {
  if (viewOnly.value) return;
  editVersionTarget.value = undefined;
  currentWorkflow.value = deepClone(row);
  loadDesignerOptions();
  // 加载工作流详情（草稿定义），旧数据接口异常时兜底用列表 definition
  bizDesignApi()
    .getWorkflowDetail(row.id)
    .then(res => {
      const detail = res.data;
      if (detail?.workflow) {
        currentWorkflow.value = { ...currentWorkflow.value!, ...deepClone(detail.workflow), id: row.id };
      }
      loadDefinition(detail?.workflow?.definition ?? row.definition);
    })
    .catch(() => loadDefinition(row.definition));
  editorVisible.value = true;
};

/**
 * 将模型字段列表转换为设计器 DataModel 结构（OBJECT 类型加载引用模型的字段作为子节点，仅展开一层）。
 * 携带 required/dictId/derived：字段权限需要必填与派生标记做配置期警告，条件值需要字典 ID 渲染下拉项。
 * 引用模型字段（parentKey 非空）绑定合成键并标 refAttr，作为引用属性随主数据只读加载。
 */
const convertFieldsToDataModel = async (fields: BizDataModelField[], visited: Set<string>, parentKey?: string): Promise<DataModel[]> => {
  const result: DataModel[] = [];
  for (const field of fields) {
    // 隐藏字段仅设计态配置界面不可见：流程编辑器的字段权限/审批人树经此转换，同样不出现（历史引用与运行态不受影响）
    if (field.hidden) continue;
    // 读时计算字段不落库，不能作为流程条件/字段权限条件的判定依据：字段候选统一排除（表达式文本匹配由后端保存期拦截）
    if (isReadTimeCalcField(field)) continue;
    const node: DataModel = {
      id: field.id,
      // 引用模型字段绑定合成键 <OBJECT字段fieldKey>$<引用字段fieldKey>：运行态按该键读取回填的引用行属性（裸字段名取不到值，与主表列重名时还会串值）
      fieldKey: parentKey ? `${parentKey}${REF_ATTR_SEPARATOR}${field.fieldKey}` : field.fieldKey,
      label: field.name,
      type: field.type,
      required: field.required,
      dictId: field.dictId,
      derived: field.derived,
      ...(parentKey ? { refAttr: true } : {})
    };
    // 引用模型的字段不再展开其自身的 OBJECT 引用（运行态只回填一层，深层属性无值）；子表路径不带 parentKey，整表绑定语义不变
    if (!parentKey && field.type === "OBJECT" && field.objectSource === "other_module" && field.refModelId && !visited.has(field.refModelId)) {
      visited.add(field.refModelId);
      const res = await bizDesignApi().getModelFieldList({ modelId: field.refModelId });
      node.children = await convertFieldsToDataModel(res.data ?? [], visited, field.fieldKey);
    }
    result.push(node);
  }
  return result;
};

/**
 * 加载指定业务的数据模型（主表字段 + 子表作为 OBJECT 节点嵌套）。
 * 字段权限作用于业务列，故用 getModelFieldList 而非表单场景接口（后者会追加不落表的流程标题虚拟字段）。
 * 子流程节点的映射字段选择器需要其他业务的数据模型，故按业务参数化加载。
 */
const loadDataModelFor = async (businessId: string): Promise<DataModel[]> => {
  const res = await bizDesignApi().getDataModelList(businessId);
  const models = res.data ?? [];
  const mainModel = models.find(m => m.modelType === "main");
  if (!mainModel) return [];
  const visited = new Set<string>([mainModel.id]);
  const fieldRes = await bizDesignApi().getModelFieldList({ modelId: mainModel.id });
  const mainFields = await convertFieldsToDataModel(fieldRes.data ?? [], visited);
  // 子表整表参与字段权限判定：fieldKey 用子模型 code（与运行时提交数据的键一致）
  for (const sub of models.filter(m => m.modelType === "sub")) {
    visited.add(sub.id);
    const subFieldRes = await bizDesignApi().getModelFieldList({ modelId: sub.id });
    mainFields.push({
      id: sub.id,
      fieldKey: sub.code,
      label: sub.name,
      type: "OBJECT",
      subTable: true,
      relation: sub.relation,
      children: await convertFieldsToDataModel(subFieldRes.data ?? [], visited)
    });
  }
  return mainFields;
};

/** 加载当前业务的数据模型字段（供人工节点“模型字段”审批人与字段权限配置） */
const loadDesignerDataModel = async () => {
  dataModel.value = await loadDataModelFor(props.businessId);
};

// 解析工作流定义 JSON 到设计器（无效时生成空结构兜底）
const loadDefinition = (definition?: string) => {
  try {
    currentDefinition.value = definition ? JSON.parse(definition) : null;
  } catch {
    currentDefinition.value = null;
  }
  if (!currentDefinition.value) {
    currentDefinition.value = {
      id: "",
      name: currentWorkflow.value?.name ?? "",
      version: currentWorkflow.value?.version ?? 0,
      nodes: [],
      edges: []
    };
  }
};

// 工作流保存：编辑历史版本模式覆盖该版本记录；常规模式仅保存草稿
const onWorkflowSave = (data: WorkflowDefinition | null) => {
  if (!currentWorkflow.value || saving.value) return;
  saving.value = true;
  const wf = currentWorkflow.value;
  // 编辑历史版本：覆盖版本表快照，不影响草稿与其他版本；若为当前生效版本需强提示
  if (editVersionTarget.value) {
    const target = editVersionTarget.value;
    if (!data) {
      ElMessage.warning("版本内容不能为空！");
      saving.value = false;
      return;
    }
    const doSave = () => {
      bizDesignApi()
        .saveWorkflowVersion({
          workflowId: target.workflowId,
          version: target.version,
          definition: JSON.stringify(data)
        })
        .then(() => {
          ElMessage.success(`已更新版本 v${target.version}！`);
          editVersionTarget.value = undefined;
          editorVisible.value = false;
          proTableRef.value?.getTableList();
        })
        .finally(() => (saving.value = false));
    };
    if (target.version === wf.version) {
      ElMessageBox.confirm(
        `当前编辑的是生效版本 v${target.version}，保存后将影响使用该版本的流程（在途），请谨慎操作！`,
        "警告",
        {
          confirmButtonText: "确定保存",
          cancelButtonText: "取消",
          type: "warning"
        }
      )
        .then(doSave)
        .catch(() => (saving.value = false));
    } else {
      doSave();
    }
    return;
  }
  // 常规保存：仅保存草稿，发布后才生效
  wf.definition = data ? JSON.stringify(data) : "";
  bizDesignApi()
    .addOrUpdateWorkflow(wf)
    .then(() => {
      ElMessage.success("草稿已保存，发布后才会生效！");
      editorVisible.value = false;
      proTableRef.value?.getTableList();
    })
    .finally(() => (saving.value = false));
};

// ===================== 发布 =====================

const publishVisible = ref(false);
const publishing = ref(false);
const publishTarget = ref<BizWorkflow>();
const publishForm = reactive<{ mode: "RELEASE" | "RELEASE_EDIT"; description: string }>({
  mode: "RELEASE",
  description: ""
});

// 打开发布对话框
const openPublishDialog = (row: BizWorkflow) => {
  publishTarget.value = row;
  publishForm.mode = "RELEASE";
  publishForm.description = "";
  publishVisible.value = true;
};

// 提交发布
const submitPublish = () => {
  if (!publishTarget.value) return;
  publishing.value = true;
  bizDesignApi()
    .publishWorkflow({
      workflowId: publishTarget.value.id,
      mode: publishForm.mode,
      description: publishForm.description
    })
    .then(res => {
      const success = publishForm.mode === "RELEASE" ? "发布成功！" : "已更新当前版本！";
      publishVisible.value = false;
      proTableRef.value?.getTableList();
      const warnings = res.data ?? [];
      if (warnings.length === 0) {
        ElMessage.success(success);
        return;
      }
      //配置警告不阻断发布：字段可能已由前序节点填好、子表整表级是本期既定范围，均可由设计者判断
      ElMessageBox.alert(
        <div style="max-height: 300px; overflow-y: auto; line-height: 1.8; text-align: left;">
          {warnings.map((w, i) => (
            <div key={i}>
              {i + 1}. {w}
            </div>
          ))}
        </div>,
        `${success}另有 ${warnings.length} 条配置提醒`,
        { confirmButtonText: "知道了" }
      ).catch(() => {});
    })
    .finally(() => (publishing.value = false));
};

// ===================== 版本管理（回退 + 编辑历史版本） =====================

const versionDialogVisible = ref(false);
/** 版本表格实例（对话框内 ProTable，接口分页） */
const versionTableRef = ref<ProTableInstance>();
/** 历史版本编辑目标（非空时设计器处于编辑版本模式） */
const editVersionTarget = ref<{ workflowId: string; version: number }>();

// 打开版本管理对话框（版本表格由 ProTable 挂载时自动请求分页数据）
const openVersionDialog = (row: BizWorkflow) => {
  currentWorkflow.value = deepClone(row);
  versionDialogVisible.value = true;
};

// 版本列表请求（ProTable request 模式：自动携带 pageNum/pageSize；version 倒序由后端固定）
const versionRequestApi = (params: any) =>
  bizDesignApi().getWorkflowVersions({ workflowId: currentWorkflow.value!.id, ...params });

// 版本来源中文标签
const versionSourceLabel = (source?: string) =>
  ({ RELEASE: "全新发布", RELEASE_EDIT: "修改发布", ROLLBACK: "设为当前" })[source ?? ""] ?? source ?? "";

// 版本管理表格列配置（对话框内 ProTable）
const versionColumns = reactive<ColumnProps<BizWorkflowVersion>[]>([
  {
    prop: "version",
    label: "版本号",
    width: 110,
    render: scope => (
      <>
        <el-tag type={scope.row.version === currentWorkflow.value?.version ? "success" : "info"}>v{scope.row.version}</el-tag>
        {scope.row.version === currentWorkflow.value?.version && (
          <el-tag type="success" size="small" style="margin-left: 4px">
            当前
          </el-tag>
        )}
      </>
    )
  },
  { prop: "source", label: "来源", width: 110, render: scope => <span>{versionSourceLabel(scope.row.source)}</span> },
  { prop: "description", label: "版本说明", minWidth: 180, showOverflowTooltip: true },
  { prop: "createTime", label: "创建时间", width: 180 },
  {
    prop: "operation",
    label: "操作",
    width: 90,
    fixed: "right",
    render: scope => (
      <>
        {!viewOnly.value && (
          <el-tooltip enterable={false} content="设为当前版本" effect="dark" placement="top">
            <el-button
              class="minBtn"
              icon="Back"
              link
              type="primary"
              disabled={scope.row.version === currentWorkflow.value?.version}
              onClick={() => rollbackVersion(scope.row)}
            />
          </el-tooltip>
        )}
        {!viewOnly.value && (
          <el-tooltip enterable={false} content="编辑版本" effect="dark" placement="top">
            <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => openVersionEditor(scope.row)} />
          </el-tooltip>
        )}
      </>
    )
  }
]);

// 将历史版本设为当前生效版本（可升可降，仅改变生效版本号，草稿保留）
const rollbackVersion = (ver: BizWorkflowVersion) => {
  if (!currentWorkflow.value) return;
  ElMessageBox.confirm(`确定将版本 v${ver.version} 设为当前生效版本？仅改变当前生效版本，草稿内容保留。`, "提示", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  }).then(() => {
    bizDesignApi()
      .rollbackWorkflow({ workflowId: currentWorkflow.value!.id, version: ver.version })
      .then(() => {
        ElMessage.success(`已将 v${ver.version} 设为当前版本！`);
        // 刷新当前生效版本标记与列表
        bizDesignApi()
          .getWorkflowDetail(currentWorkflow.value!.id)
          .then(res => {
            if (res.data?.workflow) {
              currentWorkflow.value = deepClone(res.data.workflow);
            }
          });
        proTableRef.value?.getTableList();
      });
  });
};

// 打开历史版本到设计器编辑（保存后覆盖该版本记录）
const openVersionEditor = (ver: BizWorkflowVersion) => {
  if (!currentWorkflow.value || !ver.definition) {
    ElMessage.warning("该版本无内容，无法编辑！");
    return;
  }
  editVersionTarget.value = { workflowId: currentWorkflow.value.id, version: ver.version };
  loadDesignerOptions();
  loadDefinition(ver.definition);
  versionDialogVisible.value = false;
  editorVisible.value = true;
};
</script>

<style lang="scss" scoped>
.design-workflow {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.workflow-dialog-title {
  font-size: 16px;
  font-weight: bold;
}

.workflow-body {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
</style>

<!-- 全屏工作流对话框：append-to-body 后脱离组件 DOM，需非 scoped 样式 -->
<style lang="scss">
.workflow-fullscreen-dialog {
  display: flex;
  flex-direction: column;
  overflow: hidden;

  .el-dialog__body {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
}
</style>
