<template>
  <div class="print-template-designer">
    <!-- 左侧字段树 -->
    <aside class="field-panel card">
      <div class="panel-title">数据字段</div>
      <el-input v-model="fieldKeyword" placeholder="搜索字段" clearable class="field-search" />
      <div class="field-tree">
        <el-tree
          ref="treeRef"
          :data="treeData"
          :props="{ label: 'label', children: 'children' }"
          node-key="id"
          draggable
          default-expand-all
          :expand-on-click-node="false"
          :filter-node-method="filterNode"
          :allow-drop="() => false"
          @node-drag-start="onNodeDragStart"
        >
          <template #default="{ data }">
            <span class="field-node">
              <span class="field-label">{{ data.label }}</span>
              <span v-if="data.subTable" class="field-badge">明细</span>
            </span>
          </template>
        </el-tree>
        <el-empty v-if="!dataModel.length" description="请先在模板上关联数据模型" :image-size="60" />
      </div>
      <div class="panel-tip">
        先在表格中选中目标单元格，再把字段拖到设计区插入占位符；拖入「明细」节点会在当前行创建表头、下一行创建数据模板行；把明细字段直接拖进任意单元格也会自动建成明细区（不重复表头），子表字段拖到明细模板行即绑定对应列。
      </div>
      <div class="panel-tip">
        设计区虚线框标出首页正文范围（纸宽减页边距）：纵向超出会自动分页；横向超宽时整页（表格、文字、图片）按同一比例缩放到纸宽，位置与大小同设计器一致。
      </div>
      <div class="panel-tip">
        需要图片时点格式工具栏的图片按钮，再选来源：本地图片与 Excel 一样压在选中格上，可拖动/拉伸；业务字段图片按数据里的文件 ID 逐格（明细逐行）显示。
        字段值本身是文件 ID 时，也可以选中该单元格，在右侧「单元格属性」把显示方式切为图片。
      </div>
    </aside>

    <!-- 右侧设计区 -->
    <section class="designer-main">
      <div class="designer-toolbar">
        <span class="toolbar-label">纸张</span>
        <el-select v-model="paperSize" style="width: 130px" @change="markDirty">
          <el-option v-for="item in paperSizeOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-radio-group v-model="orientation" @change="markDirty">
          <el-radio-button value="portrait">纵向</el-radio-button>
          <el-radio-button value="landscape">横向</el-radio-button>
        </el-radio-group>
        <span class="toolbar-label">页边距(mm)</span>
        <el-input v-model="marginsText" style="width: 150px" placeholder="上,右,下,左" @change="markDirty" />
        <div class="toolbar-spacer" />
        <span class="bind-summary">已绑定字段 {{ bindingCount }} 个 / 明细区 {{ expansions.length }} 个</span>
        <el-button @click="openExpansionSettings">明细扩展设置</el-button>
        <el-button @click="openHeaderFooterDialog">页眉页脚</el-button>
        <el-button :loading="saving" @click="resetDoc">重置</el-button>
        <el-button @click="openPreview">预览</el-button>
        <el-button type="primary" :loading="saving" @click="onSave">保存</el-button>
      </div>
      <div ref="univerWrapper" class="univer-wrapper">
        <div
          ref="univerContainer"
          class="univer-container"
          @dragover.prevent
          @drop.prevent="onContainerDrop"
          @keydown.capture="onDesignerKeydown"
        />
        <!-- 纸面正文范围提示：纯视觉层，不写入模板、不打印、不拦截鼠标；
             整层裁到表格画布内，滚动时不会溢到上方工具栏 -->
        <div v-if="paperGuide.visible" class="print-area-layer" :style="paperLayerStyle">
          <i v-for="(piece, index) in maskPieces" :key="index" class="mask-piece" :style="piece"></i>
          <div class="print-area-guide" :style="paperGuideStyle">
            <span class="print-area-label">{{ paperGuide.label }}</span>
          </div>
        </div>
        <!-- 扩展方向标记：每个明细列单元格内部各标一个方向箭头，点击即可切换方向 -->
        <div v-if="expansionMarkers.length" class="expansion-marker-layer">
          <el-tooltip
            v-for="marker in expansionMarkers"
            :key="marker.key"
            :content="marker.label"
            placement="top"
            :enterable="false"
          >
            <button
              type="button"
              class="expansion-marker"
              :style="{ left: `${marker.left}px`, top: `${marker.top}px` }"
              @mousedown.prevent
              @click.stop="toggleExpansionDirection(marker.id)"
            >
              <el-icon><ArrowRight v-if="marker.direction === 'horizontal'" /><ArrowDown v-else /></el-icon>
            </button>
          </el-tooltip>
        </div>
        <div v-if="loading" class="univer-loading">
          <el-icon class="is-loading"><Loading /></el-icon>
          <span>正在加载表格设计器…</span>
        </div>
      </div>
      <!-- 插入图片的本地文件入口：与 Excel 一致，选图后直接压在活动单元格上 -->
      <input ref="imageInputRef" type="file" accept="image/*" class="image-input" @change="onInsertImageChange" />
    </section>

    <!-- 单元格属性（对齐帆软右栏）：选中明细区内的单元格时调整扩展方向与父格 -->
    <aside class="property-panel card" :class="{ 'is-collapsed': propertyCollapsed }">
      <div class="panel-title">
        <span v-if="!propertyCollapsed">单元格属性</span>
        <el-tooltip :content="propertyCollapsed ? '展开单元格属性' : '收起单元格属性'" placement="left" :enterable="false">
          <el-button link class="panel-toggle" @click="propertyCollapsed = !propertyCollapsed">
            <el-icon>
              <ArrowRight v-if="propertyCollapsed" />
              <ArrowLeft v-else />
            </el-icon>
          </el-button>
        </el-tooltip>
      </div>
      <template v-if="!propertyCollapsed && (activeBinding || activeExpansion)">
        <el-form
          v-if="activeBinding"
          label-width="70px"
          label-position="left"
          size="small"
          class="property-form"
        >
          <el-form-item label="显示方式">
            <el-radio-group :model-value="activeDisplayMode" @change="onDisplayModeChange">
              <el-radio-button value="text">文本</el-radio-button>
              <el-radio-button value="image">图片</el-radio-button>
            </el-radio-group>
          </el-form-item>
        </el-form>
        <div v-if="activeBinding" class="property-tip">
          字段值是文件 ID（或 ID 数组）时切到「图片」：打印按单元格宽度出图，多张依次排列；值不是文件 ID 时仍按文本显示。
        </div>
        <el-form v-if="activeExpansion" label-width="70px" label-position="left" size="small" class="property-form">
          <el-form-item label="数据来源">
            <span class="property-value">{{ activeExpansion.subLabel || activeExpansion.subCode }}</span>
          </el-form-item>
          <el-form-item label="扩展方向">
            <el-select
              :model-value="activeExpansion.direction === 'horizontal' ? 'horizontal' : 'vertical'"
              style="width: 100%"
              @change="onDirectionChange"
            >
              <el-option label="纵向扩展 ↓" value="vertical" />
              <el-option label="横向扩展 →" value="horizontal" />
            </el-select>
          </el-form-item>
          <el-form-item label="模板行">
            <div class="range-row">
              <el-input-number
                :model-value="panelStartRow"
                :min="0"
                :controls="false"
                size="small"
                @change="value => onRangeChange('startRow', value)"
              />
              <span class="range-sep">至</span>
              <el-input-number
                :model-value="panelEndRow"
                :min="0"
                :controls="false"
                size="small"
                @change="value => onRangeChange('endRow', value)"
              />
            </div>
          </el-form-item>
          <el-form-item v-if="isHorizontalExpansion" label="每行列组">
            <el-input-number
              :model-value="panelColumnsPerRow"
              :min="1"
              :controls="false"
              size="small"
              style="width: 100%"
              @change="onColumnsPerRowChange"
            />
          </el-form-item>
          <el-form-item label="父格">
            <el-select
              :model-value="activeGroupBy"
              clearable
              :disabled="isHorizontalExpansion"
              placeholder="不分组"
              style="width: 100%"
              @change="onGroupByChange"
            >
              <el-option v-for="option in activeFieldOptions" :key="option.value" :label="option.label" :value="option.value" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="activeGroupBy" label="组内显示">
            <el-select :model-value="activeGroupDisplay" style="width: 100%" @change="onGroupDisplayChange">
              <el-option label="合并父格列" value="merge" />
              <el-option label="每组加组头行" value="header" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="activeGroupBy" label="组尾小计">
            <el-switch :model-value="Boolean(activeExpansion.groupSubtotal)" @change="onGroupSubtotalChange" />
          </el-form-item>
        </el-form>
        <template v-if="activeExpansion">
          <div v-if="isHorizontalExpansion && activeGroupBy" class="property-tip">
            横向扩展暂不支持父格分组，切回纵向后生效。
          </div>
          <div class="property-tip">
            父格按字段值分组：同值的明细连续排列，父格列只显示一次。可选字段为当前明细区已绑定的列。
          </div>
          <div class="property-tip">
            需要取消整块扩展时，清空该行明细字段即可（绑定解除后扩展区自动消失）。
          </div>
        </template>
      </template>
      <el-empty
        v-else-if="!propertyCollapsed"
        description="选中字段绑定或明细区内的单元格，可在这里调整显示方式与扩展"
        :image-size="60"
      />
    </aside>

    <!-- 公式输入器：输入 = 即出候选，函数/参数说明来自注册表 -->
    <FormulaEditor
      :visible="formulaEditorVisible"
      :initial-text="formulaEditorText"
      :fields="formulaFields"
      :anchor="formulaAnchor"
      :target-label="formulaTargetLabel"
      @cancel="closeFormulaEditor"
      @submit="onFormulaSubmit"
    />

    <!-- 插入图片来源选择：工具栏只放一个图片图标，点击后在这里选来源 -->
    <el-dialog v-model="imagePickerVisible" title="插入图片" width="360px" append-to-body destroy-on-close>
      <div class="image-picker-options">
        <button type="button" class="image-picker-option" @click="pickLocalImage">
          <el-icon class="image-picker-icon"><UploadFilled /></el-icon>
          <span class="image-picker-text">
            <span class="image-picker-title">本地图片</span>
            <span class="image-picker-desc">从电脑选择图片，压在选中格上，可拖动/拉伸</span>
          </span>
        </button>
        <button type="button" class="image-picker-option" @click="pickFieldImage">
          <el-icon class="image-picker-icon"><Picture /></el-icon>
          <span class="image-picker-text">
            <span class="image-picker-title">业务字段图片</span>
            <span class="image-picker-desc">按数据里的文件 ID 逐格（明细逐行）出图</span>
          </span>
        </button>
      </div>
    </el-dialog>

    <!-- 业务字段图片：选一个存文件 ID 的字段，整格按图片输出 -->
    <el-dialog v-model="imageFieldVisible" title="插入业务字段图片" width="520px" append-to-body destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="图片字段">
          <el-select v-model="imageFieldRef" filterable placeholder="选择存文件 ID 的字段" style="width: 100%">
            <el-option-group v-for="group in imageFieldGroups" :key="group.label" :label="group.label">
              <el-option v-for="item in group.options" :key="item.value" :label="item.label" :value="item.value" />
            </el-option-group>
          </el-select>
        </el-form-item>
      </el-form>
      <div class="dialog-tip">
        图片按单元格宽度等比显示，行高会被图片撑开（分页按撑开后的真实高度计算）。明细字段请放进明细区的行内，逐条显示各自的图片；
        字段值需要是平台文件 ID（图片上传组件保存的形态），已存完整网址的字段同样可用。
      </div>
      <template #footer>
        <el-button @click="imageFieldVisible = false">取消</el-button>
        <el-button type="primary" :disabled="!imageFieldRef" @click="confirmImageField">写入单元格</el-button>
      </template>
    </el-dialog>

    <!-- 明细扩展设置：调整方向、模板行组范围与横向列组数 -->
    <el-dialog v-model="expansionDialogVisible" title="明细扩展设置" width="760px" append-to-body destroy-on-close>
      <el-table :data="expansionDraft" size="small" border max-height="420">
        <el-table-column label="明细表" min-width="160">
          <template #default="{ row }">
            <span>{{ row.subLabel }}</span>
            <span class="expansion-code">{{ row.subCode }}</span>
          </template>
        </el-table-column>
        <el-table-column label="方向" width="160">
          <template #default="{ row }">
            <el-select v-model="row.direction" size="small">
              <el-option label="纵向（逐条向下）" value="vertical" />
              <el-option label="横向（逐条向右）" value="horizontal" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="起始行" width="110">
          <template #default="{ row }">
            <el-input-number v-model="row.startRow" size="small" :min="0" :step="1" :controls="false" style="width: 88px" />
          </template>
        </el-table-column>
        <el-table-column label="结束行" width="110">
          <template #default="{ row }">
            <el-input-number v-model="row.endRow" size="small" :min="0" :step="1" :controls="false" style="width: 88px" />
          </template>
        </el-table-column>
        <el-table-column label="每行列组" width="120">
          <template #default="{ row }">
            <el-input-number
              v-model="row.columnsPerRow"
              size="small"
              :min="1"
              :step="1"
              :controls="false"
              :disabled="row.direction !== 'horizontal'"
              style="width: 88px"
            />
          </template>
        </el-table-column>
      </el-table>
      <div class="dialog-tip">
        纵向：行组按明细条数自上而下复制；横向：每个行组内按「每行列组」把明细铺到右侧，列组整体右移，行组之间重复锚点表头。行号从 0
        开始（比设计器行号小 1），行组必须覆盖数据模板行（创建明细区时的下一行），字段列绑定只在该行生效。横向列组的列范围 =
        明细字段绑定覆盖的列区间；横向模式会占用扩展区右侧的列空间，右侧原有内容会随列组一起被复制，请把扩展区放在整行的最右侧。
      </div>
      <template #footer>
        <el-button @click="expansionDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmExpansionSettings">确定</el-button>
      </template>
    </el-dialog>

    <!-- 页眉页脚配置 -->
    <el-dialog v-model="headerFooterVisible" title="页眉页脚" width="600px" append-to-body destroy-on-close>
      <el-tabs v-model="headerFooterTab">
        <el-tab-pane v-for="section in headerFooterSections" :key="section.key" :label="section.label" :name="section.key">
          <el-form label-width="72px" size="small">
            <el-form-item label="启用">
              <el-switch v-model="headerFooterDraft[section.key].enabled" />
            </el-form-item>
            <el-form-item label="左侧">
              <ExpressionInput
                v-model="headerFooterDraft[section.key].left"
                :fields="headerFooterFields"
                prefix="{"
                :rows="1"
                resize="none"
                placeholder="如：XX公司"
              />
            </el-form-item>
            <el-form-item label="居中">
              <ExpressionInput
                v-model="headerFooterDraft[section.key].center"
                :fields="headerFooterFields"
                prefix="{"
                :rows="1"
                resize="none"
                placeholder="如：采购订单"
              />
            </el-form-item>
            <el-form-item label="右侧">
              <ExpressionInput
                v-model="headerFooterDraft[section.key].right"
                :fields="headerFooterFields"
                prefix="{"
                :rows="1"
                resize="none"
                placeholder="如：第{page}页 / 共{pages}页（输入 { 出候选）"
              />
            </el-form-item>
            <el-form-item label="高度(mm)">
              <el-input-number v-model="headerFooterDraft[section.key].height" :min="4" :max="40" :step="1" />
            </el-form-item>
            <el-form-item label="分隔线">
              <el-switch v-model="headerFooterDraft[section.key].border" />
            </el-form-item>
          </el-form>
        </el-tab-pane>
      </el-tabs>
      <div class="dialog-tip">
        可用变量：{page} 当前页、{pages} 总页数、{date} 日期、{time} 时间、{字段key} 主表字段。启用页眉或页脚后，预览与打印按页精确分页并逐页重复。
      </div>
      <template #footer>
        <el-button @click="headerFooterVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmHeaderFooter">确定</el-button>
      </template>
    </el-dialog>

    <!-- 设计期预览：按字段生成模拟数据，复用打印渲染器（只读，不触发保存） -->
    <PrintTemplatePreviewDialog
      v-if="previewVisible"
      v-model="previewVisible"
      :doc="previewDoc"
      :data-model="dataModel"
      :model-id="props.modelId"
      :paper-size="paperSize"
      :orientation="orientation"
      :margins="textToMargins(marginsText)"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import type { TreeNodeData } from "element-plus";
import { ArrowDown, ArrowLeft, ArrowRight, Loading, Picture, UploadFilled } from "@element-plus/icons-vue";
import type { DataModel } from "@/components/WorkflowEditor/types";
import {
  PAPER_SIZES,
  parseMargins,
  parsePrintTemplateDoc,
  type PrintCellBinding,
  type PrintExpansion,
  type PrintHeaderFooter,
  type PrintTemplateDoc
} from "./types";
import FormulaEditor from "./FormulaEditor.vue";
import PrintTemplatePreviewDialog from "./PrintTemplatePreviewDialog.vue";
import ExpressionInput from "@/components/ExpressionInput/ExpressionInput.vue";
import { buildHeaderFooterFields } from "./headerFooterVariables";
import { buildImpliedExpansions, collectDetailColumns } from "./impliedExpansions";
import { collectPlaceholderBindings, reconcileExpansions } from "./expansionReconcile";
import type { FormulaFieldOption } from "./formulaInput";
import { isImageFile, prepareImageFile } from "./imageSource";
import { buildImagePlaceholder, parseImagePlaceholder } from "./imageField";

defineOptions({ name: "PrintTemplateDesigner" });

const props = defineProps<{
  /** 模板文档 JSON（空=新建空白工作簿） */
  doc?: string;
  /** 字段树（主表字段 + 子表节点） */
  dataModel: DataModel[];
  /** 关联的主表数据模型ID（有值时预览可读取字段元数据，用于字典字段取标签） */
  modelId?: string;
  paperSize?: string;
  orientation?: string;
  margins?: string;
}>();

const emit = defineEmits<{
  (e: "save", payload: { doc: string; paperSize: string; orientation: string; margins: string }): void;
}>();

const paperSizeOptions = [
  { value: "A4", label: "A4" },
  { value: "A5", label: "A5" },
  { value: "B5", label: "B5" },
  { value: "CUSTOM", label: "自定义" }
];

const univerContainer = ref<HTMLDivElement>();
const univerWrapper = ref<HTMLDivElement>();
const treeRef = ref();
const loading = ref(true);
const saving = ref(false);
const fieldKeyword = ref("");
const paperSize = ref(props.paperSize || "A4");
const orientation = ref(props.orientation || "portrait");
const marginsText = ref(marginsToText(props.margins));

const bindings = ref<Record<string, PrintCellBinding>>({});
const expansions = ref<PrintExpansion[]>([]);
const bindingCount = computed(() => Object.keys(bindings.value).length);

/** Univer 文档版本号（命令执行后自增，驱动公式候选中的单元格列表刷新） */
const docVersion = ref(0);

/**
 * 深拷贝字段树节点
 * <p>字段树节点是纯 JSON 数据，递归复制 children 即可与父组件数据完全隔离；
 * 树内拖放虽然已用 allow-drop 禁止，仍保留隔离作为兜底，避免任何树操作改到父组件数组。</p>
 * @param nodes 字段树节点
 * @returns 深拷贝后的节点数组
 */
const cloneTreeNodes = (nodes: DataModel[]): DataModel[] =>
  nodes.map(node => ({
    ...node,
    children: node.children ? cloneTreeNodes(node.children) : undefined
  }));

/** 左侧字段树数据（父组件 dataModel 的深拷贝，避免树内操作污染数据源） */
const treeData = computed<DataModel[]>(() => cloneTreeNodes(props.dataModel));

/** 明细扩展设置草稿项（把可选字段补成可编辑的具体类型） */
interface ExpansionDraft extends PrintExpansion {
  direction: "vertical" | "horizontal";
  startRow: number;
  endRow: number;
  columnsPerRow: number;
}

/** 明细扩展设置是否显示 */
const expansionDialogVisible = ref(false);
/** 明细扩展设置草稿（仅当前工作表，确认后写回 expansions） */
const expansionDraft = ref<ExpansionDraft[]>([]);
/** 当前工作表最大行号（校验行范围用；0 表示拿不到，跳过上限校验） */
const expansionDialogMaxRow = ref(0);

/** 页眉页脚配置（随模板文档保存，渲染器据此逐页重复并计算页码） */
const headerConfig = ref<PrintHeaderFooter>(createHeaderFooter());
const footerConfig = ref<PrintHeaderFooter>(createHeaderFooter());

/** 页眉页脚默认值 */
function createHeaderFooter(): PrintHeaderFooter {
  return { enabled: false, left: "", center: "", right: "", height: 8, border: true };
}

/** 由 doc 还原的原始文档（重置用） */
let originalDoc: PrintTemplateDoc | null = null;
/** Univer 实例（动态加载，保持 any 避免框架包引入类型依赖） */
let univerInstance: any = null;
let univerAPI: any = null;
/** 当前拖拽中的字段节点 */
let draggingField: DataModel | null = null;
/** 设计期预览是否显示 */
const previewVisible = ref(false);
/** 预览使用的模板文档 JSON（打开预览时生成一次快照，不影响设计内容与保存） */
const previewDoc = ref("");
/** Univer 命令监听句柄（卸载时统一释放） */
let commandDisposables: Array<{ dispose?: () => void }> = [];
/** 是否正在同步绑定（防止样式复位引发的命令再次触发同步） */
let syncingBindings = false;
/** 绑定同步是否已排队（节流到下一帧） */
let syncScheduled = false;

function marginsToText(margins?: string) {
  if (!margins) return "15,15,15,15";
  try {
    const obj = JSON.parse(margins);
    return [obj.top, obj.right, obj.bottom, obj.left].map((v: any) => (v ?? 15)).join(",");
  } catch {
    return "15,15,15,15";
  }
}

function textToMargins(text: string) {
  const parts = text.split(/[,，\s]+/).filter(Boolean).map(Number);
  const [top, right, bottom, left] = [parts[0] ?? 15, parts[1] ?? 15, parts[2] ?? 15, parts[3] ?? 15];
  return JSON.stringify({ top, right, bottom, left });
}

const markDirty = () => {
  // 纸张配置变化在保存时一并提交，无需额外状态
};

const filterNode = (value: string, data: TreeNodeData) => {
  if (!value) return true;
  return String(data.label ?? "").toLowerCase().includes(value.toLowerCase());
};

watch(fieldKeyword, val => treeRef.value?.filter(val));

/** 创建空白工作簿快照（A4 纵向，10 列 × 30 行网格） */
const createBlankWorkbook = () => {
  const sheetId = "sheet_print";
  return {
    id: "workbook_print",
    name: "打印模板",
    sheetOrder: [sheetId],
    sheets: {
      [sheetId]: {
        id: sheetId,
        name: "Sheet1",
        rowCount: 60,
        columnCount: 20,
        defaultColumnWidth: 100,
        defaultRowHeight: 28
      }
    }
  };
};

/** 解析模板文档 */
const parseDoc = (doc?: string): PrintTemplateDoc | null => parsePrintTemplateDoc(doc);

/** 打开（或重建）Univer 设计器 */
const initUniver = async (doc?: string) => {
  loading.value = true;
  destroyUniver();
  await nextTick();
  try {
    // Univer 表格核心样式随设计器懒加载（框架包对该依赖 external，由宿主仓库解析注入）
    await import("@univerjs/preset-sheets-core/lib/index.css");
    // 绘图相关样式与 facade 扩展：图片是画布上的浮层，必须与表格同一套 Univer 渲染
    await import("@univerjs/sheets-drawing/facade");
    await import("@univerjs/sheets-drawing-ui/lib/index.css");
    await import("@univerjs/drawing-ui/lib/index.css");
    const { createUniver, LocaleType, mergeLocales } = await import("@univerjs/presets");
    const { UniverSheetsCorePreset } = await import("@univerjs/preset-sheets-core");
    const { UniverSheetsDrawingPlugin } = await import("@univerjs/sheets-drawing");
    const { UniverSheetsDrawingUIPlugin } = await import("@univerjs/sheets-drawing-ui");
    // 图片面板/绘图基础服务先于表格绘图插件注册（SheetsDrawingUI 的 DependentOn 要求）
    const { UniverDrawingPlugin } = await import("@univerjs/drawing");
    const { UniverDrawingUIPlugin } = await import("@univerjs/drawing-ui");
    const { UniverDocsDrawingPlugin } = await import("@univerjs/docs-drawing");
    const zhCN = (await import("@univerjs/preset-sheets-core/locales/zh-CN")).default;
    const zhDrawing = (await import("@univerjs/sheets-drawing-ui/locale/zh-CN")).default;
    const zhDrawingUI = (await import("@univerjs/drawing-ui/locale/zh-CN")).default;
    const preset = UniverSheetsCorePreset({
      container: univerContainer.value!,
      // 顶部栏必须保留：header 是 Ribbon 总开关，置 false 会连格式工具栏（字体/颜色/边框）一起消失。
      // 「顶部标题条」改由样式隐藏菜单行（见下方 .univer-container :deep 规则），工具栏与右键菜单保留；
      // 底部仅关闭工作表标签栏（含新增工作表入口），保留缩放条
      header: true,
      toolbar: true,
      footer: { sheetBar: false, statisticBar: false, zoomSlider: true },
      contextMenu: true
    });
    const created = createUniver({
      locale: LocaleType.ZH_CN,
      locales: { [LocaleType.ZH_CN]: mergeLocales(zhCN, zhDrawing, zhDrawingUI) },
      presets: [preset],
      // 官方绘图插件：浮层图片的拖动/缩放/裁剪由插件自带的画布交互处理，
      // 设计器只提供「插入图片」入口与打印端的图片图层
      plugins: [
        UniverDrawingPlugin,
        UniverDrawingUIPlugin,
        UniverDocsDrawingPlugin,
        UniverSheetsDrawingPlugin,
        UniverSheetsDrawingUIPlugin
      ]
    });
    univerInstance = created.univer;
    univerAPI = created.univerAPI;

    const parsed = parseDoc(doc);
    originalDoc = parsed ? JSON.parse(JSON.stringify(parsed)) : null;
    bindings.value = parsed?.bindings ? { ...parsed.bindings } : {};
    expansions.value = parsed?.expansions ? JSON.parse(JSON.stringify(parsed.expansions)) : [];
    // 旧模板只有明细字段绑定、没有扩展区配置：按行补出隐式扩展区，
    // 让「明细扩展设置」能看到并在保存时固化为显式配置（渲染器侧另有同口径兜底）
    Object.keys((parsed?.workbook as any)?.sheets ?? {}).forEach(sheetId => {
      buildImpliedExpansions(sheetId, bindings.value, expansions.value).forEach(expansion => {
        expansion.subLabel = findSubLabel(expansion.subCode);
        expansions.value.push(expansion);
      });
    });
    headerConfig.value = parsed?.header ? { ...createHeaderFooter(), ...parsed.header } : createHeaderFooter();
    footerConfig.value = parsed?.footer ? { ...createHeaderFooter(), ...parsed.footer } : createHeaderFooter();
    univerAPI.createWorkbook(parsed?.workbook ?? createBlankWorkbook());
    // 工作簿创建后再挂菜单：Ribbon 与右键菜单的挂载点此时才就绪
    registerDesignerMenus();
    registerBindingWatchers();
    registerGuideWatchers();
    docVersion.value += 1;
    // 旧模板带着自动标记底色：等表格完成一帧渲染后复位，避免底色继续留在编辑器并进入打印；
    // 随后跑一次结构对账，清掉「快照里文本已不是占位符」的历史残留绑定与扩展区
    requestAnimationFrame(() => {
      if (!univerAPI) return;
      clearAutoBackgrounds();
      scheduleStructureReconcile();
    });
  } catch (e) {
    console.error("[print-template] Univer 初始化失败", e);
    ElMessage.error("表格设计器加载失败，请刷新后重试");
  } finally {
    loading.value = false;
  }
};

/**
 * 注册设计器内的 Univer 菜单
 * <p>插入图片迁到「开始」格式工具栏（字体/边框旁）：Ribbon 下拉只渲染一级菜单项，
 * 子菜单容器会被丢弃（点击后只剩空面板），因此这里只放一个图标按钮，来源选择交给 Vue 弹层。
 * 右键绘图只会弹出 contextMenu.drawing 位置，因此「删除图片」不会出现在普通单元格的右键菜单里。
 * 菜单随 Univer 实例重建，无需手动释放。</p>
 */
function registerDesignerMenus() {
  if (!univerAPI) return;
  /** 删除当前选中的图片（右键命中绘图时 transformer 已选中该对象） */
  const deleteActiveImages = () => {
    const sheet = univerAPI?.getActiveWorkbook?.()?.getActiveSheet?.();
    const images = sheet?.getActiveImages?.() ?? [];
    if (!images.length) {
      ElMessage.warning("请先选中要删除的图片");
      return;
    }
    sheet?.deleteImages?.(images);
    markDirty();
    ElMessage.success("图片已删除");
  };
  try {
    // showLabel 缺省 false：按钮只显图标，标题仅作 tooltip/无障碍文本
    univerAPI
      .createMenu({
        id: "openloom-print-image",
        title: "插入图片",
        icon: "AddImageIcon",
        tooltip: "插入图片",
        gridLayout: { row: 1, column: 1, rowSpan: 2, showLabel: false },
        action: () => openImagePicker()
      })
      .appendTo("ribbon.start.format");
    univerAPI
      .createMenu({
        id: "openloom-print-delete-image",
        title: "删除图片",
        icon: "DeleteIcon",
        action: deleteActiveImages
      })
      .appendTo("contextMenu.drawing|contextMenu.others");
  } catch (error) {
    console.warn("[print-template] 注册设计器菜单失败", error);
  }
}

const destroyUniver = () => {
  commandDisposables.forEach(disposable => {
    try {
      disposable?.dispose?.();
    } catch {
      // 忽略监听释放异常
    }
  });
  commandDisposables = [];
  guideDisposables.forEach(disposable => {
    try {
      disposable?.dispose?.();
    } catch {
      // 忽略监听释放异常
    }
  });
  guideDisposables = [];
  guideTimers.forEach(id => window.clearTimeout(id));
  guideTimers = [];
  guideObserver?.disconnect?.();
  guideObserver = null;
  paperGuide.value.visible = false;
  try {
    univerInstance?.dispose?.();
  } catch {
    // 忽略销毁异常
  }
  univerInstance = null;
  univerAPI = null;
};

/** ==================== 绑定与背景同步 ==================== */

/** 会改动单元格内容的命令 ID（撤销/重做另由事件监听覆盖） */
const BINDING_SYNC_COMMANDS = new Set([
  "sheet.mutation.set-range-values",
  "sheet.command.clear-selection-content",
  "sheet.command.cut",
  "sheet.command.paste",
  "sheet.command.paste-value",
  "sheet.mutation.insert-row",
  "sheet.mutation.remove-row",
  "sheet.mutation.insert-column",
  "sheet.mutation.remove-column",
  "sheet.mutation.move-rows",
  "sheet.mutation.move-columns"
]);

/**
 * 读取单元格当前文本
 * <p>兼容字符串、数值与富文本/公式对象；取不到时返回空串（按"内容已清空"处理）。</p>
 * @param sheet 工作表 facade
 * @param row 行号
 * @param col 列号
 * @returns 单元格文本
 */
const readCellText = (sheet: any, row: number, col: number): string => {
  try {
    const value = sheet?.getRange?.(row, col)?.getValue?.();
    if (value === null || value === undefined) return "";
    if (typeof value === "object") {
      if (typeof (value as any).toPlainText === "function") return String((value as any).toPlainText());
      const raw = (value as any).v ?? (value as any).f;
      return raw === null || raw === undefined ? "" : String(raw);
    }
    return String(value);
  } catch (error) {
    console.warn("[print-template] 读取单元格文本失败", error);
    return "";
  }
};

/**
 * 复位单元格背景
 * <p>FRange.setBackgroundColor(null) 没有清除语义，必须走 SetStyleCommand 的 bg=null。</p>
 * @param unitId 工作簿 ID
 * @param sheetId 工作表 ID
 * @param row 行号
 * @param col 列号
 */
const resetCellBackground = (unitId: string, sheetId: string, row: number, col: number) => {
  try {
    const result = univerAPI?.executeCommand?.("sheet.command.set-style", {
      unitId,
      subUnitId: sheetId,
      range: { startRow: row, endRow: row, startColumn: col, endColumn: col },
      style: { type: "bg", value: { rgb: null } }
    });
    if (result && typeof result.catch === "function") {
      result.catch((error: unknown) => console.warn("[print-template] 重置单元格背景失败", error));
    }
  } catch (error) {
    console.warn("[print-template] 重置单元格背景失败", error);
  }
};

/**
 * 判断命令是否需要触发结构对账
 * <p>内容编辑命令直接命中；行/列插入、删除、移动会改变绑定所处位置，
 * 用命名模式兜底（Univer 不同版本命令 ID 略有差异，宁可多跑一次对账）。</p>
 * @param id 命令 ID
 * @returns 是否需要对账
 */
const shouldReconcile = (id: string): boolean =>
  BINDING_SYNC_COMMANDS.has(id) || /^sheet\.(?:mutation|command)\.[a-z-]*(?:row|column)[a-z-]*$/.test(id);

/**
 * 字段 key → 展示名：子表字段查子表节点，主表字段查主表节点；取不到回退字段 key
 * @param subCode 子表编码（主表字段为空）
 * @param fieldKey 字段 key
 * @returns 展示名
 */
const resolveBindingLabel = (subCode: string | undefined, fieldKey: string): string => {
  if (subCode) return subFieldLabels(subCode).get(fieldKey) ?? fieldKey;
  const node = props.dataModel.find(item => !item.subTable && item.fieldKey === fieldKey);
  return String(node?.label ?? fieldKey);
};

/**
 * 比较两份绑定表是否等价（只比字段归属，展示名不参与）
 * @param left 旧绑定
 * @param right 新绑定
 * @returns 是否等价
 */
const sameBindingMap = (
  left: Record<string, PrintCellBinding>,
  right: Record<string, PrintCellBinding>
): boolean => {
  const leftKeys = Object.keys(left);
  if (leftKeys.length !== Object.keys(right).length) return false;
  return leftKeys.every(key => {
    const current = right[key];
    const previous = left[key];
    return (
      !!current &&
      previous.fieldKey === current.fieldKey &&
      String(previous.subCode ?? "") === String(current.subCode ?? "")
    );
  });
};

/**
 * 结构对账：以单元格占位符文本为准重建绑定，并按绑定收缩扩展区
 * <p>清空单元格、删除整行、撤销重做后，绑定与扩展区必须一起收敛：
 * 文本是占位符就恢复绑定；扩展区某列找不到绑定就撤该列，列全撤掉就删整个扩展区；
 * 行号跟随绑定实际所在行（删行 / 插行后自动校正）。</p>
 */
const reconcileStructure = () => {
  if (syncingBindings) return;
  const sheet = univerAPI?.getActiveWorkbook?.()?.getActiveSheet?.();
  if (!sheet) return;
  const sheetId = String(sheet.getSheetId?.() ?? "");
  const snapshot = sheet.getWorkbook?.()?.save?.();
  const cellData: Record<string, Record<string, any>> = snapshot?.sheets?.[sheetId]?.cellData ?? {};
  const texts: Record<string, string> = {};
  Object.entries(cellData).forEach(([rowKey, rowCells]) => {
    Object.entries(rowCells ?? {}).forEach(([colKey]) => {
      const row = Number(rowKey);
      const col = Number(colKey);
      if (!Number.isInteger(row) || !Number.isInteger(col)) return;
      const text = readCellText(sheet, row, col).trim();
      if (text) texts[`${row},${col}`] = text;
    });
  });
  syncingBindings = true;
  try {
    const prefix = `${sheetId}!`;
    const parsed = collectPlaceholderBindings(sheetId, texts, resolveBindingLabel);
    const current: Record<string, PrintCellBinding> = {};
    Object.entries(bindings.value).forEach(([key, value]) => {
      if (key.startsWith(prefix)) current[key] = value;
    });
    if (!sameBindingMap(current, parsed)) {
      const next = { ...bindings.value };
      Object.keys(next).forEach(key => {
        if (key.startsWith(prefix)) delete next[key];
      });
      Object.assign(next, parsed);
      bindings.value = next;
    }
    const coordBindings: Record<string, PrintCellBinding> = {};
    Object.entries(parsed).forEach(([key, value]) => {
      coordBindings[key.slice(prefix.length)] = value;
    });
    const nextExpansions = reconcileExpansions(expansions.value, sheetId, coordBindings);
    if (JSON.stringify(nextExpansions) !== JSON.stringify(expansions.value)) {
      const removed = expansions.value.length - nextExpansions.length;
      expansions.value = nextExpansions;
      markDirty();
      scheduleGuideUpdate();
      if (removed > 0) ElMessage.info("明细字段已清空，对应明细区已移除");
    }
  } finally {
    syncingBindings = false;
  }
  // 文本编辑后占位符可能变成/取消图片标记，面板的显示方式跟着刷新
  refreshActiveCoord();
};

/** 排队对账（节流到下一帧，避免一次编辑触发多次扫描） */
const scheduleStructureReconcile = () => {
  if (syncingBindings || syncScheduled) return;
  syncScheduled = true;
  requestAnimationFrame(() => {
    syncScheduled = false;
    reconcileStructure();
  });
};

/**
 * 清理历史模板遗留的自动底色
 * <p>旧版本会给字段绑定格与明细区写入黄/蓝底色，这些底色会随模板进入打印结果。
 * 打开模板后遍历快照，只对「绑定格、明细区格、占位符/公式文本格」中确实带背景的单元格复位，
 * 用户手动染色的普通单元格不受影响。</p>
 */
const clearAutoBackgrounds = () => {
  const workbook = univerAPI?.getActiveWorkbook?.();
  const unitId = String(workbook?.getUnitId?.() ?? "");
  const snapshot = workbook?.save?.();
  if (!workbook || !unitId || !snapshot?.sheets) return;
  const styles: Record<string, any> = snapshot.styles ?? {};
  /** 判断快照单元格是否带背景（s 可能是样式索引或内联样式对象） */
  const hasBackground = (cell: any): boolean => {
    const style = cell?.s;
    if (!style) return false;
    const resolved = typeof style === "string" ? styles[style] : style;
    return !!resolved?.bg;
  };
  Object.entries(snapshot.sheets as Record<string, any>).forEach(([sheetId, sheet]) => {
    const targets = new Set<string>();
    const cellData: Record<string, Record<string, any>> = sheet?.cellData ?? {};
    // 占位符文本与公式文本一定是设计器写入的，历史版本给它们都染过底色
    Object.entries(cellData).forEach(([rowKey, rowCells]) => {
      Object.entries(rowCells ?? {}).forEach(([colKey, cell]) => {
        const raw = typeof cell === "object" && cell !== null ? (cell as any).f ?? (cell as any).v : cell;
        const text = typeof raw === "string" ? raw.trim() : "";
        if (/^\[[^\]]+\]$/.test(text) || text.startsWith("=")) targets.add(`${rowKey},${colKey}`);
      });
    });
    Object.keys(bindings.value).forEach(key => {
      const [bindingSheetId, coord] = key.split("!");
      if (bindingSheetId === sheetId && coord) targets.add(coord);
    });
    expansions.value
      .filter(expansion => expansion.sheetId === sheetId)
      .forEach(expansion => {
        const templateRow = Number(expansion.templateRow ?? 0);
        const headerRow = Number(expansion.headerRow ?? templateRow);
        const startRow = Number(expansion.startRow ?? templateRow);
        const endRow = Number(expansion.endRow ?? templateRow);
        Object.keys(expansion.columns ?? {}).forEach(colKey => {
          // -1 表示没有表头行（自动推导的扩展区），不参与表头范围计算
          if (headerRow >= 0 && Number.isInteger(headerRow)) targets.add(`${headerRow},${colKey}`);
          for (let row = startRow; row <= endRow; row++) targets.add(`${row},${colKey}`);
        });
      });
    targets.forEach(coord => {
      const [row, col] = coord.split(",").map(Number);
      if (!Number.isInteger(row) || !Number.isInteger(col)) return;
      if (!hasBackground(cellData[String(row)]?.[String(col)])) return;
      resetCellBackground(unitId, sheetId, row, col);
    });
  });
};

/** 内容变更后的统一处理：刷新公式候选中的单元格列表并排队对账 */
const handleDocumentChanged = () => {
  docVersion.value += 1;
  scheduleStructureReconcile();
};

/** 注册命令与撤销/重做监听（卸载时统一释放） */
const registerBindingWatchers = () => {
  const workbook = univerAPI?.getActiveWorkbook?.();
  if (!workbook) return;
  commandDisposables.push(
    workbook.onCommandExecuted((command: { id?: string }) => {
      if (command?.id && shouldReconcile(command.id)) handleDocumentChanged();
    })
  );
  const Event = univerAPI?.Event;
  if (Event?.Undo) commandDisposables.push(univerAPI.addEvent(Event.Undo, handleDocumentChanged));
  if (Event?.Redo) commandDisposables.push(univerAPI.addEvent(Event.Redo, handleDocumentChanged));
};

/* ==================== 纸面正文范围提示 ==================== */

/** 毫米转 CSS 像素（与打印渲染器同一换算基准） */
const MM_TO_PX = 96 / 25.4;

interface PaperGuide {
  visible: boolean;
  /** 正文框几何（相对设计区容器） */
  left: number;
  top: number;
  width: number;
  height: number;
  /** 表格画布几何（相对设计区容器），用于把遮罩限制在画布内 */
  canvasLeft: number;
  canvasTop: number;
  canvasWidth: number;
  canvasHeight: number;
  label: string;
}

/** 纸面正文范围（相对设计区容器的屏幕几何） */
const paperGuide = ref<PaperGuide>({
  visible: false,
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  canvasLeft: 0,
  canvasTop: 0,
  canvasWidth: 0,
  canvasHeight: 0,
  label: ""
});

/** 提示层容器样式：整层限制在表格画布矩形内，超出部分裁掉 */
const paperLayerStyle = computed(() => ({
  left: `${paperGuide.value.canvasLeft}px`,
  top: `${paperGuide.value.canvasTop}px`,
  width: `${paperGuide.value.canvasWidth}px`,
  height: `${paperGuide.value.canvasHeight}px`
}));

/** 提示框样式：绝对定位在提示层内（换算成相对画布的坐标），不参与布局 */
const paperGuideStyle = computed(() => ({
  left: `${paperGuide.value.left - paperGuide.value.canvasLeft}px`,
  top: `${paperGuide.value.top - paperGuide.value.canvasTop}px`,
  width: `${paperGuide.value.width}px`,
  height: `${paperGuide.value.height}px`
}));

/** 提示层事件句柄（重建与卸载时释放） */
let guideDisposables: Array<{ dispose?: () => void }> = [];
/** 设计区容器尺寸监听 */
let guideObserver: ResizeObserver | null = null;
/** 初始化阶段的兜底重算定时器（首帧画布未就绪时量化不到） */
let guideTimers: number[] = [];
/** 提示层重算是否已排队 */
let guideScheduled = false;

/**
 * 解析 A1 左上角在画布内容坐标系中的位置
 * <p>内容坐标含行号栏/列标栏偏移，与拖拽落点换算（resolveCellByRect）同一口径；
 * 优先用单元格矩形，取不到时退回骨架上的表头偏移字段。</p>
 * @param sheet 工作表
 * @param skeleton 表格骨架
 * @returns 内容坐标原点；均取不到时为 0
 */
const resolveContentOrigin = (sheet: any, skeleton: any) => {
  try {
    const rect = sheet.getRange?.(0, 0)?.getCellRect?.();
    if (rect && Number.isFinite(rect.left) && Number.isFinite(rect.top)) {
      return { x: Number(rect.left), y: Number(rect.top) };
    }
  } catch (error) {
    console.warn("[print-template] 读取单元格矩形失败，改用骨架表头偏移", error);
  }
  const headerX = Number(skeleton?.rowHeaderWidthAndMarginLeft);
  const headerY = Number(skeleton?.columnHeaderHeightAndMarginTop);
  return { x: Number.isFinite(headerX) ? headerX : 0, y: Number.isFinite(headerY) ? headerY : 0 };
};

/**
 * 计算纸面正文区域在画布上的屏幕几何
 * <p>屏幕坐标 = 画布左上 + (内容坐标 − 滚动) × 缩放，与拖拽落点换算同一口径；
 * 正文尺寸 = 纸张宽高减页边距（mm × 96/25.4），横向时宽高互换。</p>
 */
const computePaperGuide = () => {
  const wrapper = univerWrapper.value;
  const sheet = univerAPI?.getActiveWorkbook?.()?.getActiveSheet?.();
  if (!wrapper || !sheet) {
    paperGuide.value.visible = false;
    return;
  }
  const skeleton = sheet.getSkeleton?.();
  const canvasRect = getCanvasRect();
  if (!skeleton || !canvasRect) {
    paperGuide.value.visible = false;
    return;
  }
  const paper = PAPER_SIZES[paperSize.value] ?? PAPER_SIZES.A4;
  const margins = parseMargins(textToMargins(marginsText.value));
  const landscape = orientation.value === "landscape";
  const pageWidth = landscape ? paper.height : paper.width;
  const pageHeight = landscape ? paper.width : paper.height;
  const contentWidth = Math.max(10, pageWidth - margins.left - margins.right);
  const contentHeight = Math.max(10, pageHeight - margins.top - margins.bottom);
  // 页眉页脚占用正文区上下两端，打印时可容纳的内容高度要同步扣减（与渲染器分页口径一致）
  const headerHeight = headerConfig.value?.enabled ? Number(headerConfig.value.height ?? 8) : 0;
  const footerHeight = footerConfig.value?.enabled ? Number(footerConfig.value.height ?? 8) : 0;
  const usableHeight = Math.max(10, contentHeight - headerHeight - footerHeight);
  const scaleX = Number(skeleton.scaleX) || 1;
  const scaleY = Number(skeleton.scaleY) || 1;
  const scrollX = Number(skeleton.scrollX) || 0;
  const scrollY = Number(skeleton.scrollY) || 0;
  const origin = resolveContentOrigin(sheet, skeleton);
  const wrapperRect = wrapper.getBoundingClientRect();
  const canvasLeft = canvasRect.left - wrapperRect.left;
  const canvasTop = canvasRect.top - wrapperRect.top;
  paperGuide.value = {
    visible: true,
    left: canvasLeft + (origin.x - scrollX) * scaleX,
    // 正文框从页眉下方开始，避免把页眉占用的高度算成可打印内容
    top: canvasTop + (origin.y - scrollY) * scaleY + headerHeight * MM_TO_PX * scaleY,
    width: contentWidth * MM_TO_PX * scaleX,
    height: usableHeight * MM_TO_PX * scaleY,
    // 画布几何与设计区容器求交，避免遮罩溢出到工具栏等界面
    canvasLeft,
    canvasTop,
    canvasWidth: Math.max(0, Math.min(canvasRect.width, wrapperRect.width - canvasLeft)),
    canvasHeight: Math.max(0, Math.min(canvasRect.height, wrapperRect.height - canvasTop)),
    label: `${paperSize.value === "CUSTOM" ? "自定义" : paperSize.value} ${landscape ? "横向" : "纵向"} · 首页可打印 ${Math.round(contentWidth)}×${Math.round(usableHeight)}mm`
  };
};

/** 扩展方向标记（屏幕坐标，相对画布左上角） */
interface ExpansionMarker {
  /** 标记键（扩展区 + 列号，同一扩展区每列各一个标记） */
  key: string;
  /** 扩展区标识 */
  id: string;
  /** 扩展方向 */
  direction: "vertical" | "horizontal";
  /** 标记中心点 x */
  left: number;
  /** 标记中心点 y */
  top: number;
  /** 悬停说明 */
  label: string;
}

/** 当前工作表各扩展区的方向标记 */
const expansionMarkers = ref<ExpansionMarker[]>([]);

/**
 * 计算扩展方向标记位置
 * <p>对齐帆软：标记落在单元格左上角内部，纵向单元格显示朝下箭头、横向显示朝右箭头；
 * 坐标与纸面提示同口径：屏幕坐标 = 画布左上 + (内容坐标 − 滚动) × 缩放。
 * 取不到单元格矩形（画布未就绪、行列隐藏、尺寸为 0）时跳过该区。</p>
 */
const computeExpansionMarkers = () => {
  const wrapper = univerWrapper.value;
  const sheet = univerAPI?.getActiveWorkbook?.()?.getActiveSheet?.();
  const canvasRect = getCanvasRect();
  if (!wrapper || !sheet || !canvasRect) {
    expansionMarkers.value = [];
    return;
  }
  const skeleton = sheet.getSkeleton?.();
  if (!skeleton) {
    expansionMarkers.value = [];
    return;
  }
  const sheetId = String(sheet.getSheetId?.() ?? "");
  const scaleX = Number(skeleton.scaleX) || 1;
  const scaleY = Number(skeleton.scaleY) || 1;
  const scrollX = Number(skeleton.scrollX) || 0;
  const scrollY = Number(skeleton.scrollY) || 0;
  const wrapperRect = wrapper.getBoundingClientRect();
  const canvasLeft = canvasRect.left - wrapperRect.left;
  const canvasTop = canvasRect.top - wrapperRect.top;
  const canvasRight = canvasLeft + Math.max(0, canvasRect.width);
  const canvasBottom = canvasTop + Math.max(0, canvasRect.height);
  const markers: ExpansionMarker[] = [];
  expansions.value
    .filter(item => item.sheetId === sheetId)
    .forEach(item => {
      const cols = Object.keys(item.columns ?? {})
        .map(Number)
        .filter(value => Number.isFinite(value));
      if (!cols.length) return;
      const templateRow = Number(item.templateRow ?? 0);
      const startRow = Number(item.startRow ?? templateRow);
      const endRow = Number(item.endRow ?? templateRow);
      const horizontal = item.direction === "horizontal";
      const anchorRow = horizontal ? Math.max(startRow, endRow) : templateRow;
      // 每个绑定了明细字段的单元格各标一个方向箭头；标记压在单元格左上角内部，不压在两格交界
      cols.forEach(col => {
        try {
          const rect = sheet.getRange?.(anchorRow, col)?.getCellRect?.();
          if (!rect) return;
          const width = Number(rect.width) * scaleX;
          const height = Number(rect.height) * scaleY;
          if (width <= 0 || height <= 0) return;
          const left = canvasLeft + (Number(rect.left) - scrollX) * scaleX;
          const top = canvasTop + (Number(rect.top) - scrollY) * scaleY;
          // 左上角内缩 9px；单元格过窄/过矮时按半宽半高收，避免标记越出格线
          const markerLeft = left + Math.min(9, width / 2);
          const markerTop = top + Math.min(9, height / 2);
          // 单元格中心滚出可视画布时跳过该标记
          const centerX = left + width / 2;
          const centerY = top + height / 2;
          if (centerX < canvasLeft || centerX > canvasRight) return;
          if (centerY < canvasTop || centerY > canvasBottom) return;
          markers.push({
            key: `${item.id}-${col}`,
            id: item.id,
            direction: horizontal ? "horizontal" : "vertical",
            left: markerLeft,
            top: markerTop,
            label: horizontal ? "横向扩展（逐条向右）：点击切换为纵向" : "纵向扩展（逐条向下）：点击切换为横向"
          });
        } catch {
          // 单个单元格换算失败不影响其它标记
        }
      });
    });
  expansionMarkers.value = markers;
};

/** 点击方向标记：纵向 ↔ 横向切换 */
const toggleExpansionDirection = (id: string) => {
  const target = expansions.value.find(item => item.id === id);
  if (!target) return;
  target.direction = target.direction === "horizontal" ? "vertical" : "horizontal";
  markDirty();
  scheduleGuideUpdate();
  ElMessage.success(target.direction === "horizontal" ? "已切换为横向扩展（箭头朝右）" : "已切换为纵向扩展（箭头朝下）");
};

/**
 * 遮罩分片：只压暗画布内、正文框以外的区域
 * <p>坐标相对提示层（提示层原点即画布左上角）；用四块矩形拼合（上/下/左/右），
 * 与正文框求交后挖空，避免整片外扩阴影把工具栏和画布外界面一起压暗；
 * 正文框完全移出可视区时退化为整块画布压暗。</p>
 */
const maskPieces = computed(() => {
  const g = paperGuide.value;
  if (!g.visible || g.canvasWidth <= 0 || g.canvasHeight <= 0) return [];
  const canvasWidth = g.canvasWidth;
  const canvasHeight = g.canvasHeight;
  // 正文框换算成相对画布的坐标
  const frameLeft = g.left - g.canvasLeft;
  const frameTop = g.top - g.canvasTop;
  const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
  // 洞 = 正文框 ∩ 画布；无交集时洞退化为画布上沿的一条零高线
  const hLeft = clamp(frameLeft, 0, canvasWidth);
  const hTop = clamp(frameTop, 0, canvasHeight);
  const hRight = clamp(frameLeft + g.width, 0, canvasWidth);
  const hBottom = clamp(frameTop + g.height, 0, canvasHeight);
  const px = (v: number) => `${Math.round(v)}px`;
  const pieces = [
    { left: px(0), top: px(0), width: px(canvasWidth), height: px(hTop) },
    { left: px(0), top: px(hBottom), width: px(canvasWidth), height: px(canvasHeight - hBottom) },
    { left: px(0), top: px(hTop), width: px(hLeft), height: px(hBottom - hTop) },
    { left: px(hRight), top: px(hTop), width: px(canvasWidth - hRight), height: px(hBottom - hTop) }
  ];
  return pieces.filter(piece => parseFloat(piece.width) > 0 && parseFloat(piece.height) > 0);
});

/** 排队重算纸面提示（滚动/缩放高频触发，节流到下一帧） */
const scheduleGuideUpdate = () => {
  if (guideScheduled) return;
  guideScheduled = true;
  requestAnimationFrame(() => {
    guideScheduled = false;
    computePaperGuide();
    computeExpansionMarkers();
  });
};

/** 注册纸面提示的更新监听：缩放、滚动、骨架变化、命令执行与容器尺寸 */
const registerGuideWatchers = () => {
  guideDisposables.forEach(disposable => {
    try {
      disposable?.dispose?.();
    } catch {
      // 忽略监听释放异常
    }
  });
  guideDisposables = [];
  const Event = univerAPI?.Event;
  if (Event) {
    [Event.SheetZoomChanged, Event.Scroll, Event.SheetSkeletonChanged]
      .filter(Boolean)
      .forEach((type: string) => guideDisposables.push(univerAPI.addEvent(type, scheduleGuideUpdate)));
  }
  const workbook = univerAPI?.getActiveWorkbook?.();
  if (workbook?.onCommandExecuted) guideDisposables.push(workbook.onCommandExecuted(scheduleGuideUpdate));
  // 选区变化要同步右侧属性面板与方向标记（选中明细区外的格子时面板收起）
  if (workbook?.onSelectionChange) {
    guideDisposables.push(
      workbook.onSelectionChange(() => {
        refreshActiveCoord();
        scheduleGuideUpdate();
      })
    );
  }
  refreshActiveCoord();
  if (typeof ResizeObserver !== "undefined" && univerWrapper.value) {
    guideObserver?.disconnect?.();
    guideObserver = new ResizeObserver(scheduleGuideUpdate);
    guideObserver.observe(univerWrapper.value);
  }
  scheduleGuideUpdate();
  // Univer 首帧渲染完成前量不到真实画布，补两次延迟重算兜底
  guideTimers.forEach(id => window.clearTimeout(id));
  guideTimers = [window.setTimeout(scheduleGuideUpdate, 300), window.setTimeout(scheduleGuideUpdate, 1200)];
};

/** 纸张、页边距或页眉页脚改动后立即重算提示框 */
watch([paperSize, orientation, marginsText], scheduleGuideUpdate);
watch([headerConfig, footerConfig], scheduleGuideUpdate, { deep: true });
// 扩展区增删改后方向标记要跟着移动或消失
watch(expansions, scheduleGuideUpdate, { deep: true });

const resetDoc = () => {
  const doc = originalDoc ? JSON.stringify(originalDoc) : "";
  initUniver(doc);
};

/** el-tree 拖拽开始：记录字段并把标识写入 dataTransfer */
const onNodeDragStart = (_node: any, event: DragEvent) => {
  draggingField = _node?.data ?? null;
  if (draggingField && event?.dataTransfer) {
    event.dataTransfer.setData("text/plain", draggingField.fieldKey);
    event.dataTransfer.effectAllowed = "copy";
  }
};

/** 设计器目标单元格 */
interface DesignerCell {
  /** 工作表 facade */
  sheet: any;
  /** 行号（0 起） */
  row: number;
  /** 列号（0 起） */
  col: number;
  /** 工作表 ID */
  sheetId: string;
}

/** 当前活动单元格（行、列、sheetId） */
const getActiveCell = (): DesignerCell | null => {
  const sheet = univerAPI?.getActiveWorkbook?.()?.getActiveSheet?.();
  if (!sheet) return null;
  const range = sheet.getActiveRange?.();
  if (!range) return null;
  const subUnitId = sheet.getSheetId?.() ?? "";
  return { sheet, row: Number(range.getRow?.() ?? 0), col: Number(range.getColumn?.() ?? 0), sheetId: subUnitId };
};

/* ==================== 单元格属性面板 ==================== */

/** 当前选中单元格坐标（面板据此判断命中了哪个明细区） */
const activeCoord = ref<{ sheetId: string; row: number; col: number } | null>(null);
/** 当前选中单元格的文本（面板据此判断显示方式是否为图片） */
const activeCellText = ref("");
/** 右侧属性面板是否折叠（折叠后只留标题条，给设计区让出宽度） */
const propertyCollapsed = ref(false);

/** 刷新当前选中单元格坐标与文本（选区变化、结构对账后调用） */
const refreshActiveCoord = () => {
  const cell = getActiveCell();
  activeCoord.value = cell ? { sheetId: cell.sheetId, row: cell.row, col: cell.col } : null;
  activeCellText.value = cell ? readCellText(cell.sheet, cell.row, cell.col).trim() : "";
};

/** 命中选中单元格的字段绑定（任意绑定格都有显示方式设置，不限明细区） */
const activeBinding = computed<PrintCellBinding | null>(() => {
  const coord = activeCoord.value;
  if (!coord) return null;
  return bindings.value[`${coord.sheetId}!${coord.row},${coord.col}`] ?? null;
});

/** 绑定字段的完整引用：明细字段为「子表.字段」，主表字段为字段 key */
const activeFieldRef = computed(() => {
  const binding = activeBinding.value;
  if (!binding) return "";
  return binding.subCode ? `${binding.subCode}.${binding.fieldKey}` : binding.fieldKey;
});

/** 当前单元格显示方式：文本为图片占位符时即图片 */
const activeDisplayMode = computed(() => (parseImagePlaceholder(activeCellText.value) ? "image" : "text"));

/**
 * 切换选中单元格的显示方式
 * <p>只改写单元格文本：图片显示在字段引用前加 `IMG:`，切回文本还原普通占位符；
 * 绑定由下一次结构对账按文本重建，面板不直接改绑定表。</p>
 * @param mode 目标显示方式：text 文本 / image 图片
 */
const onDisplayModeChange = (mode: string | number | boolean | undefined) => {
  const target = getActiveCell();
  const fieldRef = activeFieldRef.value;
  if (!target || !fieldRef) {
    ElMessage.warning("请先选中字段绑定的单元格");
    return;
  }
  const nextMode = mode === "image" ? "image" : "text";
  if (nextMode === activeDisplayMode.value) return;
  const text = nextMode === "image" ? buildImagePlaceholder(fieldRef) : `[${fieldRef}]`;
  writeCell(target, text);
  activeCellText.value = text;
  markDirty();
};

/** 命中选中单元格的明细扩展区（按模板行组范围判断；同一行有多个区时取先登记的） */
const activeExpansion = computed<PrintExpansion | null>(() => {
  const coord = activeCoord.value;
  if (!coord) return null;
  return (
    expansions.value.find(item => {
      if (item.sheetId !== coord.sheetId) return false;
      const templateRow = Number(item.templateRow ?? 0);
      const start = Math.min(Number(item.startRow ?? templateRow), Number(item.endRow ?? templateRow));
      const end = Math.max(Number(item.startRow ?? templateRow), Number(item.endRow ?? templateRow));
      return coord.row >= start && coord.row <= end;
    }) ?? null
  );
});

/**
 * 子表字段 key → 展示名
 * @param subCode 子表模型编码
 * @returns 字段名映射（字段树里找不到该子表时为空表）
 */
const subFieldLabels = (subCode: string): Map<string, string> => {
  const labels = new Map<string, string>();
  const walk = (nodes: DataModel[]) => {
    for (const node of nodes) {
      if (node.subTable && node.fieldKey === subCode) {
        (node.children ?? []).forEach(child => {
          if (child.fieldKey) labels.set(child.fieldKey, String(child.label ?? child.fieldKey));
        });
      }
      walk(node.children ?? []);
    }
  };
  walk(props.dataModel);
  return labels;
};

/** 父格可选字段：只列当前明细区已绑定的列（分组值写在父格列上，未绑定列的字段渲染不出来） */
const activeFieldOptions = computed(() => {
  const expansion = activeExpansion.value;
  if (!expansion) return [];
  const labels = subFieldLabels(expansion.subCode);
  const seen = new Set<string>();
  const options: Array<{ value: string; label: string }> = [];
  Object.values(expansion.columns ?? {}).forEach(key => {
    if (typeof key !== "string" || !key || seen.has(key)) return;
    seen.add(key);
    options.push({ value: key, label: labels.get(key) ?? key });
  });
  return options;
});

/** 当前扩展区是否横向（横向不参与父格分组，且显示"每行列组"） */
const isHorizontalExpansion = computed(() => activeExpansion.value?.direction === "horizontal");
/** 父格分组字段 */
const activeGroupBy = computed(() => String(activeExpansion.value?.groupBy ?? ""));
/** 组内显示方式 */
const activeGroupDisplay = computed(() => (activeExpansion.value?.groupDisplay === "header" ? "header" : "merge"));
/** 面板显示的模板行组起始行 */
const panelStartRow = computed(() =>
  Number(activeExpansion.value?.startRow ?? activeExpansion.value?.templateRow ?? 0)
);
/** 面板显示的模板行组结束行 */
const panelEndRow = computed(() => Number(activeExpansion.value?.endRow ?? activeExpansion.value?.templateRow ?? 0));
/** 横向每行列组数 */
const panelColumnsPerRow = computed(() => Math.max(1, Number(activeExpansion.value?.columnsPerRow ?? 1)));

/**
 * 写回当前扩展区的字段（面板即时生效，随保存提交模板 JSON）
 * @param patch 要覆盖的字段
 */
const patchActiveExpansion = (patch: Partial<PrintExpansion>) => {
  const current = activeExpansion.value;
  if (!current) return;
  const target = expansions.value.find(item => item.id === current.id);
  if (!target) return;
  Object.assign(target, patch);
  markDirty();
  scheduleGuideUpdate();
};

/** 切换扩展方向（面板下拉与方向标记共用） */
const onDirectionChange = (value: string) => {
  const direction = value === "horizontal" ? "horizontal" : "vertical";
  patchActiveExpansion({ direction });
  ElMessage.success(direction === "horizontal" ? "已切换为横向扩展（箭头朝右）" : "已切换为纵向扩展（箭头朝下）");
};

/**
 * 调整模板行组范围
 * <p>行组必须包含数据模板行，否则明细字段会以占位符原文输出；起始行不得大于结束行。</p>
 * @param bound 改起始行还是结束行
 * @param value 输入值
 */
const onRangeChange = (bound: "startRow" | "endRow", value: number | undefined) => {
  const expansion = activeExpansion.value;
  if (!expansion) return;
  const next = Number(value);
  if (!Number.isInteger(next) || next < 0) return;
  const templateRow = Number(expansion.templateRow ?? 0);
  const start = bound === "startRow" ? next : Number(expansion.startRow ?? templateRow);
  const end = bound === "endRow" ? next : Number(expansion.endRow ?? templateRow);
  if (start > end) {
    ElMessage.warning("模板行起始行不能大于结束行");
    return;
  }
  if (templateRow < start || templateRow > end) {
    ElMessage.warning(`模板行组必须包含数据模板行（第 ${templateRow + 1} 行）`);
    return;
  }
  patchActiveExpansion(bound === "startRow" ? { startRow: next } : { endRow: next });
};

/** 调整横向每行列组数 */
const onColumnsPerRowChange = (value: number | undefined) => {
  const next = Math.max(1, Math.floor(Number(value) || 1));
  patchActiveExpansion({ columnsPerRow: next });
};

/** 设置父格分组字段（清空表示不分组） */
const onGroupByChange = (value?: string | null) => {
  const groupBy = String(value ?? "").trim();
  patchActiveExpansion({ groupBy: groupBy || undefined });
  if (groupBy) ElMessage.success("已设置父格分组，保存后按组展开");
};

/** 切换组内显示方式 */
const onGroupDisplayChange = (value: string) => {
  patchActiveExpansion({ groupDisplay: value === "header" ? "header" : "merge" });
};

/** 切换组尾小计 */
const onGroupSubtotalChange = (value: boolean | string | number) => {
  patchActiveExpansion({ groupSubtotal: Boolean(value) });
};

/**
 * 取表格主画布的视口矩形
 * <p>Univer 用 canvas 渲染，单元格坐标换算的入参是画布内偏移（相对画布左上角），
 * 画布元素带 data-u-unit-id 标记，缺省取容器内面积最大的 canvas 兜底。</p>
 * @returns 画布矩形；画布未渲染时为 null
 */
const getCanvasRect = (): DOMRect | null => {
  const container = univerContainer.value;
  if (!container) return null;
  // 工作簿主画布带 data-u-unit-id；取不到时退回容器内全部 canvas，按面积取主视图
  const marked = Array.from(container.querySelectorAll<HTMLCanvasElement>("canvas[data-u-unit-id]"));
  const canvases = marked.length ? marked : Array.from(container.querySelectorAll<HTMLCanvasElement>("canvas"));
  if (!canvases.length) return null;
  const mainCanvas = canvases.reduce((largest, canvas) => {
    const largestRect = largest.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    return canvasRect.width * canvasRect.height >= largestRect.width * largestRect.height ? canvas : largest;
  });
  return mainCanvas.getBoundingClientRect();
};

/**
 * 按鼠标位置换算单元格（首选：骨架索引换算）
 * <p>HTML5 拖拽不会触发画布 mousedown，活动选区不会更新，必须用事件坐标换算。
 * 骨架的 scale/scroll 已与主视图场景同步，offset 取相对画布的坐标，表头宽度由骨架内部扣除。</p>
 * @param event 拖放事件
 * @returns 命中的单元格；未命中活画布或换算失败时为 null
 */
const resolveCellBySkeleton = (event: DragEvent): DesignerCell | null => {
  const sheet = univerAPI?.getActiveWorkbook?.()?.getActiveSheet?.();
  const skeleton = sheet?.getSkeleton?.();
  const canvasRect = getCanvasRect();
  if (!sheet || !skeleton || !canvasRect) return null;
  const offsetX = event.clientX - canvasRect.left;
  const offsetY = event.clientY - canvasRect.top;
  if (offsetX < 0 || offsetY < 0 || offsetX > canvasRect.width || offsetY > canvasRect.height) return null;
  try {
    const scaleX = Number(skeleton.scaleX) || 1;
    const scaleY = Number(skeleton.scaleY) || 1;
    const scrollXY = { x: Number(skeleton.scrollX) || 0, y: Number(skeleton.scrollY) || 0 };
    const index = skeleton.getCellIndexByOffset(offsetX, offsetY, scaleX, scaleY, scrollXY);
    if (!index) return null;
    // 合并单元格落到左上角，与选区行为一致
    const merge = skeleton.worksheet?.getMergedCell?.(Number(index.row), Number(index.column));
    const row = Number(merge?.startRow ?? index.row);
    const col = Number(merge?.startColumn ?? index.column);
    if (!Number.isFinite(row) || !Number.isFinite(col) || row < 0 || col < 0) return null;
    return { sheet, row, col, sheetId: String(sheet.getSheetId?.() ?? "") };
  } catch (error) {
    console.warn("[print-template] 骨架换算拖拽落点失败，改用矩形反查", error);
    return null;
  }
};

/**
 * 按鼠标位置换算单元格（备选：可见区域矩形反查）
 * <p>在骨架报告的可见行列范围内逐格取 getCellRect（内容坐标，含表头偏移），
 * 把鼠标点按同样的口径（相对画布 / 缩放 + 滚动）换算后做包含判断。</p>
 * @param event 拖放事件
 * @returns 命中的单元格；未命中时为 null
 */
const resolveCellByRect = (event: DragEvent): DesignerCell | null => {
  const sheet = univerAPI?.getActiveWorkbook?.()?.getActiveSheet?.();
  const skeleton = sheet?.getSkeleton?.();
  const canvasRect = getCanvasRect();
  if (!sheet || !skeleton || !canvasRect) return null;
  const scaleX = Number(skeleton.scaleX) || 1;
  const scaleY = Number(skeleton.scaleY) || 1;
  const scrollX = Number(skeleton.scrollX) || 0;
  const scrollY = Number(skeleton.scrollY) || 0;
  const pointX = (event.clientX - canvasRect.left) / scaleX + scrollX;
  const pointY = (event.clientY - canvasRect.top) / scaleY + scrollY;
  const segment = skeleton.rowColumnSegment ?? {};
  const startRow = Math.max(0, Number(segment.startRow ?? 0));
  const startCol = Math.max(0, Number(segment.startColumn ?? 0));
  // 可见区域外扩一格（拖到边缘时仍能落到最近的行列），并限制遍历规模
  const endRow = Math.min(Number(segment.endRow ?? startRow + 29) + 1, startRow + 199);
  const endCol = Math.min(Number(segment.endColumn ?? startCol + 19) + 1, startCol + 49);
  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      const rect = sheet.getRange(row, col)?.getCellRect?.();
      if (!rect) continue;
      if (pointX >= rect.left && pointX < rect.right && pointY >= rect.top && pointY < rect.bottom) {
        return { sheet, row, col, sheetId: String(sheet.getSheetId?.() ?? "") };
      }
    }
  }
  return null;
};

/**
 * 解析拖放落点单元格
 * <p>首选骨架换算，失败回退可见区域矩形反查；都失败时回退活动单元格并提示用户。</p>
 * @param event 拖放事件
 * @returns 目标单元格；设计器未就绪时为 null
 */
const resolveDropCell = (event: DragEvent): DesignerCell | null => {
  const hit = resolveCellBySkeleton(event) ?? resolveCellByRect(event);
  if (hit) return hit;
  const active = getActiveCell();
  if (active) ElMessage.warning("未能定位拖入位置，已插入到当前选中的单元格");
  else ElMessage.warning("请先在表格中选中一个单元格");
  return active;
};

/** Univer 单元格类型：文本（对应 @univerjs/core 的 CellValueType.STRING） */
const CELL_TYPE_TEXT = 1;

/**
 * 写入单元格文本
 * <p>公式文本（=函数名(...)）必须按文本类型写入：Univer 的 covertCellValue 会把以 "=" 开头的字符串
 * 自动转成公式（{ f, v: null }），开源版算不出 user function 会显示 #NAME? 且快照里 v 变成错误值。
 * 传 ICellData 对象（t=文本、f=null）可绕过该识别，单元格原样显示等号文本。</p>
 * <p>不设置背景色：设计器的任何自动着色都会随模板写入打印结果，字段与公式格统一保持透明底色。</p>
 */
const writeCell = (cell: { sheet: any; row: number; col: number }, text: string) => {
  try {
    const range = cell.sheet.getRange(cell.row, cell.col);
    if (text.startsWith("=")) {
      range.setValue({ v: text, t: CELL_TYPE_TEXT, f: null });
    } else {
      range.setValue(text);
    }
    range.setFontColor("#333333");
  } catch (e) {
    console.warn("[print-template] 单元格写入失败", e);
  }
};

/** 字段归属的子表编码（非子表字段返回 undefined） */
const findSubCodeForField = (field: DataModel): string | undefined => {
  for (const node of props.dataModel) {
    if (node.subTable && (node.children ?? []).some(child => child.fieldKey === field.fieldKey)) {
      return node.fieldKey;
    }
  }
  return undefined;
};

/**
 * 查找子表的展示名
 * <p>隐式扩展区只有子表编码，补展示名供「明细扩展设置」阅读；字段树里取不到时回退为编码本身。</p>
 * @param subCode 子表编码
 * @returns 子表展示名
 */
const findSubLabel = (subCode: string): string => {
  const walk = (nodes: DataModel[]): DataModel | undefined => {
    for (const node of nodes) {
      if (node.subTable && node.fieldKey === subCode) return node;
      const hit = walk(node.children ?? []);
      if (hit) return hit;
    }
    return undefined;
  };
  return walk(props.dataModel)?.label ?? subCode;
};

/**
 * 拖放：明细节点 → 创建明细区；子表字段 → 绑定列并自动建明细区；其余 → 占位符绑定
 * <p>落点按鼠标位置换算（HTML5 拖拽不更新表格选区），不使用拖拽前的活动单元格。</p>
 * @param event 拖放事件
 */
const onContainerDrop = (event: DragEvent) => {
  const field = draggingField;
  draggingField = null;
  if (!field || !univerAPI) return;
  const cell = resolveDropCell(event);
  if (!cell) return;
  if (field.subTable) {
    createExpansion(field, cell);
    return;
  }
  const subCode = findSubCodeForField(field);
  if (subCode) {
    bindFieldToCell(field, cell, subCode);
    ensureDetailExpansion(subCode, field, cell);
    return;
  }
  bindFieldToCell(field, cell);
};

/**
 * 确保明细字段所在行有对应的明细扩展区
 * <p>直接把子表字段拖进普通单元格即可完成明细扩展，用户无需再拖「明细」节点：
 * 该行已被同子表扩展区覆盖时只同步单行行组的列映射；否则按该行已绑定的同子表字段
 * 聚合成列映射，生成一个单行纵向扩展区（不重复表头）。</p>
 * @param subCode 子表编码
 * @param field 拖入的子表字段
 * @param cell 落点单元格
 */
const ensureDetailExpansion = (subCode: string, field: DataModel, cell: DesignerCell) => {
  const { sheetId, row } = cell;
  const columns = collectDetailColumns(sheetId, row, subCode, bindings.value);
  const templateRowOf = (item: PrintExpansion) => Number(item.templateRow ?? 0);
  const rangeOf = (item: PrintExpansion): [number, number] => {
    const templateRow = templateRowOf(item);
    const start = Number(item.startRow ?? templateRow);
    const end = Number(item.endRow ?? templateRow);
    return [Math.min(start, end), Math.max(start, end)];
  };
  const covering = expansions.value.find(item => {
    if (item.sheetId !== sheetId || item.subCode !== subCode) return false;
    const [start, end] = rangeOf(item);
    return row >= start && row <= end;
  });
  if (covering) {
    // 单行行组随绑定补齐列映射；多行行组是用户手工配置的，不覆盖
    const [start, end] = rangeOf(covering);
    if (start === row && end === row) covering.columns = columns;
    return;
  }
  expansions.value.push({
    id: `auto:${sheetId}!${row}`,
    sheetId,
    subCode,
    subLabel: field.label ?? subCode,
    // -1 表示没有表头行：整行按明细逐条复制
    headerRow: -1,
    templateRow: row,
    columns,
    direction: "vertical",
    startRow: row,
    endRow: row,
    columnsPerRow: 1
  });
  ElMessage.success(`已自动创建明细区（第 ${row + 1} 行），可在「明细扩展设置」中调整`);
};

/** 普通字段绑定到单元格 */
const bindFieldToCell = (field: DataModel, cell: { sheet: any; row: number; col: number; sheetId: string }, subCode?: string) => {
  const key = `${cell.sheetId}!${cell.row},${cell.col}`;
  bindings.value[key] = { fieldKey: field.fieldKey, label: field.label, subCode };
  const text = subCode ? `[${subCode}.${field.fieldKey}]` : `[${field.fieldKey}]`;
  writeCell(cell, text);
};

/** 创建明细扩展区：锚点行写表头（子表字段名向右排列），下一行为数据模板行 */
const createExpansion = (subNode: DataModel, cell: { sheet: any; row: number; col: number; sheetId: string }) => {
  const children = (subNode.children ?? []) as DataModel[];
  if (!children.length) {
    ElMessage.warning("该明细表没有可用字段");
    return;
  }
  const id = `${cell.sheetId}!${cell.row},${cell.col}`;
  const columns: Record<string, string> = {};
  children.forEach((field, index) => {
    const col = cell.col + index;
    columns[String(col)] = field.fieldKey;
    // 表头行写字段名称，数据模板行写占位符
    writeCell({ sheet: cell.sheet, row: cell.row, col }, field.label);
    writeCell({ sheet: cell.sheet, row: cell.row + 1, col }, `[${subNode.fieldKey}.${field.fieldKey}]`);
  });
  expansions.value = expansions.value.filter(e => e.id !== id);
  expansions.value.push({
    id,
    sheetId: cell.sheetId,
    subCode: subNode.fieldKey,
    subLabel: subNode.label,
    headerRow: cell.row,
    templateRow: cell.row + 1,
    columns,
    // 默认纵向、行组即模板单行、每行一个列组（渲染器缺省值与此一致）
    direction: "vertical",
    startRow: cell.row + 1,
    endRow: cell.row + 1,
    columnsPerRow: 1
  });
  ElMessage.success(`已创建明细区「${subNode.label}」，共 ${children.length} 列`);
};

/** ==================== 明细扩展设置 ==================== */

/** 打开明细扩展设置：列出当前工作表的全部扩展区，可改方向、行组范围与横向列组数 */
const openExpansionSettings = () => {
  const sheet = univerAPI?.getActiveWorkbook?.()?.getActiveSheet?.();
  const sheetId = String(sheet?.getSheetId?.() ?? "");
  const current = expansions.value.filter(item => item.sheetId === sheetId);
  if (!current.length) {
    ElMessage.warning("当前工作表暂无明细扩展区，请先把「明细」节点或明细字段拖入表格");
    return;
  }
  const maxRows = Number(sheet?.getMaxRows?.() ?? 0);
  expansionDialogMaxRow.value = maxRows > 0 ? maxRows - 1 : 0;
  expansionDraft.value = current.map(item => {
    const templateRow = Number(item.templateRow ?? 0);
    return {
      ...item,
      direction: item.direction === "horizontal" ? "horizontal" : "vertical",
      startRow: Number(item.startRow ?? templateRow),
      endRow: Number(item.endRow ?? templateRow),
      columnsPerRow: Math.max(1, Number(item.columnsPerRow ?? 1))
    };
  });
  expansionDialogVisible.value = true;
};

/**
 * 校验扩展设置草稿
 * @returns 校验失败的提示文案；全部合法时返回空串
 */
const validateExpansionDraft = (): string => {
  for (const item of expansionDraft.value) {
    const start = Number(item.startRow);
    const end = Number(item.endRow);
    const perRow = Number(item.columnsPerRow);
    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      return `「${item.subLabel}」的行号必须是整数`;
    }
    if (start < 0) {
      return `「${item.subLabel}」的起始行不能小于 0`;
    }
    if (start > end) {
      return `「${item.subLabel}」的起始行不能大于结束行`;
    }
    // 字段列绑定写在数据模板行上，行组必须覆盖该行，否则明细字段会渲染成占位符原文
    const templateRow = Number(item.templateRow ?? 0);
    if (templateRow < start || templateRow > end) {
      return `「${item.subLabel}」的行组必须包含数据模板行（第 ${templateRow + 1} 行）`;
    }
    if (expansionDialogMaxRow.value > 0 && end > expansionDialogMaxRow.value) {
      return `「${item.subLabel}」的结束行超出工作表范围（最大 ${expansionDialogMaxRow.value + 1} 行）`;
    }
    if (!Number.isInteger(perRow) || perRow < 1) {
      return `「${item.subLabel}」的横向每行列组数必须是不小于 1 的整数`;
    }
  }
  return "";
};

/** 确认扩展设置：校验通过后写回 expansions，随保存一起提交模板 JSON */
const confirmExpansionSettings = () => {
  const error = validateExpansionDraft();
  if (error) {
    ElMessage.warning(error);
    return;
  }
  expansionDraft.value.forEach(draft => {
    const target = expansions.value.find(item => item.id === draft.id);
    if (!target) return;
    target.direction = draft.direction;
    target.startRow = Number(draft.startRow);
    target.endRow = Number(draft.endRow);
    target.columnsPerRow = Math.max(1, Number(draft.columnsPerRow));
  });
  expansionDialogVisible.value = false;
  ElMessage.success("明细扩展设置已更新，保存后生效");
};

/** ==================== 公式输入器 ==================== */

/** 公式输入器是否显示 */
const formulaEditorVisible = ref(false);
/** 初始公式文本（工具栏入口与单元格输 "=" 拦截均为 "="） */
const formulaEditorText = ref("=");
/** 浮层锚点（目标单元格在视口中的矩形），拿不到时组件回退居中 */
const formulaAnchor = ref<{ left: number; top: number; width: number; height: number }>();
/** 目标位置提示，如「写入 B3」 */
const formulaTargetLabel = ref("");
/** 写入目标单元格（打开时快照，避免浮层期间选区变化） */
let formulaTargetCell: { sheet: any; row: number; col: number; sheetId: string } | null = null;

/** 单元格候选数量上限 */
const CELL_FIELD_LIMIT = 200;

/**
 * 列号 → 列名（0 → A，25 → Z，26 → AA）
 * @param col 列号（0 起）
 * @returns 列名字母
 */
const columnNameOf = (col: number): string => {
  let name = "";
  let value = col + 1;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
};

/**
 * 从当前快照收集已用区域内的非空单元格候选
 * <p>只列非空单元格（含公式原文），按行列排序后最多取 200 个；读取快照不影响设计内容。</p>
 * @returns 单元格候选（group 固定为「单元格」）
 */
const collectCellFieldOptions = (): FormulaFieldOption[] => {
  const workbook = univerAPI?.getActiveWorkbook?.();
  const snapshot = workbook?.save?.();
  if (!snapshot?.sheets) return [];
  const activeSheetId = String(workbook?.getActiveSheet?.()?.getSheetId?.() ?? "");
  const sheetId = snapshot.sheets[activeSheetId]
    ? activeSheetId
    : (snapshot.sheetOrder?.[0] ?? Object.keys(snapshot.sheets)[0]);
  const cellData = snapshot.sheets?.[sheetId]?.cellData ?? {};
  const cells: Array<{ row: number; col: number }> = [];
  Object.keys(cellData).forEach(rowKey => {
    const row = Number(rowKey);
    if (!Number.isFinite(row)) return;
    const rowCells = cellData[rowKey] ?? {};
    Object.keys(rowCells).forEach(colKey => {
      const col = Number(colKey);
      if (!Number.isFinite(col)) return;
      const cell = rowCells[colKey];
      // 快照单元格可能是原始值或 {v,f,s,...} 对象，只保留有文本/公式原文的
      const value = cell === null || cell === undefined ? "" : typeof cell === "object" ? cell.v ?? cell.f ?? "" : cell;
      if (value === null || value === undefined || value === "") return;
      cells.push({ row, col });
    });
  });
  cells.sort((a, b) => a.row - b.row || a.col - b.col);
  return cells.slice(0, CELL_FIELD_LIMIT).map(cell => {
    const address = `${columnNameOf(cell.col)}${cell.row + 1}`;
    return { value: address, label: address, group: "单元格" };
  });
};

/** 公式字段候选全集：明细字段「子表编码.字段key」+ 主表字段「字段key」+ 非空单元格地址 */
const formulaFields = computed<FormulaFieldOption[]>(() => {
  // 读取版本号建立依赖：单元格内容变化后重新收集非空单元格
  void docVersion.value;
  const options: FormulaFieldOption[] = [];
  props.dataModel.forEach(node => {
    if (node.subTable) {
      (node.children ?? []).forEach(field => {
        options.push({ value: `${node.fieldKey}.${field.fieldKey}`, label: field.label, group: node.label });
      });
    } else {
      options.push({ value: node.fieldKey, label: node.label, group: "主表" });
    }
  });
  options.push(...collectCellFieldOptions());
  return options;
});

/** 页眉页脚占位符候选：内置变量 {page}/{pages}/{date}/{time} + 主表字段 */
const headerFooterFields = computed(() => buildHeaderFooterFields(props.dataModel));

/**
 * 计算单元格在视口中的矩形（浮层定位）
 * <p>Univer 用 canvas 渲染表格，getCellRect 返回画布内坐标，需叠加 canvas 的视口偏移；
 * 任一步拿不到就返回 undefined，由组件回退到视口居中。</p>
 * @param cell 目标单元格
 * @returns 视口矩形；不可用时为 undefined
 */
const computeCellAnchor = (cell: { sheet: any; row: number; col: number }) => {
  try {
    const rect = cell.sheet.getRange(cell.row, cell.col).getCellRect?.();
    const canvas = univerContainer.value?.querySelector?.(".univer-render-canvas") as HTMLElement | null;
    const canvasRect = canvas?.getBoundingClientRect?.();
    if (!rect || !canvasRect) return undefined;
    return {
      left: canvasRect.left + Number(rect.left ?? rect.x ?? 0),
      top: canvasRect.top + Number(rect.top ?? rect.y ?? 0),
      width: Number(rect.width ?? 0),
      height: Number(rect.height ?? 0)
    };
  } catch (error) {
    console.warn("[print-template] 单元格定位失败，公式浮层改为居中显示", error);
    return undefined;
  }
};

/**
 * 打开公式输入器
 * @param initialText 初始文本，缺省 "="（输入 "=" 即显示候选）
 * @param cell 目标单元格，缺省取当前活动格
 */
const openFormulaEditor = (
  initialText = "=",
  cell?: { sheet: any; row: number; col: number; sheetId: string } | null
) => {
  const target = cell ?? getActiveCell();
  if (!target) {
    ElMessage.warning("请先在表格中选中要放置公式的单元格");
    return;
  }
  formulaTargetCell = target;
  formulaEditorText.value = initialText;
  formulaAnchor.value = computeCellAnchor(target);
  formulaTargetLabel.value = `写入 ${String.fromCharCode(65 + (target.col % 26))}${target.row + 1}`;
  formulaEditorVisible.value = true;
};

/** 关闭公式输入器（不写入） */
const closeFormulaEditor = () => {
  formulaEditorVisible.value = false;
};

/**
 * 写入公式到目标单元格
 * <p>公式与普通字段绑定互斥，写入前清除该格绑定；按文本类型写入，避免被表格引擎识别为 Excel 公式。</p>
 * @param text 校验通过的公式文本
 */
const onFormulaSubmit = (text: string) => {
  const target = formulaTargetCell;
  if (!target) {
    ElMessage.warning("目标单元格已失效，请重新选择");
    closeFormulaEditor();
    return;
  }
  delete bindings.value[`${target.sheetId}!${target.row},${target.col}`];
  writeCell(target, text);
  closeFormulaEditor();
  ElMessage.success("已写入公式");
};

/**
 * 单元格内输入 "=" 时接管为公式输入器
 * <p>只在编辑框内容为空（全新输入）且按键为 "=" 时接管：阻止表格引擎把 "=" 当 Excel 公式解析，
 * 直接把焦点交给公式输入器并预填 "="，输入即出候选；已有内容时不拦截，避免误伤普通文本编辑。</p>
 * @param event 键盘事件（捕获阶段绑定在编辑容器上）
 */
const onDesignerKeydown = (event: KeyboardEvent) => {
  if (event.key !== "=") return;
  const target = event.target as HTMLElement | null;
  if (!target) return;
  const editable = (target.isContentEditable ? target : null) ?? (target.tagName === "TEXTAREA" ? target : null);
  if (!editable) return;
  const current =
    editable.tagName === "TEXTAREA" ? (editable as HTMLTextAreaElement).value : editable.innerText ?? "";
  if (current.trim()) return;
  event.preventDefault();
  event.stopPropagation();
  const cell = getActiveCell();
  editable.blur?.();
  openFormulaEditor("=", cell);
};

/** ==================== 插入图片 ==================== */

/** 图片处理中（读文件 + 压缩耗时，按钮显 loading 防重复触发） */
const insertingImage = ref(false);
/** 隐藏的本地图片选择框 */
const imageInputRef = ref<HTMLInputElement | null>(null);
/** 插入图片的默认展示宽度（px）：约 3 列，插入后可拖动/拉伸调整 */
const IMAGE_INSERT_WIDTH = 240;
/** 插入图片的来源选择框是否显示 */
const imagePickerVisible = ref(false);
/** 业务字段图片对话框是否显示 */
const imageFieldVisible = ref(false);
/** 选中的图片字段引用（主表字段 key 或「子表.字段」） */
const imageFieldRef = ref("");

/** 图片字段候选：主表字段一组、每个子表字段一组（明细字段值带子表编码前缀） */
const imageFieldGroups = computed(() => {
  const main: FormulaFieldOption[] = [];
  const details: { label: string; options: FormulaFieldOption[] }[] = [];
  props.dataModel.forEach(node => {
    if (!node?.fieldKey) return;
    if (node.subTable) {
      const options = (node.children ?? []).map(field => ({
        value: `${node.fieldKey}.${field.fieldKey}`,
        label: field.label ?? field.fieldKey,
        group: node.label ?? node.fieldKey
      }));
      if (options.length) details.push({ label: node.label ?? node.fieldKey, options });
      return;
    }
    main.push({ value: node.fieldKey, label: node.label ?? node.fieldKey, group: "主表" });
  });
  return main.length ? [{ label: "主表", options: main }, ...details] : details;
});

/**
 * 打开图片来源选择框
 * <p>两种来源都要落到具体单元格，先校验活动单元格再弹面板，避免选完图片才提示没选格。</p>
 */
const openImagePicker = () => {
  if (!univerAPI) {
    ElMessage.warning("设计器尚未就绪，请稍后再插入图片");
    return;
  }
  if (!getActiveCell()) {
    ElMessage.warning("请先在表格中选中要放置图片的单元格");
    return;
  }
  imagePickerVisible.value = true;
};

/** 选「本地图片」：关掉来源选择，直接打开系统文件选择框 */
const pickLocalImage = () => {
  imagePickerVisible.value = false;
  triggerInsertImage();
};

/** 选「业务字段图片」：关掉来源选择，继续选字段 */
const pickFieldImage = () => {
  imagePickerVisible.value = false;
  onInsertImageCommand("field");
};

/**
 * 「插入图片」下拉命令
 * <p>本地图片与 Excel 的插图一致，落点为当前活动单元格；业务字段图片写入占位符，
 * 打印时按数据里的文件 ID 逐格（明细逐行）输出图片。</p>
 * @param command 下拉命令：local 本地图片 / field 业务字段图片
 */
const onInsertImageCommand = (command: string) => {
  if (command === "local") {
    triggerInsertImage();
    return;
  }
  if (!getActiveCell()) {
    ElMessage.warning("请先在表格中选中要放置图片的单元格");
    return;
  }
  imageFieldRef.value = "";
  imageFieldVisible.value = true;
};

/** 把业务字段图片占位符写入活动单元格（与普通字段绑定互斥） */
const confirmImageField = () => {
  const target = getActiveCell();
  if (!target) {
    ElMessage.warning("目标单元格已失效，请重新选择");
    return;
  }
  const fieldRef = imageFieldRef.value;
  if (!fieldRef) {
    ElMessage.warning("请选择图片字段");
    return;
  }
  // 绑定保留：图片占位符在对账时按同一字段重建，清除绑定只会让明细列短暂失配
  writeCell(target, buildImagePlaceholder(fieldRef));
  imageFieldVisible.value = false;
  ElMessage.success("已写入图片占位符，预览或打印时按数据中的文件显示");
};

/** 打开本地图片选择框（落点 = 当前活动单元格） */
const triggerInsertImage = () => {
  if (!univerAPI) {
    ElMessage.warning("设计器尚未就绪，请稍后再插入图片");
    return;
  }
  if (!getActiveCell()) {
    ElMessage.warning("请先在表格中选中要放置图片的单元格");
    return;
  }
  imageInputRef.value?.click();
};

/**
 * 读取选中的图片并插入到活动单元格
 * <p>图片以 base64 存进工作簿快照：模板与版本快照各自持有同一份数据，不依赖外部文件服务，
 * 打印端直接复用该 data URL。插入前统一压缩，避免原图把模板 JSON 撑到几十兆。</p>
 * <p>锚定方式用官方绘图插件的浮层图片：设计期可拖动/拉伸/旋转，打印端按锚点行与几何缩放。</p>
 * @param event 文件选择框 change 事件
 */
const onInsertImageChange = async (event: Event) => {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  // 清空选择，允许连续插入同一张图
  if (input) input.value = "";
  if (!file) return;
  if (!isImageFile(file)) {
    ElMessage.warning("请选择图片文件");
    return;
  }
  const target = getActiveCell();
  if (!target) {
    ElMessage.warning("请先在表格中选中要放置图片的单元格");
    return;
  }
  insertingImage.value = true;
  try {
    const prepared = await prepareImageFile(file);
    const width = Math.min(prepared.width, IMAGE_INSERT_WIDTH);
    const height = Math.max(1, Math.round((width / prepared.width) * prepared.height));
    const image = await target.sheet
      .newOverGridImage()
      .setSource(prepared.dataUrl, univerAPI?.Enum?.ImageSourceType?.BASE64 ?? "BASE64")
      .setRow(target.row)
      .setColumn(target.col)
      .setRowOffset(2)
      .setColumnOffset(2)
      .setWidth(width)
      .setHeight(height)
      .buildAsync();
    target.sheet.insertImages([image]);
    markDirty();
    ElMessage.success("图片已插入，可拖动或拉伸调整位置与大小");
  } catch (error) {
    console.warn("[print-template] 图片插入失败", error);
    ElMessage.error("图片插入失败，请换一张图片重试");
  } finally {
    insertingImage.value = false;
  }
};

/** ==================== 页眉页脚 ==================== */

const headerFooterVisible = ref(false);
const headerFooterTab = ref<"header" | "footer">("header");
const headerFooterSections = [
  { key: "header" as const, label: "页眉" },
  { key: "footer" as const, label: "页脚" }
];
const headerFooterDraft = reactive<{ header: PrintHeaderFooter; footer: PrintHeaderFooter }>({
  header: createHeaderFooter(),
  footer: createHeaderFooter()
});

const openHeaderFooterDialog = () => {
  headerFooterDraft.header = { ...createHeaderFooter(), ...headerConfig.value };
  headerFooterDraft.footer = { ...createHeaderFooter(), ...footerConfig.value };
  headerFooterTab.value = "header";
  headerFooterVisible.value = true;
};

const confirmHeaderFooter = () => {
  headerConfig.value = { ...headerFooterDraft.header };
  footerConfig.value = { ...headerFooterDraft.footer };
  headerFooterVisible.value = false;
  ElMessage.success("页眉页脚已更新，保存后生效");
};

/**
 * 组装当前设计内容为模板文档 JSON（保存与预览共用）
 * @returns 模板文档 JSON；设计器尚未就绪时为 null
 */
const buildDocJson = (): string | null => {
  const workbook = univerAPI?.getActiveWorkbook?.()?.save?.();
  if (!workbook) return null;
  const doc: PrintTemplateDoc = {
    version: 1,
    workbook,
    bindings: bindings.value,
    expansions: expansions.value,
    header: headerConfig.value,
    footer: footerConfig.value
  };
  return JSON.stringify(doc);
};

/** 打开设计期预览：现场生成文档快照，不触发保存、不改动设计状态 */
const openPreview = () => {
  const doc = buildDocJson();
  if (!doc) {
    ElMessage.warning("设计器尚未就绪，请稍后再预览");
    return;
  }
  previewDoc.value = doc;
  previewVisible.value = true;
};

/** 保存：序列化工作簿快照 + 绑定 + 明细区 */
const onSave = () => {
  const doc = buildDocJson();
  if (!doc) {
    ElMessage.warning("设计器尚未就绪，请稍后再保存");
    return;
  }
  saving.value = true;
  try {
    emit("save", {
      doc,
      paperSize: paperSize.value,
      orientation: orientation.value,
      margins: textToMargins(marginsText.value)
    });
  } finally {
    saving.value = false;
  }
};

onMounted(() => initUniver(props.doc));

onBeforeUnmount(() => destroyUniver());
</script>

<style lang="scss" scoped>
.print-template-designer {
  display: flex;
  height: 100%;
  gap: 10px;

  .field-panel {
    display: flex;
    flex: none;
    flex-direction: column;
    width: 240px;
    padding: 10px;
    overflow: hidden;

    .panel-title {
      margin-bottom: 8px;
      font-size: 14px;
      font-weight: 600;
      color: var(--el-text-color-primary);
    }

    .field-search {
      margin-bottom: 8px;
    }

    .field-tree {
      flex: 1;
      min-height: 0;
      overflow: auto;

      /* 树节点行高与标准控件对齐（EP 默认 26px 偏小） */
      :deep(.el-tree-node__content) {
        height: 32px;
      }

      .field-node {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 14px;
      }

      .field-badge {
        padding: 0 4px;
        font-size: 11px;
        color: var(--el-color-primary);
        border: 1px solid var(--el-color-primary-light-5);
        border-radius: 3px;
      }
    }

    .panel-tip {
      margin-top: 8px;
      font-size: 12px;
      line-height: 1.6;
      color: var(--el-text-color-secondary);
    }
  }

  .designer-main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 0;

    .designer-toolbar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding: 6px 8px;
      margin-bottom: 6px;
      background: var(--el-bg-color);
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 4px;

      .toolbar-label {
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }

      .toolbar-spacer {
        flex: 1;
      }

      /* 下拉按钮：与相邻按钮同一行高，去掉 Element Plus 下拉默认的块级占位 */
      .toolbar-dropdown {
        display: inline-flex;
      }

      .bind-summary {
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }
    }

    /* 隐藏的本地图片选择框：只作为「插入图片」按钮的文件入口 */
    .image-input {
      display: none;
    }

    .univer-wrapper {
      position: relative;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 4px;

      .univer-container {
        width: 100%;
        height: 100%;

        /* 只隐藏顶部菜单行（文件/开始/插入…）：其下仍保留格式工具栏（字体/颜色/边框） */
        :deep([data-u-comp="ribbon-header-menu"]) {
          display: none;
        }
      }

      /* 纸面正文范围提示：虚线框标出正文，画布内框外压暗；整层 pointer-events:none，不干扰编辑与拖拽 */
      .print-area-layer {
        position: absolute;
        z-index: 2;
        overflow: hidden;
        pointer-events: none;

        /* 四块矩形拼合出的“框外遮罩”，只覆盖画布区域，工具栏与画布外界面不受影响 */
        .mask-piece {
          position: absolute;
          display: block;
          background: rgba(0, 0, 0, 0.16);
        }

        .print-area-guide {
          position: absolute;
          box-sizing: border-box;
          border: 1px dashed var(--el-color-danger);

          .print-area-label {
            position: absolute;
            top: 2px;
            left: 4px;
            padding: 0 4px;
            font-size: 11px;
            line-height: 16px;
            color: var(--el-color-danger);
            white-space: nowrap;
            background: rgba(255, 255, 255, 0.88);
            border-radius: 2px;
          }
        }
      }

      /* 扩展方向标记层：整层不拦截鼠标，只有标记本身可点 */
      .expansion-marker-layer {
        position: absolute;
        inset: 0;
        z-index: 3;
        pointer-events: none;
      }

      .expansion-marker {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 14px;
        height: 14px;
        padding: 0;
        font-size: 12px;
        /* 对齐帆软：左上角浅灰箭头，克制不抢内容 */
        color: #c0c4cc;
        cursor: pointer;
        background: transparent;
        border: none;
        box-shadow: none;
        transform: translate(-50%, -50%);
        pointer-events: auto;
        transition: color 0.15s ease;

        &:hover {
          color: var(--el-text-color-regular);
        }
      }

      .univer-loading {
        position: absolute;
        inset: 0;
        z-index: 5;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        font-size: 13px;
        color: var(--el-text-color-secondary);
        background: var(--el-bg-color);
      }
    }
  }
  /* 右侧单元格属性面板：选中明细区格子时调整扩展方向与父格 */
  .property-panel {
    display: flex;
    flex: none;
    flex-direction: column;
    width: 248px;
    padding: 10px;
    overflow: auto;

    &.is-collapsed {
      width: 40px;
      padding: 10px 6px;

      .panel-title {
        justify-content: center;
      }
    }

    .panel-title {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 8px;
      font-size: 14px;
      font-weight: 600;
      color: var(--el-text-color-primary);

      .panel-toggle {
        padding: 0;
        font-size: 14px;
        color: var(--el-text-color-secondary);
      }
    }

    .property-form {
      :deep(.el-form-item) {
        margin-bottom: 10px;
      }

      /* 右侧栏偏窄：标签与控件同一行，控件占满剩余宽度 */
      :deep(.el-form-item__content) {
        min-width: 0;
      }
    }

    .property-value {
      font-size: 13px;
      color: var(--el-text-color-regular);
    }

    .range-row {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;

      :deep(.el-input-number) {
        flex: 1;
        min-width: 0;
      }
    }

    .range-sep {
      flex: none;
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }

    .property-tip {
      margin-top: 6px;
      font-size: 12px;
      line-height: 1.6;
      color: var(--el-text-color-secondary);
    }
  }
}

/* 弹窗内容传送到 body，样式不能挂在 .print-template-designer 之下 */
.dialog-tip {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

/* 图片来源选择：两张整行卡片，图标 + 标题 + 说明 */
.image-picker-options {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.image-picker-option {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  font: inherit;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s;

  &:hover {
    border-color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  .image-picker-icon {
    font-size: 22px;
    color: var(--el-color-primary);
  }

  .image-picker-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .image-picker-title {
    font-size: 14px;
    font-weight: 500;
  }

  .image-picker-desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.expansion-code {
  margin-left: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

</style>

<style lang="scss">
/* Univer 的浮层全部渲染在 body 上，默认 z-index 1070/1080，低于全屏对话框遮罩（el-overlay z-index 2000），
   不抬高会被压在弹窗后面而“看不见”或点不开。浮层各有自己的 DOM：
   一级右键菜单/下拉 = .univer-popup；二级右键菜单 = [data-u-context-menu-submenu]；
   工具栏下拉（Radix Portal）= [data-radix-popper-content-wrapper] 及其 data-slot 内容节点。 */
[data-radix-popper-content-wrapper],
.univer-popup,
[data-u-context-menu-submenu],
[data-slot="popover-content"],
[data-slot="dropdown-menu-content"],
[data-slot="dropdown-menu-sub-content"],
[data-slot="context-menu-content"],
[data-slot="context-menu-sub-content"],
[data-slot="select-content"] {
  z-index: 2200 !important;
}
</style>


