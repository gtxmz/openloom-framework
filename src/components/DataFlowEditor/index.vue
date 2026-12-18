<template>
  <div class="df-editor">
    <div v-if="!viewOnly" class="df-toolbar">
      <div class="df-toolbar__left">
        <el-tooltip content="撤销" placement="bottom">
          <el-button text class="df-icon-btn" :disabled="!canUndo" @click="canvasRef?.undo()">
            <Icon icon="carbon:undo" width="18" height="18" />
          </el-button>
        </el-tooltip>
        <el-tooltip content="重做" placement="bottom">
          <el-button text class="df-icon-btn" :disabled="!canRedo" @click="canvasRef?.redo()">
            <Icon icon="carbon:redo" width="18" height="18" />
          </el-button>
        </el-tooltip>
        <span class="df-toolbar__divider" />
        <el-tooltip content="放大" placement="bottom">
          <el-button text class="df-icon-btn" @click="canvasRef?.zoomIn()">
            <Icon icon="carbon:zoom-in" width="18" height="18" />
          </el-button>
        </el-tooltip>
        <el-tooltip content="缩小" placement="bottom">
          <el-button text class="df-icon-btn" @click="canvasRef?.zoomOut()">
            <Icon icon="carbon:zoom-out" width="18" height="18" />
          </el-button>
        </el-tooltip>
        <el-tooltip content="适应画布" placement="bottom">
          <el-button text class="df-icon-btn" @click="canvasRef?.fitView()">
            <Icon icon="carbon:fit-to-screen" width="18" height="18" />
          </el-button>
        </el-tooltip>
        <span class="df-toolbar__divider" />
        <el-tooltip content="导出JSON" placement="bottom">
          <el-button text class="df-icon-btn" @click="exportJson">
            <Icon icon="ep:download" width="18" height="18" />
          </el-button>
        </el-tooltip>
        <el-tooltip content="导入JSON" placement="bottom">
          <el-button text class="df-icon-btn" @click="importVisible = true">
            <Icon icon="ep:upload" width="18" height="18" />
          </el-button>
        </el-tooltip>
        <span class="df-toolbar__divider" />
        <span class="df-toolbar__label">失败策略</span>
        <el-select
          :model-value="failurePolicy"
          class="df-toolbar__policy"
          @update:model-value="value => emit('update:failurePolicy', value)"
        >
          <el-option label="整体失败（ABORT）" value="ABORT" />
          <el-option label="跳过失败节点（SKIP）" value="SKIP" />
          <el-option label="跳过失败分支（SKIP_BRANCH）" value="SKIP_BRANCH" />
        </el-select>
      </div>
      <div class="df-toolbar__right">
        <span class="df-toolbar__count">
          <b>{{ nodeCount }}</b> 个节点<span class="df-toolbar__dot">·</span><b>{{ edgeCount }}</b> 条连线
        </span>
        <span class="df-toolbar__divider" />
        <div class="df-toolbar__extra">
          <slot name="toolbar-extra">
            <el-button class="df-toolbar__check" @click="handleValidate">校验</el-button>
          </slot>
        </div>
      </div>
    </div>

    <el-alert v-if="!viewOnly && writeWarnings.length" class="df-write-alert" type="warning" :closable="false" show-icon>
      <template #title>
        <span class="df-write-alert__title">以下写入节点将排队串行执行</span>
      </template>
      <div class="df-write-alert__list">
        <div v-for="(warning, index) in writeWarnings" :key="index" class="df-write-alert__item">
          {{ warning.message }}
        </div>
      </div>
    </el-alert>

    <div class="df-body">
      <aside v-if="!viewOnly" class="df-palette">
        <div class="df-palette__head">
          <span class="df-palette__title">节点库</span>
          <span class="df-palette__count">{{ paletteTotal }}</span>
        </div>
        <div class="df-palette__search">
          <el-input v-model="paletteKeyword" clearable placeholder="搜索节点">
            <template #prefix>
              <Icon icon="carbon:search" width="14" height="14" />
            </template>
          </el-input>
        </div>
        <div class="df-palette__scroll">
          <div v-for="group in groupedMetas" :key="group.key" class="df-palette__group">
            <div class="df-palette__group-title">
              <span class="df-palette__dot" :class="`is-${group.key}`" />
              {{ group.label }}
            </div>
            <div
              v-for="meta in group.items"
              :key="meta.type"
              class="df-palette__item"
              :class="`is-${meta.group}`"
              draggable="true"
              @dragstart="handleDragStart($event, meta.type)"
            >
              <span class="df-palette__icon">
                <Icon :icon="paletteIcon(meta)" width="18" height="18" />
              </span>
              <span class="df-palette__text" :title="paletteDesc(meta) || meta.displayName">
                <span class="df-palette__name">
                  <span class="df-palette__name-text">{{ meta.displayName }}</span>
                  <MemResidentBadge v-if="meta.memResident" :budget="materializeBudget" />
                </span>
                <span v-if="paletteDesc(meta)" class="df-palette__desc">{{ paletteDesc(meta) }}</span>
              </span>
            </div>
          </div>
          <div v-if="!paletteTotal" class="df-palette__empty">没有匹配的节点</div>
        </div>
      </aside>

      <div class="df-canvas">
        <WorkflowCanvas
          ref="canvasRef"
          :model-value="canvasModel"
          :node-adapter="nodeAdapter"
          grid-type="dot"
          :grid-size="14"
          :notify="notify"
          :readonly="readonly || viewOnly"
          @ready="handleCanvasReady"
          @node-added="handleNodeClick"
          @node-click="handleNodeClick"
          @blank-click="handleNodeClick(null)"
          @rendered="handleRendered"
          @history-change="handleHistoryChange"
        />
        <div v-if="nodeCount === 0 && !viewOnly" class="df-canvas__empty">
          <div class="df-canvas__empty-card">
            <span class="df-canvas__empty-icon">
              <Icon icon="carbon:flow" width="36" height="36" />
            </span>
            <div class="df-canvas__empty-title">开始编排你的数据处理流</div>
            <div class="df-canvas__empty-desc">从左侧节点库拖入节点，按「读取 → 处理 → 写入」顺序连线</div>
            <el-button class="df-canvas__empty-btn" type="primary" @click="insertStartNode">
              <Icon icon="carbon:add" width="14" height="14" />
              插入「{{ startNodeLabel }}」节点
            </el-button>
            <div class="df-canvas__steps">
              <span>1 拖入节点</span>
              <span>2 连线编排</span>
              <span>3 试运行校验</span>
              <span>4 发布使用</span>
            </div>
          </div>
        </div>
      </div>

      <aside v-if="!viewOnly" class="df-property">
        <template v-if="selectedEdge">
          <div class="df-property__scroll">
            <EdgeConditionPanel
              :edge="selectedEdge"
              :fields="edgeConditionFields"
              :source-label="edgeSourceLabel"
              :target-label="edgeTargetLabel"
              :disabled="readonly"
              @update:properties="handleEdgePropsChange"
            />
          </div>
        </template>
        <template v-else-if="selectedNode">
          <div class="df-property__head">
            <span class="df-property__head-icon" :class="`is-${selectedDisplay.group}`">
              <Icon :icon="selectedDisplay.icon" width="16" height="16" />
            </span>
            <span class="df-property__heading">
              <span class="df-property__title-row">
                <span class="df-property__title">{{ selectedDisplay.label }}</span>
                <MemResidentBadge v-if="selectedMeta?.memResident" :budget="materializeBudget" />
                <el-tooltip content="查看该节点使用帮助" placement="top">
                  <el-button text class="df-property__help" aria-label="查看该节点使用帮助" @click="openNodeHelp">
                    <Icon icon="carbon:help" width="16" height="16" />
                  </el-button>
                </el-tooltip>
              </span>
              <span class="df-property__type">{{ selectedNodeType }}</span>
            </span>
            <span class="df-property__actions">
              <el-tooltip v-if="selectedMeta?.previewable" content="按当前配置取少量数据预览（只读）" placement="top">
                <el-button text class="df-property__preview" @click="openPreview">
                  <Icon icon="carbon:data-view-alt" width="14" height="14" />
                  预览
                </el-button>
              </el-tooltip>
            </span>
          </div>
          <div class="df-property__scroll">
            <div class="df-property__name">
              <el-input v-model="selectedName" placeholder="节点名称" @change="handleNameChange">
                <template #prepend>名称</template>
              </el-input>
            </div>
            <div v-if="!selectedMeta" class="df-property__warn">
              节点类型 {{ selectedNodeType }} 未在后端注册（或元数据未加载），无法配置属性
            </div>
            <NodePropertyForm
              v-else
              :fields="selectedMeta.properties"
              :model="selectedProps"
              :datasources="datasources"
              :template-vars="templateVars"
              :context-vars="contextVars"
              :sample-columns="sampleColumns"
              :input-columns="inputColumns"
              :issues="selectedIssues"
              :nest-depth="nestDepth"
              @update:model="handlePropsChange"
            />
            <div v-if="selectedNodeType === 'builtin:conditionBranch'" class="df-property__edge-tip">
              <Icon icon="carbon:information" width="14" height="14" />
              <span>选中该节点的出线可配置条件与默认线；命中哪条线就只执行哪条线。</span>
            </div>
          </div>
        </template>
        <div v-else class="df-property__placeholder">
          <span class="df-property__placeholder-icon">
            <Icon icon="carbon:settings-adjust" width="32" height="32" />
          </span>
          <div class="df-property__placeholder-title">属性配置</div>
          <div class="df-property__placeholder-desc">在画布中选中节点后，在这里配置数据源、SQL、字段映射等属性</div>
        </div>
      </aside>
    </div>

    <PreviewNodeDialog
      v-if="selectedNode"
      v-model="previewVisible"
      :node-id="selectedNode.id"
      :node-type="selectedNodeType"
      :node-name="selectedName"
      :properties="selectedProps"
      @sampled="handleNodeSampled"
    />

    <!-- 节点右键菜单 -->
    <ContextMenu :visible="menuVisible" :x="menuX" :y="menuY" :items="menuItems" @close="closeMenu" />

    <!-- 导入 JSON 对话框 -->
    <el-dialog
      v-model="importVisible"
      title="导入数据流 JSON"
      width="600px"
      draggable
      append-to-body
      :close-on-click-modal="false"
    >
      <el-input v-model="importText" type="textarea" :rows="15" placeholder="请粘贴数据流 JSON 数据" />
      <template #footer>
        <el-button @click="importVisible = false">取消</el-button>
        <el-button type="primary" @click="handleImportJson">确定导入</el-button>
      </template>
    </el-dialog>

    <!-- 导出 JSON 对话框 -->
    <JsonExportDialog
      v-model:visible="jsonExportVisible"
      :content="jsonExportContent"
      :errors="jsonExportErrors"
      title="导出数据流 JSON"
      file-name="data-flow"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import WorkflowCanvas from "@/components/WorkflowEditor/canvas/WorkflowCanvas.vue";
import ContextMenu from "@/components/WorkflowEditor/menu/ContextMenu.vue";
import JsonExportDialog from "@/components/WorkflowEditor/panels/JsonExportDialog.vue";
import type { WorkflowNotifyType } from "@/components/WorkflowEditor/hooks/useWorkflow";
import type { WorkflowMenuItem } from "@/components/WorkflowEditor/types";
import NodePropertyForm from "./NodePropertyForm.vue";
import PreviewNodeDialog from "./PreviewNodeDialog.vue";
import EdgeConditionPanel from "./panels/EdgeConditionPanel.vue";
import MemResidentBadge from "./controls/MemResidentBadge.vue";
import { createDataFlowNodeAdapter } from "./canvas/dataFlowCanvasAdapter";
import { getDataFlowNodeDisplay } from "./nodes/nodeDisplay";
import { createUpstreamColumnResolver } from "./utils/upstreamColumns";
import { columnSourcePorts } from "./utils/columnSource";
import { computeWriteMutexConflicts, type DataFlowWriteMutexConflict } from "./utils/writeMutex";
import { BUILTIN_DATA_FLOW_NODE_KEYS, toDataFlowRenderType } from "./extension/register";
import { GROUP_LABELS, GROUP_MEMBERS, GROUP_ORDER } from "./groups";
import type { DfDefinition, DfEdgeSpec, DfMaterializeBudget, DfNodeTypeMeta, DfPropertyField } from "./types/meta";
import type { ContextVarItem } from "./utils/contextVars";
import { collectGraphIssues, collectNodeIssues } from "./utils/propertyRules";
import { collectStructureIssues } from "./utils/structureRules";
import { findConflictingDefaultEdge } from "./utils/edgeDefault";

/**
 * 数据处理流设计器：节点库 + 画布 + 属性面板。
 *
 * 复用工作流画布内核（WorkflowCanvas）并注入数据流节点适配器；
 * 属性面板完全由后端 /dataflow/nodeTypes 下发的 propertySchema 驱动，新增节点无需改前端。
 * 宿主须在节点元数据就绪后再渲染本组件（适配器在 setup 期按元数据注册画布节点）。
 *
 * 编辑期状态保存在画布实例中；宿主保存/试运行时调用 getDefinition() 取当前图定义。
 */
const props = withDefaults(
  defineProps<{
    /** 图定义（打开设计器时传入；外部变更会触发画布重新渲染） */
    modelValue?: DfDefinition | null;
    /** 后端节点元数据（内置 + 业务扩展） */
    nodeTypes: DfNodeTypeMeta[];
    /** 数据源候选（节点属性 ds-ref 字段使用；dbType 供 SQL 补全方言推断） */
    datasources?: Array<{ name: string; label?: string; dbType?: string }>;
    /** 已知上下文变量名（SQL 模板参数提示） */
    templateVars?: string[];
    /** 上下文变量清单（带来源；var-list 属性的候选） */
    contextVars?: ContextVarItem[];
    /** 试运行结果中出现的列名（column-list 一键导入候选） */
    sampleColumns?: string[];
    /** 失败策略 */
    failurePolicy?: string;
    /** 物化预算上限（内存型节点徽标悬浮展示；取不到时降级为「由平台配置控制」） */
    materializeBudget?: DfMaterializeBudget | null;
    /** 宿主场景（API=动态接口；TASK=定时任务；用于接口输出唯一/末端等场景规则） */
    scene?: DataFlowOwnerType;
    /** 循环容器内部流程的嵌套深度（根画布 0，子流程弹窗逐层 +1；用于限制最多 3 层） */
    nestDepth?: number;
    /** 只读 */
    readonly?: boolean;
    /** 纯展示模式（隐藏工具栏/节点库/属性面板，只保留画布；运行记录链路回放用） */
    viewOnly?: boolean;
  }>(),
  {
    modelValue: null,
    datasources: () => [],
    templateVars: () => [],
    contextVars: () => [],
    sampleColumns: () => [],
    failurePolicy: "ABORT",
    materializeBudget: null,
    scene: "API",
    nestDepth: 0,
    readonly: false,
    viewOnly: false
  }
);

const emit = defineEmits<{
  (e: "update:failurePolicy", value: string): void;
  (e: "change"): void;
  /** 节点预览结果（宿主可据此补上下文变量的类型与示例值） */
  (e: "node-preview", payload: { nodeId: string; columns: DataFlowPreviewColumn[]; rows: Array<Record<string, any>> }): void;
  /** 请求查看当前选中节点的使用帮助（宿主打开帮助抽屉并定位到该节点类型） */
  (e: "help", nodeType: string): void;
}>();

/** 画布节点适配器：初始化展示登记表并在画布实例创建时注册节点 */
const nodeAdapter = createDataFlowNodeAdapter(props.nodeTypes, props.nestDepth ?? 0);
const metaByType = new Map(props.nodeTypes.map(meta => [meta.type, meta]));

const canvasRef = ref<InstanceType<typeof WorkflowCanvas> | null>(null);
const canUndo = ref(false);
const canRedo = ref(false);

/** 画布数据：节点保持 DfNodeSpec 形状，边保持 DfEdgeSpec 形状（由适配器双向转换） */
const toCanvasModel = (def: DfDefinition | null | undefined) => {
  if (!def) {
    return { id: "", name: "", version: 1, nodes: [], edges: [] };
  }
  return {
    id: "",
    name: "",
    version: 1,
    nodes: (def.nodes ?? []).map(node => ({
      id: node.id,
      type: node.type,
      name: node.name ?? "",
      x: node.x ?? 0,
      y: node.y ?? 0,
      properties: node.properties ?? {}
    })),
    edges: (def.edges ?? []).map(edge => ({ ...edge }))
  } as any;
};

/** 稳定序列化：键排序后比较，消除对象引用与键序差异，用于识别「宿主把本次变更原样回写」 */
const stableJson = (value: any): string => {
  const normalize = (input: any): any => {
    if (Array.isArray(input)) {
      return input.map(normalize);
    }
    if (input && typeof input === "object") {
      return Object.keys(input)
        .sort()
        .reduce<Record<string, any>>((acc, key) => {
          acc[key] = normalize(input[key]);
          return acc;
        }, {});
    }
    return input;
  };
  try {
    return JSON.stringify(normalize(value ?? null));
  } catch {
    return String(value);
  }
};

/**
 * 画布数据快照：仅在外部真正替换定义时更新。
 * <p>宿主收到 change 后会把定义回写回来，若直接绑定 props 会让画布整图重建——
 * 选中态丢失、属性输入失焦，且 Vue 节点尺寸测量回写属性会再次触发 change 形成重建环。</p>
 */
const canvasModel = shallowRef<any>(toCanvasModel(props.modelValue));

/** 最近一次从画布导出的定义指纹（宿主回写与之相同则视为自身变更的往返） */
let lastEmitted = "";

watch(
  () => props.modelValue,
  value => {
    if (stableJson(value) === lastEmitted) {
      return;
    }
    canvasModel.value = toCanvasModel(value);
  }
);

/** 图规模统计（渲染完成与每次历史变更后刷新，反映编辑期当前状态） */
const graphCounts = ref({ nodes: 0, edges: 0 });
/** 写入串行提示（同目标写节点只能排队执行，常驻提示条） */
const writeWarnings = ref<DataFlowWriteMutexConflict[]>([]);

/** 按当前图定义刷新写入串行提示 */
const refreshWriteWarnings = () => {
  writeWarnings.value = computeWriteMutexConflicts(getDefinition());
};

const refreshCounts = () => {
  const data = canvasRef.value?.getJsonData() as any;
  graphCounts.value = { nodes: data?.nodes?.length ?? 0, edges: data?.edges?.length ?? 0 };
  refreshWriteWarnings();
};

const nodeCount = computed(() => graphCounts.value.nodes);
const edgeCount = computed(() => graphCounts.value.edges);

/** 节点库搜索关键词（按名称/说明/类型过滤） */
const paletteKeyword = ref("");

/** 节点库分组（分组与名称来自后端元数据） */
const groupedMetas = computed(() => {
  const keyword = paletteKeyword.value.trim().toLowerCase();
  return GROUP_ORDER.map(key => ({
    key,
    label: GROUP_LABELS[key],
    items: props.nodeTypes
      .filter(meta => GROUP_MEMBERS[key].includes(meta.group))
      .filter(
        meta =>
          !keyword ||
          (meta.displayName ?? "").toLowerCase().includes(keyword) ||
          (meta.description ?? "").toLowerCase().includes(keyword) ||
          meta.type.toLowerCase().includes(keyword)
      )
  })).filter(group => group.items.length > 0);
});

/** 过滤后的节点总数（空搜索时显示全部） */
const paletteTotal = computed(() => groupedMetas.value.reduce((sum, group) => sum + group.items.length, 0));

const paletteDesc = (meta: DfNodeTypeMeta): string => meta.description ?? "";

/** 空画布快捷入口：首个读取节点 */
const startNodeMeta = computed(
  () => props.nodeTypes.find(meta => meta.group === "read") ?? props.nodeTypes[0]
);
const startNodeLabel = computed(() => startNodeMeta.value?.displayName ?? "节点");

/** 空画布一键插入起始节点，降低首次编排门槛 */
const insertStartNode = () => {
  if (!startNodeMeta.value) return;
  canvasRef.value?.addNode(startNodeMeta.value.type as any, 520, 280);
};

const paletteIcon = (meta: DfNodeTypeMeta): string =>
  getDataFlowNodeDisplay(toDataFlowRenderType(meta.type)).icon;

const notify = (type: WorkflowNotifyType, message: string): void => {
  if (type === "warning") ElMessage.warning(message);
  else if (type === "success") ElMessage.success(message);
  else if (type === "error") ElMessage.error(message);
  else ElMessage.info(message);
};

const handleDragStart = (event: DragEvent, nodeType: string): void => {
  event.dataTransfer?.setData("nodeType", nodeType);
};

const handleHistoryChange = (payload: { canUndo: boolean; canRedo: boolean }): void => {
  canUndo.value = payload.canUndo;
  canRedo.value = payload.canRedo;
  refreshCounts();
  refreshNodeValidity();
  const fingerprint = stableJson(getDefinition());
  if (fingerprint === lastEmitted) {
    return;
  }
  lastEmitted = fingerprint;
  emit("change");
  // 连线或上游配置变化会影响列清单候选，刷新一次（表元数据走会话缓存，命中时无请求）
  refreshInputColumns();
};

// ==================== 节点选中与属性编辑 ====================

const selectedNode = ref<any>(null);
const selectedName = ref("");
const selectedProps = ref<Record<string, any>>({});

const selectedNodeType = computed(() => (selectedNode.value ? nodeAdapter.fromLfNode(selectedNode.value) : ""));
const selectedMeta = computed(() => metaByType.get(selectedNodeType.value));
const selectedDisplay = computed(() => getDataFlowNodeDisplay(toDataFlowRenderType(selectedNodeType.value)));

/** 选中节点的属性问题（属性面板行内提示与画布标橙同源） */
const selectedIssues = computed(() => {
  const node = selectedNode.value;
  const meta = selectedMeta.value;
  if (!node || !meta) return [];
  // selectedProps 参与依赖收集：属性编辑替换节点数据后需要重新求值
  void selectedProps.value;
  return collectNodeIssues(
    {
      id: node.id,
      type: selectedNodeType.value,
      name: node.text?.value || selectedName.value || undefined,
      properties: node.properties ?? {}
    },
    meta
  );
});

// ==================== 上游输出列（列清单字段候选） ====================

/** 当前节点输入端口 → 上游输出列（含元数据；属性字段 columnSource=input:N 的候选项） */
const inputColumns = ref<Record<number, DataFlowColumnMeta[]>>({});

/** 上游列解析器：按当前画布定义逐次读取，穿透不改列结构的节点（惰性取定义，避开 setup 期声明顺序） */
const upstreamColumnResolver = createUpstreamColumnResolver(() => getDefinition());

/** 收集字段（含行内子字段）声明的列来源端口（columnSource 可逗号分隔多来源） */
const collectColumnPorts = (fields: DfPropertyField[]): Set<number> => {
  const ports = new Set<number>();
  const visit = (list: DfPropertyField[]) => {
    for (const field of list) {
      for (const port of columnSourcePorts(field.columnSource)) ports.add(port);
      if (field.itemFields?.length) visit(field.itemFields);
    }
  };
  visit(fields);
  return ports;
};

/** 按选中节点声明的列来源端口刷新上游列候选；无该声明时清空 */
const refreshInputColumns = async () => {
  const node = selectedNode.value;
  const ports = collectColumnPorts(selectedMeta.value?.properties ?? []);
  if (!node?.id || !ports.size) {
    inputColumns.value = {};
    return;
  }
  const nodeId = node.id as string;
  const entries = await Promise.all(
    [...ports].map(async port => [port, await upstreamColumnResolver(nodeId, port)] as const)
  );
  // 推导期间已切换选中节点时丢弃过期结果
  if (selectedNode.value?.id !== nodeId) return;
  const next: Record<number, DataFlowColumnMeta[]> = {};
  for (const [port, columns] of entries) {
    if (columns.length) next[port] = columns;
  }
  inputColumns.value = next;
};

watch(() => selectedNode.value?.id, refreshInputColumns);

// 选中变化广播给画布节点组件：选中态由节点组件自绘（描边用所属分类色），并留一份在画布模型上供挂载时补齐；
// 选中备注（装饰）节点时，其余节点据此变半透明（decorative 随事件下发）
watch(
  () => selectedNode.value?.id ?? null,
  id => {
    const lf = canvasRef.value?.lf;
    if (!lf) return;
    const decorative = Boolean(selectedMeta.value?.decorative);
    (lf.graphModel as any).__dfSelectedId = id;
    (lf.graphModel as any).__dfSelectedDecorative = decorative;
    lf.graphModel.eventCenter.emit("df:node-select", { id, decorative });
  }
);

const handleNodeClick = (data: any | null) => {
  selectedEdge.value = null;
  if (!data) {
    selectedNode.value = null;
    return;
  }
  selectedNode.value = data;
  selectedName.value = data.text?.value || "";
  const meta = metaByType.get(nodeAdapter.fromLfNode(data));
  const defaults: Record<string, any> = {};
  for (const field of meta?.properties ?? []) {
    if (field.defaultValue !== undefined && field.defaultValue !== null) {
      defaults[field.name] = field.defaultValue;
    }
  }
  selectedProps.value = { ...defaults, ...(data.properties ?? {}) };
  refreshNodeValidity();
};

const handlePropsChange = (next: Record<string, any>) => {
  const node = selectedNode.value;
  if (!node || !canvasRef.value?.lf) return;
  // setProperties 为合并语义：保留 width/height/_nodeType/_status 等内部运行态
  canvasRef.value.lf.setProperties(node.id, next);
  selectedProps.value = next;
  selectedNode.value = canvasRef.value.lf.getNodeModelById(node.id)?.getData() ?? selectedNode.value;
  refreshInputColumns();
  refreshNodeValidity();
  refreshWriteWarnings();
};

const handleNameChange = (value: string) => {
  const node = selectedNode.value;
  const lf = canvasRef.value?.lf;
  if (!node || !lf) return;
  lf.updateText(node.id, value);
  // 节点组件拿到的是 LogicFlow 模型实例（非 Vue 响应式），updateText 不触发重渲染，广播事件刷新画布名称
  lf.graphModel.eventCenter.emit("df:node-text-change", { id: node.id, value });
  selectedNode.value = lf.getNodeModelById(node.id)?.getData() ?? selectedNode.value;
  // 名称变更不进画布历史，手动记录指纹并通知宿主，避免宿主回写定义时整图重建
  lastEmitted = stableJson(getDefinition());
  refreshNodeValidity();
  refreshWriteWarnings();
  emit("change");
};

// ==================== 连线选中与边条件 ====================

/** 选中的边（仅条件分支的出线可配置条件，其余连线点击不进入面板） */
const selectedEdge = ref<DfEdgeSpec | null>(null);

/** 边条件候选字段：源节点上游列 + 上下文变量 + 循环内置变量 */
const edgeConditionFields = ref<string[]>([]);

const edgeSourceLabel = computed(() => {
  const edge = selectedEdge.value;
  if (!edge) return "上游";
  const node = getDefinition().nodes.find(item => item.id === edge.source);
  const meta = node ? metaByType.get(node.type) : undefined;
  return node?.name || meta?.displayName || node?.id || "上游";
});

const edgeTargetLabel = computed(() => {
  const edge = selectedEdge.value;
  if (!edge) return "下游";
  const node = getDefinition().nodes.find(item => item.id === edge.target);
  const meta = node ? metaByType.get(node.type) : undefined;
  return node?.name || meta?.displayName || node?.id || "下游";
});

/** 解析候选字段：源节点输入端口 0 的上游列 + 可引用的上下文变量 + item/index */
const refreshEdgeConditionFields = async () => {
  const edge = selectedEdge.value;
  if (!edge) {
    edgeConditionFields.value = [];
    return;
  }
  const vars = (props.contextVars ?? [])
    .filter(item => item.selectable && item.name)
    .map(item => item.name);
  const upstream = await upstreamColumnResolver(edge.source, 0);
  // 推导期间已切换选中边时丢弃过期结果
  if (selectedEdge.value?.id !== edge.id) return;
  edgeConditionFields.value = Array.from(new Set([...upstream.map(column => column.name), ...vars, "item", "index"]));
};

/** 点击连线：只有条件分支的出线进入条件配置 */
const selectEdgeById = (edgeId: string | undefined) => {
  const lf = canvasRef.value?.lf;
  if (!lf || !edgeId) return;
  const model = lf.getEdgeModelById(edgeId);
  if (!model) return;
  const spec = nodeAdapter.fromLfEdge(model.getData());
  const source = getDefinition().nodes.find(node => node.id === spec.source);
  if (source?.type !== "builtin:conditionBranch") return;
  selectedNode.value = null;
  selectedEdge.value = spec;
  void refreshEdgeConditionFields();
};

/** 画布连线点击事件（宿主画布内核只透传节点事件，连线由设计器自行监听） */
const handleEdgeClick = (payload: any) => {
  if (props.readonly) return;
  selectEdgeById(payload?.data?.id);
};

/** 节点显示名（默认线替换提示用） */
const nodeNameOf = (nodeId?: string): string => {
  const node = getDefinition().nodes.find(item => item.id === nodeId);
  return node?.name?.trim() || nodeId || "";
};

/** 写入边属性（图数据只认 condition/default，conditionMode/conditionRule 供回显） */
const handleEdgePropsChange = async (next: Record<string, any>) => {
  const edge = selectedEdge.value;
  const lf = canvasRef.value?.lf;
  if (!edge || !lf) return;
  const model = lf.getEdgeModelById(edge.id) as any;
  if (!model) return;

  // 条件分支同时只允许一条默认线：勾选新默认线时确认并替换同源旧默认线
  if (next.default === true && model.properties?.default !== true) {
    const conflict = findConflictingDefaultEdge(lf.graphModel.edges as any[], edge.id, model.sourceNodeId);
    if (conflict) {
      try {
        await ElMessageBox.confirm(
          `该条件分支已有默认连线「${nodeNameOf(conflict.sourceNodeId)} → ${nodeNameOf(conflict.targetNodeId)}」，` +
            "替换后原连线将变为普通条件连线（需配置条件），是否继续？",
          "替换默认连线",
          { type: "warning", confirmButtonText: "替换", cancelButtonText: "取消" }
        );
      } catch {
        return;
      }
      conflict.setProperties({ ...(conflict.properties ?? {}), default: false });
    }
  }

  model.setProperties({ ...(model.properties ?? {}), ...next });
  selectedEdge.value = nodeAdapter.fromLfEdge(model.getData());
  lastEmitted = stableJson(getDefinition());
  refreshNodeValidity();
  emit("change");
};

// ==================== 右键菜单 ====================

const menuVisible = ref(false);
const menuX = ref(0);
const menuY = ref(0);
const menuItems = ref<WorkflowMenuItem[]>([]);

/** 画布容器（ready 后可用，用于挂载原生 contextmenu 监听） */
let canvasContainer: HTMLElement | null = null;

const closeMenu = () => {
  menuVisible.value = false;
  menuItems.value = [];
};

/** 右键命中检测：返回点击位置对应的节点数据（节点包围盒，倒序取最上层） */
const hitTestNode = (canvasX: number, canvasY: number): any | null => {
  const lf = canvasRef.value?.lf;
  if (!lf) return null;
  const nodes = (lf.graphModel.nodes || []) as any[];
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (
      Math.abs(canvasX - node.x) <= (node.width || 0) / 2 &&
      Math.abs(canvasY - node.y) <= (node.height || 0) / 2
    ) {
      return node.getData();
    }
  }
  return null;
};

/** 复制节点：克隆后自动选中副本并打开属性面板 */
const cloneNode = (nodeId: string) => {
  const lf = canvasRef.value?.lf;
  if (!lf) return;
  const cloned = lf.cloneNode(nodeId) as any;
  if (cloned) {
    handleNodeClick(cloned);
    refreshCounts();
  }
};

/** 删除节点并清空属性面板 */
const removeNode = (nodeId: string) => {
  const lf = canvasRef.value?.lf;
  if (!lf) return;
  lf.deleteNode(nodeId);
  if (selectedNode.value?.id === nodeId) selectedNode.value = null;
  refreshCounts();
};

const openNodeMenu = (data: any, clientX: number, clientY: number) => {
  menuItems.value = [
    {
      label: "配置节点",
      icon: "ep:setting",
      onClick: () => handleNodeClick(data)
    },
    {
      label: "复制节点",
      icon: "ep:copy-document",
      onClick: () => cloneNode(data.id)
    },
    {
      label: "删除节点",
      icon: "ep:delete",
      danger: true,
      onClick: () => removeNode(data.id)
    }
  ];
  menuX.value = clientX;
  menuY.value = clientY;
  menuVisible.value = true;
};

/**
 * 原生 contextmenu 监听（挂在画布容器上）：
 * 不依赖 LogicFlow 内部事件代理，空白处也拦截浏览器默认菜单。
 */
const handleCanvasContextMenu = (event: MouseEvent) => {
  event.preventDefault();
  const lf = canvasRef.value?.lf;
  if (props.readonly || !lf) return;
  const position = lf.graphModel.getPointByClient({ x: event.clientX, y: event.clientY });
  const { x, y } = position.canvasOverlayPosition;
  const data = hitTestNode(x, y);
  if (!data) {
    closeMenu();
    return;
  }
  // 与 LogicFlow 内部行为一致：右键未选中节点时先选中它
  const model = lf.graphModel.getNodeModelById(data.id) as any;
  if (model && !model.isSelected) {
    lf.graphModel.selectNodeById(data.id);
  }
  handleNodeClick(data);
  openNodeMenu(data, event.clientX, event.clientY);
};

/** 画布实例（连线点击监听需在卸载时解绑） */
let canvasLf: any = null;

/** 画布就绪：挂载原生右键监听与连线点击监听（备注节点悬停变暗由节点组件经 df:note-hover 广播） */
const handleCanvasReady = (payload: { lf?: any; containerRef: HTMLElement | null }) => {
  canvasContainer = payload.containerRef;
  canvasLf = payload.lf ?? null;
  canvasContainer?.addEventListener("contextmenu", handleCanvasContextMenu);
  canvasLf?.on("edge:click", handleEdgeClick);
};

/** 点击菜单外部区域时关闭菜单 */
const handleDocumentPointerDown = (event: PointerEvent) => {
  if (!menuVisible.value) return;
  const target = event.target as HTMLElement;
  if (target.closest(".wf-context-menu")) return;
  closeMenu();
};

/** Esc 关闭菜单 */
const handleDocumentKeydown = (event: KeyboardEvent) => {
  if (event.key === "Escape") {
    closeMenu();
  }
};

onMounted(() => {
  document.addEventListener("pointerdown", handleDocumentPointerDown);
  document.addEventListener("keydown", handleDocumentKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", handleDocumentPointerDown);
  document.removeEventListener("keydown", handleDocumentKeydown);
  canvasContainer?.removeEventListener("contextmenu", handleCanvasContextMenu);
  canvasLf?.off("edge:click", handleEdgeClick);
  canvasLf = null;
  canvasContainer = null;
});

// ==================== 节点预览 ====================

const previewVisible = ref(false);

/** 预览完成：把样例数据回流给宿主（用于补上下文变量类型与示例值） */
const handleNodeSampled = ({ nodeId, result }: { nodeId: string; result: DataFlowPreviewResult }) => {
  emit("node-preview", { nodeId, columns: result.columns ?? [], rows: result.rows ?? [] });
};

/** 打开当前节点的使用帮助（由宿主渲染帮助抽屉并定位） */
const openNodeHelp = () => {
  const type = selectedNodeType.value;
  if (!type) return;
  emit("help", type);
};

/** 预览仅支持无上游输入的节点（有入边时数据依赖上游，单节点取不到数） */
const openPreview = () => {
  const node = selectedNode.value;
  const definition = getDefinition();
  if (definition.edges.some(edge => edge.target === node?.id)) {
    ElMessage.warning("该节点有上游输入，预览仅支持无输入连线的节点；请用「试运行」查看整图结果");
    return;
  }
  previewVisible.value = true;
};

// ==================== 校验与图数据导出 ====================

/**
 * 读取当前图定义（节点 type 为后端节点类型，边为 source/target/sourcePort/targetPort）
 *
 * @returns 图定义
 */
const getDefinition = (): DfDefinition => {
  // getJsonData 已通过 nodeAdapter 转换过一次：节点 type 为后端类型、边为 source/target 口径。
  // 这里不能再调 fromLfNode/fromLfEdge 二次转换，否则节点类型解析为空、边丢失端点。
  const data = canvasRef.value?.getJsonData() as any;
  const nodes = (data?.nodes ?? []).map((node: any) => ({
    id: node.id,
    type: node.type ?? "",
    name: node.name || undefined,
    x: node.x,
    y: node.y,
    properties: node.properties ?? {}
  }));
  const edges = (data?.edges ?? []).map((edge: any) => {
    const properties = edge.properties ?? {};
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourcePort: edge.sourcePort ?? 0,
      targetPort: edge.targetPort ?? 0,
      ...(Object.keys(properties).length ? { properties: { ...properties } } : {})
    };
  });
  return { nodes, edges, failurePolicy: props.failurePolicy as DfDefinition["failurePolicy"] };
};

/** 广播未配置/配置错误的节点（属性问题 + 图级问题），节点组件据此显示感叹号与原因；不写入图数据 */
const refreshNodeValidity = () => {
  const lf = canvasRef.value?.lf;
  if (!lf) return;
  const definition = getDefinition();
  const ids: string[] = [];
  const reasons: Record<string, string> = {};
  const mark = (id: string, message: string) => {
    if (!reasons[id]) reasons[id] = message;
    if (!ids.includes(id)) ids.push(id);
  };
  for (const node of definition.nodes) {
    const issues = collectNodeIssues(node, metaByType.get(node.type));
    if (issues.length) mark(node.id, issues[0].message);
  }
  for (const issue of collectGraphIssues(definition, props.scene)) {
    if (issue.nodeId) mark(issue.nodeId, issue.message);
  }
  (lf.graphModel as any).__dfInvalidIds = ids;
  (lf.graphModel as any).__dfInvalidReasons = reasons;
  lf.graphModel.eventCenter.emit("df:node-invalid", { ids, reasons });
};

/**
 * 本地结构校验（与后端 buildPlan 同口径）：节点类型注册与属性规则 → 连线端点/端口/入出边数 → 无环 → 图级规则
 *
 * @returns 校验通过返回空串，否则返回错误信息
 */
const validate = (): string => {
  const definition = getDefinition();
  if (!definition.nodes.length) return "画布为空，请先从左侧节点库拖入节点";
  // 节点属性：先类型注册，再必填/控件类型/字段规则（与后端 buildPlan 的节点遍历同序）
  for (const node of definition.nodes) {
    const meta = metaByType.get(node.type);
    if (!meta) return `节点 ${node.name || node.id} 的类型 ${node.type} 未在后端注册`;
    const issue = collectNodeIssues(node, meta)[0];
    if (issue) return issue.message;
  }
  // 连线端点/端口、入出边数、无环
  const structureIssue = collectStructureIssues(definition, metaByType, (props.nestDepth ?? 0) > 0)[0];
  if (structureIssue) return structureIssue.message;
  // 图级规则：常量重名、接口输出唯一/末端、定时任务禁接口输出
  const graphIssue = collectGraphIssues(definition, props.scene)[0];
  if (graphIssue) return graphIssue.message;
  return "";
};

const handleValidate = () => {
  const message = validate();
  if (message) {
    ElMessage.error(message);
    return;
  }
  ElMessage.success("校验通过");
};

// ==================== 导入导出 ====================

const jsonExportVisible = ref(false);
const jsonExportContent = ref("");
const jsonExportErrors = ref<string[]>([]);

/** 导出当前画布定义为 JSON（在对话框中预览后下载/复制） */
const exportJson = () => {
  const definition = getDefinition();
  if (!definition.nodes.length) {
    ElMessage.warning("画布为空，请先设计数据流");
    return;
  }
  jsonExportContent.value = JSON.stringify(definition, null, 2);
  const message = validate();
  jsonExportErrors.value = message ? [message] : [];
  jsonExportVisible.value = true;
};

const importVisible = ref(false);
const importText = ref("");

/**
 * 校验并规范化导入的定义（结构、节点类型、连线端点、失败策略）
 *
 * @param raw 解析后的 JSON 对象
 * @returns 定义对象；不合法时返回错误信息
 */
const normalizeImportedDefinition = (raw: any): DfDefinition | string => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "JSON 内容必须是对象";
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return "JSON 缺少 nodes / edges 数组";
  // 已注册节点类型：内置渲染键 + 后端下发的节点元数据
  const registeredTypes = new Set<string>([
    ...BUILTIN_DATA_FLOW_NODE_KEYS.map(key => `builtin:${key}`),
    ...props.nodeTypes.map(meta => meta.type)
  ]);
  const nodes: DfDefinition["nodes"] = [];
  const ids = new Set<string>();
  for (const item of raw.nodes) {
    const id = String(item?.id ?? "").trim();
    const type = String(item?.type ?? "").trim();
    if (!id || !type) return "节点缺少 id 或 type";
    if (ids.has(id)) return `节点 id 重复：${id}`;
    if (!registeredTypes.has(type)) return `节点类型未注册：${type}`;
    ids.add(id);
    nodes.push({
      id,
      type,
      name: item?.name ? String(item.name) : undefined,
      x: Number(item?.x) || 0,
      y: Number(item?.y) || 0,
      properties: item?.properties && typeof item.properties === "object" ? item.properties : {}
    });
  }
  const edges: DfEdgeSpec[] = [];
  for (const item of raw.edges) {
    const source = String(item?.source ?? "").trim();
    const target = String(item?.target ?? "").trim();
    if (!ids.has(source) || !ids.has(target)) return "连线端点不存在";
    const properties = item?.properties && typeof item.properties === "object" && !Array.isArray(item.properties)
      ? { ...item.properties }
      : {};
    edges.push({
      id: item?.id ? String(item.id) : `${source}_${target}_${edges.length}`,
      source,
      target,
      sourcePort: Number(item?.sourcePort) || 0,
      targetPort: Number(item?.targetPort) || 0,
      ...(Object.keys(properties).length ? { properties } : {})
    });
  }
  const policy = raw.failurePolicy;
  const failurePolicy = policy === "ABORT" || policy === "SKIP" || policy === "SKIP_BRANCH" ? policy : undefined;
  return { nodes, edges, failurePolicy };
};

/** 导入后的整图替换：渲染完成后刷新指纹并通知宿主，避免宿主回写时重复重建 */
let pendingImportPolicy: string | null = null;

const handleImportJson = () => {
  let raw: any;
  try {
    raw = JSON.parse(importText.value);
  } catch {
    ElMessage.error("JSON 解析失败，请检查数据格式");
    return;
  }
  const result = normalizeImportedDefinition(raw);
  if (typeof result === "string") {
    ElMessage.error(result);
    return;
  }
  const definition: DfDefinition = {
    ...result,
    failurePolicy: result.failurePolicy ?? (props.failurePolicy as DfDefinition["failurePolicy"])
  };
  closeMenu();
  selectedNode.value = null;
  canvasModel.value = toCanvasModel(definition);
  pendingImportPolicy = definition.failurePolicy ?? null;
  importVisible.value = false;
  importText.value = "";
  ElMessage.success("导入成功");
};

/** 渲染完成：刷新图规模与未配置标记；导入整图替换时再同步指纹并通知宿主 */
const handleRendered = () => {
  refreshCounts();
  refreshNodeValidity();
  if (!pendingImportPolicy) return;
  const current = getDefinition();
  lastEmitted = stableJson({ nodes: current.nodes, edges: current.edges, failurePolicy: pendingImportPolicy });
  emit("update:failurePolicy", pendingImportPolicy);
  emit("change");
  pendingImportPolicy = null;
};

// ==================== 试运行状态回显 ====================

/** 节点运行状态（试运行/运行记录回放时由宿主写入） */
interface DataFlowNodeRunBadge {
  /** 节点ID */
  nodeId: string;
  /** 状态：running/success/failed/skipped */
  status: "running" | "success" | "failed" | "skipped";
  /** 输出行数（有则显示徽标） */
  rowsOut?: number;
}

/**
 * 回写节点运行状态（清空传空数组）
 *
 * @param badges 节点状态清单
 */
const setNodeRunStatuses = (badges: DataFlowNodeRunBadge[]) => {
  const lf = canvasRef.value?.lf;
  if (!lf) return;
  for (const node of (lf.getGraphData() as any).nodes ?? []) {
    lf.setProperties((node as any).id, { _status: null });
  }
  for (const badge of badges) {
    lf.setProperties(badge.nodeId, { _status: { status: badge.status, rowsOut: badge.rowsOut } });
  }
};

/** 清除画布上的试运行状态标记 */
const clearNodeRunStatuses = () => setNodeRunStatuses([]);

// ==================== 运行链路回放 ====================

/** 连线原始描边快照（首次着色前保存，clearRunTrace 还原） */
const runTraceStyleBackup = new Map<string, Record<string, any>>();

/**
 * 回写运行链路：走通连线绿色高亮、未走通连线置灰（清空传空数组等价于全部置灰）
 *
 * @param edges 连线状态清单
 */
const setRunTrace = (edges: { edgeId: string; active: boolean }[]) => {
  const lf = canvasRef.value?.lf;
  if (!lf) return;
  const activeIds = new Set(edges.filter(item => item.active).map(item => item.edgeId));
  for (const edge of (lf.getGraphData() as any).edges ?? []) {
    const model = lf.graphModel.getEdgeModelById(edge.id) as any;
    if (!model) continue;
    if (!runTraceStyleBackup.has(edge.id)) {
      runTraceStyleBackup.set(edge.id, { ...(model.style || {}) });
    }
    const base = runTraceStyleBackup.get(edge.id) || {};
    const active = activeIds.has(edge.id);
    // setProperties 触发画布重绘，样式改动才会立即反映到连线
    lf.setProperties(edge.id, { _active: active });
    model.style = active
      ? { ...base, stroke: "#67C23A", strokeWidth: 2 }
      : { ...base, stroke: "#C0C4CC", strokeWidth: 1 };
  }
};

/** 清除运行链路着色，还原连线原始描边 */
const clearRunTrace = () => {
  const lf = canvasRef.value?.lf;
  if (!lf) return;
  runTraceStyleBackup.forEach((style, edgeId) => {
    const model = lf.graphModel.getEdgeModelById(edgeId) as any;
    if (model) {
      model.style = { ...style };
      lf.setProperties(edgeId, { _active: false });
    }
  });
  runTraceStyleBackup.clear();
};

/**
 * 选中指定节点（供外部按问题定位；节点不存在或画布未就绪时静默忽略）
 *
 * @param nodeId 节点ID
 */
const selectNode = (nodeId: string) => {
  const lf = canvasRef.value?.lf;
  if (!lf || !nodeId) return;
  const model = lf.getNodeModelById(nodeId);
  if (!model) return;
  handleNodeClick(model.getData());
  (lf as any).selectElementById?.(nodeId);
};

defineExpose({
  getDefinition,
  validate,
  selectNode,
  setNodeRunStatuses,
  clearNodeRunStatuses,
  setRunTrace,
  clearRunTrace,
  fitView: () => canvasRef.value?.fitView(),
  /** 画布实例是否已就绪（只读回放等外部着色需等待画布创建完成） */
  isReady: () => Boolean(canvasRef.value?.lf)
});
</script>

<style scoped lang="scss">
.df-editor {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  overflow: hidden;
  background: var(--el-bg-color, #fff);
}

.df-toolbar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  height: 52px;
  padding: 0 12px;
  background: var(--el-bg-color, #fff);
  border-bottom: 1px solid var(--el-border-color-lighter, #ebeef5);
}

.df-toolbar__left,
.df-toolbar__right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.df-toolbar__divider {
  width: 1px;
  height: 18px;
  margin: 0 8px;
  background: var(--el-border-color-lighter, #ebeef5);
}

.df-toolbar__label {
  margin-right: 2px;
  margin-left: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-toolbar__policy {
  width: 180px;
}

.df-toolbar__count {
  margin-right: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  b {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}

.df-toolbar__dot {
  margin: 0 6px;
}

.df-toolbar__check {
  border-radius: 6px;
}

.df-toolbar__extra {
  display: flex;
  align-items: center;
  gap: 12px;
}

.df-write-alert {
  flex: none;
  border-radius: 0;
  border-bottom: 1px solid var(--el-color-warning-light-7, #faecd8);
}

.df-write-alert__title {
  font-size: 12px;
  font-weight: 600;
}

.df-write-alert__list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.df-write-alert__item {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-color-warning-dark-2, #b88230);
}

.df-icon-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  color: var(--el-text-color-regular);
  border-radius: 6px;

  &:hover {
    background: var(--el-fill-color-light, #f5f7fa);
  }

  &.is-disabled,
  &:disabled {
    color: var(--el-text-color-placeholder, #a8abb2);
    background: transparent;
  }
}

.df-body {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

.df-palette {
  display: flex;
  flex: none;
  flex-direction: column;
  width: 236px;
  min-height: 0;
  background: var(--el-bg-color, #fff);
  border-right: 1px solid var(--el-border-color-lighter, #ebeef5);
}

.df-palette__head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  padding: 12px 12px 8px;
}

.df-palette__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.df-palette__count {
  min-width: 20px;
  height: 18px;
  padding: 0 6px;
  font-size: 11px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
  text-align: center;
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 9px;
}

.df-palette__search {
  flex: none;
  padding: 0 12px 10px;
}

.df-palette__scroll {
  flex: 1 1 auto;
  min-height: 0;
  padding: 2px 12px 12px;
  overflow: auto;
}

.df-palette__group + .df-palette__group {
  margin-top: 14px;
}

.df-palette__group-title {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 2px 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.df-palette__dot {
  width: 6px;
  height: 6px;
  background: #2c5ebb;
  border-radius: 50%;

  &.is-process {
    background: #7764ed;
  }

  &.is-script {
    background: #475569;
  }

  &.is-flow {
    background: #b3457a;
  }

  &.is-write {
    background: #529b2e;
  }

  &.is-var {
    background: #529b2e;
  }

  &.is-output {
    background: #529b2e;
  }

  &.is-other {
    background: #e2d97e;
  }
}

.df-palette__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  margin-bottom: 8px;
  cursor: grab;
  user-select: none;
  background: var(--el-bg-color, #fff);
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 10px;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    transform 0.15s ease;

  &:hover {
    border-color: var(--el-color-primary-light-5, #a0cfff);
    box-shadow: 0 4px 12px rgb(0 0 0 / 8%);
    transform: translateY(-1px);
  }

  &:active {
    cursor: grabbing;
    box-shadow: 0 2px 6px rgb(0 0 0 / 6%);
    transform: translateY(0);
  }
}

.df-palette__icon {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: #2c5ebb;
  background: #e8f0fd;
  border-radius: 8px;
}

.df-palette__item.is-process .df-palette__icon {
  color: #7764ed;
  background: #f0ecfe;
}

.df-palette__item.is-script .df-palette__icon {
  color: #475569;
  background: #eef1f5;
}

.df-palette__item.is-flow .df-palette__icon {
  color: #b3457a;
  background: #fbeaf1;
}

.df-palette__item.is-write .df-palette__icon {
  color: #529b2e;
  background: #edf8e9;
}

.df-palette__item.is-var .df-palette__icon {
  color: #529b2e;
  background: #edf8e9;
}

.df-palette__item.is-output .df-palette__icon {
  color: #529b2e;
  background: #edf8e9;
}

.df-palette__item.is-other .df-palette__icon {
  color: #b8860b;
  background: #fdf9be;
}

.df-palette__text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  line-height: 1.3;
}

.df-palette__name {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 16px;
  color: var(--el-text-color-primary);
}

.df-palette__name-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 节点库名称行内：字形重心比行盒中心低 1px，徽标框按实测上移 1px 使上下留白对称 */
.df-palette__name :deep(.df-mem-badge) {
  top: -1px;
}

.df-palette__desc {
  overflow: hidden;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-palette__empty {
  padding: 24px 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.df-canvas {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  background: #eef1f6;

  // LogicFlow 根节点自带白底，穿透覆盖为画布底色
  :deep(.lf-graph) {
    background: #eef1f6;
  }

  // 节点 HTML 层对指针穿透（内核 .custom-vue-node-content *），光标落在底层 SVG 节点组上，
  // 故在此声明移动光标；锚点/缩放手柄的元素自身规则优先
  :deep(.lf-node) {
    cursor: move;
  }
}

.df-canvas__empty {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.df-canvas__empty-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 400px;
  padding: 32px 28px 24px;
  text-align: center;
  pointer-events: auto;
  background: rgb(255 255 255 / 92%);
  border: 1px dashed var(--el-border-color, #dcdfe6);
  border-radius: 16px;
  box-shadow: 0 8px 24px rgb(0 0 0 / 6%);
}

.df-canvas__empty-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin-bottom: 14px;
  color: #2c5ebb;
  background: #e8f0fd;
  border-radius: 16px;
}

.df-canvas__empty-title {
  margin-bottom: 6px;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.df-canvas__empty-desc {
  margin-bottom: 18px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.df-canvas__empty-btn {
  border-radius: 8px;
}

.df-canvas__steps {
  display: flex;
  gap: 14px;
  margin-top: 20px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.df-property {
  display: flex;
  flex: none;
  flex-direction: column;
  width: 340px;
  min-height: 0;
  background: var(--el-bg-color, #fff);
  border-left: 1px solid var(--el-border-color-lighter, #ebeef5);
}

.df-property__head {
  display: flex;
  flex: none;
  gap: 10px;
  align-items: center;
  padding: 14px;
  border-bottom: 1px solid var(--el-border-color-lighter, #ebeef5);
}

.df-property__actions {
  display: inline-flex;
  flex: none;
  gap: 2px;
  align-items: center;
  margin-left: auto;
}

.df-property__help {
  flex: none;
  width: 16px;
  height: 16px;
  padding: 0;
  color: var(--el-text-color-secondary);
}

.df-property__preview {
  display: inline-flex;
  flex: none;
  gap: 4px;
  align-items: center;
  font-size: 12px;

  :deep(span) {
    display: inline-flex;
    gap: 4px;
    align-items: center;
  }
}

.df-property__head-icon {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: #7764ed;
  background: #f0ecfe;
  border-radius: 8px;

  &.is-read {
    color: #2c5ebb;
    background: #e8f0fd;
  }

  &.is-script {
    color: #475569;
    background: #eef1f5;
  }

  &.is-flow {
    color: #b3457a;
    background: #fbeaf1;
  }

  &.is-write {
    color: #529b2e;
    background: #edf8e9;
  }

  &.is-var {
    color: #529b2e;
    background: #edf8e9;
  }

  &.is-output {
    color: #529b2e;
    background: #edf8e9;
  }

  &.is-other {
    color: #b8860b;
    background: #fdf9be;
  }
}

.df-property__heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.df-property__title-row {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
  line-height: 16px;
}

.df-property__title {
  overflow: hidden;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-property__type {
  overflow: hidden;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-property__name {
  padding: 12px 14px 0;
}

.df-property__scroll {
  flex: 1 1 auto;
  min-height: 0;
  padding-bottom: 16px;
  overflow: auto;
}

.df-property__placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 0 32px;
  text-align: center;
}

.df-property__placeholder-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin-bottom: 14px;
  color: var(--el-text-color-placeholder, #a8abb2);
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 16px;
}

.df-property__placeholder-title {
  margin-bottom: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}

.df-property__placeholder-desc {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.df-property__warn {
  padding: 16px 14px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-color-warning);
}

.df-property__edge-tip {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  margin: 0 12px 12px;
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: #b3457a;
  background: #fbeaf1;
  border-radius: 8px;

  :deep(svg) {
    flex: none;
    margin-top: 1px;
  }
}
</style>
