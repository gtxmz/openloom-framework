<template>
  <div class="subprocess-panel">
    <el-form :model="formData" label-width="80px" :disabled="disabled">
      <!-- 节点名称 -->
      <el-form-item label="节点名称">
        <el-input v-model="formData.name" placeholder="请输入节点名称" @change="handleNameChange" />
      </el-form-item>

      <!-- 所属业务（默认当前业务；跨业务子流程在此切换，切换后子流程与映射需重新选择） -->
      <el-form-item label="所属业务">
        <el-select
          v-model="formData.businessId"
          placeholder="选择子流程所属业务"
          filterable
          style="width: 100%"
          @change="onBusinessChange"
        >
          <el-option v-for="biz in businesses" :key="biz.id" :label="biz.name" :value="biz.id" />
        </el-select>
      </el-form-item>

      <!-- 子流程（未发布允许配置仅标注，发布时后端给出警告） -->
      <el-form-item label="子流程">
        <el-select
          v-model="formData.definitionId"
          placeholder="选择关联的子流程"
          :loading="workflowLoading"
          filterable
          clearable
          style="width: 100%"
          @change="onDefinitionChange"
        >
          <el-option v-for="item in workflowOptions" :key="item.id" :label="item.name" :value="item.id">
            <div class="workflow-option-row">
              <span class="workflow-option-name">{{ item.name }}</span>
              <el-tag v-if="item.published === false" size="small" type="info">未发布</el-tag>
            </div>
          </el-option>
          <!-- 回显：配置的子流程已不存在时保留原值并提示重选（历史配置不迁移，仅提示） -->
          <el-option
            v-if="missingWorkflow && formData.definitionId"
            :label="`（已失效：${formData.definitionId}）`"
            :value="formData.definitionId"
            disabled
          />
        </el-select>
        <div v-if="missingWorkflow" class="panel-tip warn">配置的子流程不存在或已删除，请重新选择</div>
      </el-form-item>

      <!-- 执行方式 -->
      <el-form-item label="执行方式">
        <el-radio-group v-model="formData.mode">
          <el-radio value="sync">同步</el-radio>
          <el-radio value="async">异步</el-radio>
        </el-radio-group>
        <div class="panel-tip">{{ modeTip }}</div>
      </el-form-item>

      <!-- 发起人（子流程实例的发起人，不依赖登录态） -->
      <el-form-item label="发起人">
        <el-select v-model="formData.initiatorType" style="width: 100%">
          <el-option label="父流程发起人" value="parentInitiator" />
          <el-option label="父流程当前节点执行人" value="prevOperator" />
          <el-option label="固定人员" value="fixed" />
        </el-select>
        <div class="panel-tip">{{ initiatorTip }}</div>
      </el-form-item>
      <el-form-item v-if="formData.initiatorType === 'fixed'" label="固定人员">
        <SelectUser v-model="formData.initiatorAccount" value-field="account" :limit="1" :disabled="disabled" placeholder="请选择人员" />
      </el-form-item>

      <!-- 输入映射：父流程字段 → 子流程字段 -->
      <el-form-item label="输入映射">
        <div class="mapping-list">
          <div v-for="(row, index) in formData.inputRows" :key="index" class="mapping-row">
            <div class="mapping-item">
              <el-tree-select
                v-model="row.source"
                :data="parentTreeFor(row.target)"
                placeholder="父流程字段"
                filterable
                clearable
                check-strictly
                default-expand-all
                :render-after-expand="false"
                class="mapping-select"
                @change="onMappingChange('input', row, 'source')"
              />
              <span class="mapping-arrow">→</span>
              <el-tree-select
                v-model="row.target"
                :data="subTreeFor(row.source)"
                placeholder="子流程字段"
                filterable
                clearable
                check-strictly
                default-expand-all
                :render-after-expand="false"
                class="mapping-select"
                @change="onMappingChange('input', row, 'target')"
              />
              <el-button class="mapping-remove" type="danger" link size="small" :disabled="disabled" @click="removeMapping('input', index)">
                <el-icon><Delete /></el-icon>
              </el-button>
            </div>
            <div v-if="inputTips[index]" class="mapping-tip" :class="{ warn: inputTips[index]?.warn }">
              {{ inputTips[index]?.text }}
            </div>
          </div>
          <el-button type="primary" link :disabled="disabled" @click="addMapping('input')">
            <el-icon><Plus /></el-icon>
            添加映射
          </el-button>
          <div class="panel-tip">
            子表列按行序一一对应（父行数为准增/减子行）；选中[子表]整表节点按同名字段整体搬运（两侧子表关系须一致）；明细列聚合成一维数组时目标字段须为数组类型
          </div>
        </div>
      </el-form-item>

      <!-- 输出映射：子流程字段 → 父流程字段 -->
      <el-form-item label="输出映射">
        <div class="mapping-list">
          <div v-for="(row, index) in formData.outputRows" :key="index" class="mapping-row">
            <div class="mapping-item">
              <el-tree-select
                v-model="row.source"
                :data="subTreeFor(row.target)"
                placeholder="子流程字段"
                filterable
                clearable
                check-strictly
                default-expand-all
                :render-after-expand="false"
                class="mapping-select"
                @change="onMappingChange('output', row, 'source')"
              />
              <span class="mapping-arrow">→</span>
              <el-tree-select
                v-model="row.target"
                :data="parentTreeFor(row.source)"
                placeholder="父流程字段"
                filterable
                clearable
                check-strictly
                default-expand-all
                :render-after-expand="false"
                class="mapping-select"
                @change="onMappingChange('output', row, 'target')"
              />
              <el-button class="mapping-remove" type="danger" link size="small" :disabled="disabled" @click="removeMapping('output', index)">
                <el-icon><Delete /></el-icon>
              </el-button>
            </div>
            <div v-if="outputTips[index]" class="mapping-tip" :class="{ warn: outputTips[index]?.warn }">
              {{ outputTips[index]?.text }}
            </div>
          </div>
          <el-button type="primary" link :disabled="disabled" @click="addMapping('output')">
            <el-icon><Plus /></el-icon>
            添加映射
          </el-button>
          <div class="panel-tip">子流程完成后回写父流程；仅同步模式生效</div>
        </div>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { Delete, Plus } from "@element-plus/icons-vue";
import type LogicFlow from "@logicflow/core";
import type {
  DataModel,
  SubprocessBusinessOption,
  SubprocessDataLoader,
  SubprocessInitiatorType,
  SubprocessMode,
  SubprocessOption
} from "../types";
import { REF_ATTR_SEPARATOR, WHOLE_TABLE_MARK, isSystemFieldKey } from "../types";
import SelectUser from "@/components/SelectUser/index.vue";

/** 映射行：source=来源侧寻址键、target=目标侧寻址键（输入映射 父→子，输出映射 子→父） */
interface MappingRow {
  source: string;
  target: string;
}

/**
 * 寻址树节点（el-tree-select 数据源；子表整表节点 value=子模型code$*、列节点 value=子模型code$列名，
 * 按同行对侧已选值动态禁用，整表与字段不可混配）。
 * 整表节点是带子列的父节点，el-tree-select 单选默认只允许叶子选中（父节点点击仅展开），
 * 故选择器须开 check-strictly 才可选中父节点（展开改点箭头）
 */
interface AddressTreeNode {
  value: string;
  label: string;
  disabled?: boolean;
  children?: AddressTreeNode[];
}

/** 寻址树限制：对侧已选值决定本侧可选项（null=对侧未选，全放开） */
interface AddressTreeRestriction {
  /** true=对侧为整表键（本侧仅同关系整表可选、列禁选）；false=对侧为字段键（本侧整表禁选） */
  wholeOnly: boolean;
  /** 对侧整表键的子表关系（用于整表节点过滤；子表模型缺失时不做关系过滤） */
  relation?: "ONE_TO_ONE" | "ONE_TO_MANY";
}

const props = withDefaults(
  defineProps<{
    node: any;
    lf: LogicFlow | null;
    businesses?: SubprocessBusinessOption[];
    loader?: SubprocessDataLoader;
    dataModel?: DataModel[];
    disabled?: boolean;
  }>(),
  {
    businesses: () => [],
    dataModel: () => [],
    disabled: false
  }
);

const formData = reactive({
  name: "",
  /** 子流程所属业务（会话态不落库：definitionId 唯一确定工作流，归属业务可反查） */
  businessId: "",
  definitionId: "",
  mode: "sync" as SubprocessMode,
  initiatorType: "parentInitiator" as SubprocessInitiatorType,
  initiatorAccount: "",
  inputRows: [] as MappingRow[],
  outputRows: [] as MappingRow[]
});

/** 映射行 ← 存储对象（key=目标寻址键、value=来源寻址键） */
const mappingRowsOf = (mapping?: Record<string, string>): MappingRow[] => {
  if (!mapping || typeof mapping !== "object") return [];
  return Object.entries(mapping).map(([target, source]) => ({ source, target }));
};

/** 映射行 → 存储对象（未选齐的行不写入，避免非法条目落库） */
const mappingObjectOf = (rows: MappingRow[]): Record<string, string> => {
  const result: Record<string, string> = {};
  rows.forEach(row => {
    if (row.target && row.source) result[row.target] = row.source;
  });
  return result;
};

/** 解析整表键：返回子模型code；主表列/子表列/空值返回 null（列位等于整表标记时为整表） */
const wholeTableCode = (value?: string): string | null => {
  if (!value) return null;
  const idx = value.indexOf(REF_ATTR_SEPARATOR);
  if (idx < 0) return null;
  return value.slice(idx + REF_ATTR_SEPARATOR.length) === WHOLE_TABLE_MARK ? value.slice(0, idx) : null;
};

/** 按 code 定位子表模型节点（DataModel 清单中子表节点 fieldKey=子模型code） */
const findSubModel = (models: DataModel[], code: string): DataModel | undefined =>
  models.find(m => m.subTable && m.fieldKey === code);

/** 整表键对应子表与主表的关系（子表模型缺失时 undefined，此时不做关系过滤） */
const relationOfWholeKey = (value: string, models: DataModel[]): "ONE_TO_ONE" | "ONE_TO_MANY" | undefined => {
  const code = wholeTableCode(value);
  return code ? findSubModel(models, code)?.relation : undefined;
};

/** 子表业务列（排除系统维护字段与引用属性，与后端整表展开的列白名单同口径） */
const subColumnKeys = (sub: DataModel): string[] =>
  (sub.children ?? []).filter(c => !c.refAttr && !isSystemFieldKey(c.fieldKey)).map(c => c.fieldKey);

/** 对侧已选值对本侧树的限制：未选=null 全放开；整表=仅同关系整表可选；字段=整表禁选 */
const restrictionOf = (oppositeValue: string, oppositeModels: DataModel[]): AddressTreeRestriction | null => {
  if (!oppositeValue) return null;
  if (!wholeTableCode(oppositeValue)) return { wholeOnly: false };
  return { wholeOnly: true, relation: relationOfWholeKey(oppositeValue, oppositeModels) };
};

/**
 * 构建映射字段寻址树：主表字段 value=fieldKey；子表整表节点 value=子模型code$*（按 restriction 动态禁用）、
 * 列节点 value=子模型code$列名。系统维护字段与 OBJECT 引用属性不参与映射（主键/单号/审计列由服务端管理，引用属性只读回填）。
 */
const buildAddressTree = (models: DataModel[], restriction?: AddressTreeRestriction | null): AddressTreeNode[] =>
  models
    .filter(m => !m.refAttr && !isSystemFieldKey(m.fieldKey))
    .map(m => {
      if (m.subTable) {
        const columns = (m.children ?? []).filter(c => !c.refAttr && !isSystemFieldKey(c.fieldKey));
        const relationLabel = m.relation === "ONE_TO_ONE" ? "一对一" : m.relation === "ONE_TO_MANY" ? "一对多" : "";
        //整表与字段不能混配：对侧为整表时列禁选、整表仅同关系可选；对侧为字段时整表禁选
        const wholeDisabled =
          restriction?.wholeOnly === false ||
          (restriction?.wholeOnly === true && !!restriction.relation && m.relation !== restriction.relation);
        return {
          value: `${m.fieldKey}${REF_ATTR_SEPARATOR}${WHOLE_TABLE_MARK}`,
          label: `[子表]${m.label}${relationLabel ? `（${relationLabel}）` : ""}`,
          disabled: wholeDisabled,
          children: columns.map(c => ({
            value: `${m.fieldKey}${REF_ATTR_SEPARATOR}${c.fieldKey}`,
            label: c.label,
            disabled: restriction?.wholeOnly === true
          }))
        };
      }
      return { value: m.fieldKey, label: m.label, disabled: restriction?.wholeOnly === true };
    });

/** 子侧数据模型（子流程所属业务，按需加载） */
const subDataModel = ref<DataModel[]>([]);

/** 父侧字段树（对侧=子侧值，限制依据在子侧模型中查询） */
const parentTreeFor = (oppositeChildValue: string): AddressTreeNode[] =>
  buildAddressTree(props.dataModel || [], restrictionOf(oppositeChildValue, subDataModel.value));

/** 子侧字段树（对侧=父侧值，限制依据在父侧模型中查询） */
const subTreeFor = (oppositeParentValue: string): AddressTreeNode[] =>
  buildAddressTree(subDataModel.value, restrictionOf(oppositeParentValue, props.dataModel || []));

/** 整表映射行的同名交集提示（仅两侧均为整表键时展示） */
interface WholeTableTip {
  text: string;
  warn: boolean;
}

const wholeTableTip = (parentValue: string, childValue: string, targetSide: "parent" | "child"): WholeTableTip | null => {
  const parentCode = wholeTableCode(parentValue);
  const childCode = wholeTableCode(childValue);
  if (!parentCode || !childCode) return null;
  const parentSub = findSubModel(props.dataModel || [], parentCode);
  const childSub = findSubModel(subDataModel.value, childCode);
  if (!parentSub || !childSub) return null;
  const parentKeys = new Set(subColumnKeys(parentSub));
  const childKeys = subColumnKeys(childSub);
  const matched = childKeys.filter(key => parentKeys.has(key)).length;
  const targetTotal = targetSide === "child" ? childKeys.length : parentKeys.size;
  const skipped = targetTotal - matched;
  if (matched === 0) return { text: "两侧无同名字段，该整表映射不会搬运任何列", warn: true };
  if (skipped > 0) return { text: `将按同名搬运 ${matched} 列；目标侧 ${skipped} 列无同名来源，不会写入`, warn: false };
  return { text: `将按同名搬运全部 ${matched} 列`, warn: false };
};

/** 输入映射行的整表提示（与 inputRows 同下标） */
const inputTips = computed(() => formData.inputRows.map(row => wholeTableTip(row.source, row.target, "child")));

/** 输出映射行的整表提示（与 outputRows 同下标） */
const outputTips = computed(() => formData.outputRows.map(row => wholeTableTip(row.target, row.source, "parent")));

/** 子流程所属业务的数据模型缓存（业务间往返切换不重复请求） */
const dataModelCache = new Map<string, DataModel[]>();

const ensureSubDataModel = async (businessId: string = formData.businessId) => {
  if (!businessId || !props.loader) return;
  const cached = dataModelCache.get(businessId);
  if (cached) {
    subDataModel.value = cached;
    return;
  }
  const models = await props.loader.loadDataModel(businessId);
  dataModelCache.set(businessId, models);
  // 请求期间用户可能已切换业务，仅当仍是当前业务时应用结果
  if (formData.businessId === businessId) {
    subDataModel.value = models;
  }
};

// ===================== 候选工作流加载与跨业务回显定位 =====================

const workflowOptions = ref<SubprocessOption[]>([]);
const workflowLoading = ref(false);
/** 已加载候选列表的业务ID（避免节点回显反复请求；切换业务后自然重载） */
const loadedWorkflowsFor = ref("");
/** 配置的子流程已不存在（保留原值展示并提示重选） */
const missingWorkflow = ref(false);
let workflowSeq = 0;

const loadWorkflows = async (businessId: string) => {
  if (!businessId || !props.loader) return;
  if (loadedWorkflowsFor.value === businessId) return;
  const seq = ++workflowSeq;
  workflowLoading.value = true;
  try {
    const list = await props.loader.loadWorkflows(businessId);
    if (seq !== workflowSeq) return;
    workflowOptions.value = list;
    loadedWorkflowsFor.value = businessId;
  } finally {
    if (seq === workflowSeq) workflowLoading.value = false;
  }
};

/** 已定位过的失效流程ID（避免同一失效配置反复请求定位接口） */
let lastRestoredDefId = "";

/** 回显定位：definitionId 不在当前业务候选中时反查归属业务并切换；查不到则标记失效 */
const restoreDefinition = async (definitionId: string) => {
  if (!definitionId || !props.loader) {
    missingWorkflow.value = false;
    return;
  }
  if (workflowOptions.value.some(w => w.id === definitionId)) {
    missingWorkflow.value = false;
    return;
  }
  if (definitionId === lastRestoredDefId) return;
  lastRestoredDefId = definitionId;
  const info = props.loader.locateWorkflow ? await props.loader.locateWorkflow(definitionId) : null;
  if (!info) {
    missingWorkflow.value = true;
    return;
  }
  formData.businessId = info.businessId;
  await loadWorkflows(info.businessId);
  missingWorkflow.value = !workflowOptions.value.some(w => w.id === definitionId);
};

// ===================== 表单交互 =====================

/** 用户切换所属业务：清空子流程与映射（字段树随业务变化，原配置不可继续用） */
const onBusinessChange = () => {
  formData.definitionId = "";
  formData.inputRows = [];
  formData.outputRows = [];
  missingWorkflow.value = false;
  lastRestoredDefId = "";
  subDataModel.value = [];
  loadWorkflows(formData.businessId);
};

/** 用户重新选择子流程：失效标记复位 */
const onDefinitionChange = () => {
  missingWorkflow.value = false;
};

const modeTip = computed(() =>
  formData.mode === "sync"
    ? "同步：父流程等待子流程完成后继续，子流程输出可回写父流程；子流程被整体退回时父流程回退到上一人工节点"
    : "异步：触发后父流程立即继续，子流程独立流转且不回写；触发失败时父流程回退到上一人工节点"
);

const initiatorTip = computed(() =>
  formData.initiatorType === "prevOperator"
    ? "取最后一个操作的人（会签/或签）；系统自动推进（超时通过等）时回落为父流程发起人"
    : "子流程实例的发起人（“我的流程”归属、退回重提交任务与站内信收件人）"
);

// ===================== 节点 ⇄ 表单 双向同步 =====================

/** 表单 → 节点属性（businessId 不落库：definitionId 唯一确定工作流，归属业务可反查） */
const buildProperties = () => ({
  definitionId: formData.definitionId,
  mode: formData.mode,
  initiatorType: formData.initiatorType,
  initiatorAccount: formData.initiatorType === "fixed" ? formData.initiatorAccount : "",
  inputMapping: mappingObjectOf(formData.inputRows),
  outputMapping: mappingObjectOf(formData.outputRows)
});

let lastNodeId = "";

// 监听节点变化，更新表单（同一节点的属性回写不重置业务选择，避免与写回互相触发）
watch(
  () => props.node,
  async node => {
    if (!node) return;
    const nodeChanged = node.id !== lastNodeId;
    lastNodeId = node.id;
    if (nodeChanged) lastRestoredDefId = "";
    formData.name = node.text?.value || "";
    formData.definitionId = node.properties?.definitionId || "";
    formData.mode = node.properties?.mode === "async" ? "async" : "sync";
    const initiatorType = node.properties?.initiatorType;
    formData.initiatorType = initiatorType === "prevOperator" || initiatorType === "fixed" ? initiatorType : "parentInitiator";
    formData.initiatorAccount = node.properties?.initiatorAccount || "";
    formData.inputRows = mappingRowsOf(node.properties?.inputMapping);
    formData.outputRows = mappingRowsOf(node.properties?.outputMapping);
    if (nodeChanged || !formData.definitionId) {
      formData.businessId = props.loader?.currentBusinessId || "";
    }
    // 清理历史死属性（pcView/mobileView 已从子流程节点属性中移除；写 undefined 后 JSON 序列化时丢弃）
    const nodeProperties = node.properties || {};
    if (props.lf && ("pcView" in nodeProperties || "mobileView" in nodeProperties)) {
      props.lf.setProperties(node.id, { pcView: undefined, mobileView: undefined });
    }
    await loadWorkflows(formData.businessId);
    await restoreDefinition(formData.definitionId);
  },
  { immediate: true, deep: true }
);

// 监听表单变化，更新节点（与节点属性同值时跳过，避免“回显重建引用 → 写回 → 再回显”相互触发）
watch(
  formData,
  () => {
    if (props.disabled || !props.node || !props.lf) return;
    const next = buildProperties();
    const current = props.node.properties || {};
    const changed = Object.entries(next).some(([key, value]) => JSON.stringify(value) !== JSON.stringify(current[key]));
    if (!changed) return;
    props.lf.setProperties(props.node.id, next);
  },
  { deep: true }
);

// 所属业务变化时载入子侧字段树（映射字段选择用）
watch(
  () => formData.businessId,
  businessId => {
    if (!businessId) {
      subDataModel.value = [];
      return;
    }
    ensureSubDataModel(businessId);
  }
);

const handleNameChange = (value: string) => {
  if (!props.node || !props.lf) return;
  props.lf.updateText(props.node.id, value);
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: props.node.id, text: value } }));
};

const addMapping = (type: "input" | "output") => {
  const rows = type === "input" ? formData.inputRows : formData.outputRows;
  rows.push({ source: "", target: "" });
  ensureSubDataModel();
};

const removeMapping = (type: "input" | "output", index: number) => {
  const rows = type === "input" ? formData.inputRows : formData.outputRows;
  rows.splice(index, 1);
};

/**
 * 一侧选择变化后按新值校验组合：混配（整表对字段）或整表关系不一致时清空对侧。
 * 树的动态禁用已挡住大部分非法选择，此处兜底「改一侧导致对侧旧值失效」的场景（后改者优先）
 */
const onMappingChange = (type: "input" | "output", row: MappingRow, side: "source" | "target") => {
  const changed = side === "source" ? row.source : row.target;
  if (!changed) return;
  const otherField = side === "source" ? "target" : "source";
  const other = row[otherField];
  if (!other) return;
  const changedWhole = wholeTableCode(changed) !== null;
  if (changedWhole !== (wholeTableCode(other) !== null)) {
    row[otherField] = "";
    return;
  }
  if (!changedWhole) return;
  //行两侧：input 源=父；output 源=子
  const changedIsParent = type === "input" ? side === "source" : side === "target";
  const changedRelation = relationOfWholeKey(changed, changedIsParent ? props.dataModel || [] : subDataModel.value);
  const otherRelation = relationOfWholeKey(other, changedIsParent ? subDataModel.value : props.dataModel || []);
  if (changedRelation && otherRelation && changedRelation !== otherRelation) {
    row[otherField] = "";
  }
};
</script>

<style scoped lang="scss">
.subprocess-panel {
  padding: 12px 0;

  .panel-tip {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    color: #909399;

    &.warn {
      color: #e6a23c;
    }
  }

  .mapping-list {
    width: 100%;

    .mapping-row {
      margin-bottom: 8px;
    }

    .mapping-item {
      display: flex;
      gap: 6px;
      align-items: center;

      .mapping-select {
        flex: 1;
        min-width: 0;
      }

      .mapping-arrow {
        flex: none;
        font-size: 14px;
        color: #909399;
      }

      .mapping-remove {
        flex: none;
      }
    }

    .mapping-tip {
      margin-top: 2px;
      font-size: 12px;
      line-height: 1.4;
      color: #909399;

      &.warn {
        color: #e6a23c;
      }
    }
  }
}
</style>

<!-- 子流程下拉选项渲染在 body 弹层中，scoped 样式无法命中 -->
<style lang="scss">
.workflow-option-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;

  .workflow-option-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
