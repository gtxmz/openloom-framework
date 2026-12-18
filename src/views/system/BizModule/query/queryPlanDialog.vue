<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    align-center
    :title="mode === 'add' ? '新增查询方案' : '编辑查询方案'"
    destroy-on-close
    draggable
    width="900px"
  >
    <el-form ref="queryPlanFormRef" class="plan-dialog-body" :model="state.form" :rules="rules" label-width="130px">
      <el-row :gutter="20" style="margin: 0">
        <el-col :span="12">
          <el-form-item label="方案名称" prop="name">
            <el-input v-model="state.form.name" clearable maxlength="100" placeholder="同模型同场景下名称唯一" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="读场景" prop="scene">
            <el-input :model-value="currentSceneLabel" disabled />
            <div class="form-tip">读场景由左侧当前页签决定；需要更换请关闭对话框，在读取设置里切换到目标场景后再新增。</div>
            <div class="form-tip">{{ currentSceneDesc }}</div>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="查询方式" prop="mode">
            <el-select v-model="state.form.mode" placeholder="请选择查询方式" style="width: 100%" @change="onShapeChange">
              <el-option label="模型直查（MODEL）" value="MODEL" :disabled="state.form.scene === 'AGGREGATE'" />
              <el-option label="查询脚本（SCRIPT）" value="SCRIPT" />
              <!-- 钩子加工仅列表与导出场景可用 -->
              <el-option v-if="hookModeAvailable" label="钩子加工（HOOK）" value="HOOK" />
            </el-select>
            <div v-if="state.form.scene === 'AGGREGATE'" class="form-tip">聚合场景仅支持查询脚本方式</div>
            <div v-else-if="isHookMode" class="form-tip">钩子在平台取数前/后加工条件与结果，能力声明由平台按方案校验</div>
            <div v-else-if="!hookModeAvailable" class="form-tip">钩子加工仅在列表与导出场景下可选</div>
          </el-form-item>
        </el-col>
        <el-col v-if="state.form.mode === 'SCRIPT'" :span="12">
          <el-form-item label="查询脚本" prop="scriptId">
            <el-select
              v-model="state.form.scriptId"
              :loading="scriptLoading"
              filterable
              placeholder="请选择已发布的查询脚本"
              style="width: 100%"
            >
              <el-option
                v-for="item in bindableScripts"
                :key="item.id"
                :label="scriptOptionLabel(item)"
                :value="item.id"
              />
            </el-select>
            <div class="form-tip">只列出已有生效版本且与当前读场景匹配的脚本；编辑脚本不影响线上，发布后立即生效</div>
          </el-form-item>
        </el-col>
        <el-col v-if="isHookMode" :span="12">
          <el-form-item label="查询前钩子" prop="beforeHookId">
            <el-select
              v-model="state.form.beforeHookId"
              :loading="hookLoading"
              clearable
              filterable
              placeholder="请选择已发布的查询前钩子"
              style="width: 100%"
              @change="onHookChange"
            >
              <el-option v-for="item in beforeHookOptions" :key="item.id" :label="item.label" :value="item.id" />
            </el-select>
            <div class="form-tip">取数前加工查询条件/参数，与查询后钩子至少选择一个</div>
          </el-form-item>
        </el-col>
        <el-col v-if="isHookMode" :span="12">
          <el-form-item label="查询后钩子" prop="afterHookId">
            <el-select
              v-model="state.form.afterHookId"
              :loading="hookLoading"
              clearable
              filterable
              placeholder="请选择已发布的查询后钩子"
              style="width: 100%"
              @change="onHookChange"
            >
              <el-option v-for="item in afterHookOptions" :key="item.id" :label="item.label" :value="item.id" />
            </el-select>
            <div class="form-tip">取数后加工返回行/总数，与查询前钩子至少选择一个</div>
          </el-form-item>
        </el-col>
        <el-col v-if="isLookup" :span="12">
          <el-form-item label="数据格式" prop="optionFormat">
            <el-select v-model="state.form.optionFormat" placeholder="请选择选项数据格式" style="width: 100%" @change="onShapeChange">
              <el-option label="平面（FLAT）：单选/多选/穿梭框" value="FLAT" />
              <el-option label="层级（TREE）：级联/树形" value="TREE" />
            </el-select>
            <div class="form-tip">决定选项行的结构，组件只能选用格式匹配的方案</div>
          </el-form-item>
        </el-col>
        <el-col v-if="isLookup" :span="12">
          <el-form-item label="加载方式" prop="optionLoadMode">
            <el-select v-model="state.form.optionLoadMode" placeholder="请选择选项加载方式" style="width: 100%" @change="onShapeChange">
              <el-option
                v-for="item in loadModeOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
                :disabled="item.disabled"
              />
            </el-select>
            <div class="form-tip">{{ loadModeTip }}</div>
          </el-form-item>
        </el-col>
        <el-col v-if="isLookupModel" :span="12">
          <el-form-item label="显示字段" prop="labelField">
            <el-select v-model="state.form.labelField" filterable placeholder="选项显示文本来源" style="width: 100%">
              <el-option
                v-for="item in labelFieldOptions"
                :key="item.fieldKey"
                :label="`${item.name}（${item.fieldKey}）`"
                :value="item.fieldKey"
              />
            </el-select>
            <div class="form-tip">选择器选项显示该字段的值</div>
          </el-form-item>
        </el-col>
        <el-col v-if="isLookupModel" :span="12">
          <el-form-item label="值字段" prop="optionValueField">
            <el-select
              v-model="state.form.optionValueField"
              clearable
              filterable
              placeholder="留空表示使用主键"
              style="width: 100%"
            >
              <el-option
                v-for="item in labelFieldOptions"
                :key="item.fieldKey"
                :label="`${item.name}（${item.fieldKey}）`"
                :value="item.fieldKey"
              />
            </el-select>
            <div class="form-tip">选项提交给表单的取值来源；留空取主键</div>
          </el-form-item>
        </el-col>
        <el-col v-if="isLookupModel && isLookupTree" :span="12">
          <el-form-item label="父级字段" prop="optionParentField">
            <el-select v-model="state.form.optionParentField" filterable placeholder="层级关系的上级取值来源" style="width: 100%">
              <el-option
                v-for="item in labelFieldOptions"
                :key="item.fieldKey"
                :label="`${item.name}（${item.fieldKey}）`"
                :value="item.fieldKey"
              />
            </el-select>
            <div class="form-tip">层级数据必填；父级取值不在结果集中的节点按根节点处理</div>
          </el-form-item>
        </el-col>
        <el-col v-if="isLookupModel" :span="12">
          <el-form-item label="关键字搜索字段" prop="keywordFields">
            <el-select
              v-model="state.form.keywordFields"
              filterable
              multiple
              placeholder="用户输入关键字时模糊匹配的字段"
              style="width: 100%"
            >
              <el-option
                v-for="item in selectableFields"
                :key="item.fieldKey"
                :label="`${item.name}（${item.fieldKey}）`"
                :value="item.fieldKey"
              />
            </el-select>
            <div class="form-tip">关键字对这些字段做包含匹配（任一命中）；AES 加密字段不可选</div>
          </el-form-item>
        </el-col>
        <el-col v-if="showPagingMode" :span="12">
          <el-form-item label="分页策略" prop="pagingMode">
            <el-select v-model="state.form.pagingMode" placeholder="请选择分页策略" style="width: 100%">
              <el-option label="服务端分页（SERVER）" value="SERVER" />
              <el-option label="内存分页（MEMORY）" value="MEMORY" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col v-if="showPagingMode && state.form.pagingMode === 'MEMORY'" :span="12">
          <el-form-item label="内存分页最大行数" prop="maxRows">
            <el-input-number
              v-model="state.form.maxRows"
              :max="10000"
              :min="1"
              controls-position="right"
              placeholder="默认 1000"
              style="width: 100%"
            />
            <div class="form-tip">平台取数后切页，超过上限将拒绝查询（1~10000，默认 1000）</div>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="排序号" prop="sort">
            <el-input-number v-model="state.form.sort" :min="0" controls-position="right" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="启用" prop="enabled">
            <el-switch v-model="state.form.enabled" :active-value="true" :inactive-value="false" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="能力声明" prop="capabilities">
            <el-checkbox-group v-model="state.form.capabilities">
              <el-checkbox
                v-for="item in capabilityOptions"
                :key="item.value"
                :value="item.value"
                :disabled="isCapabilityLocked(item.value)"
              >
                {{ item.label }}（{{ item.value }}）
                <el-tooltip
                  :content="capabilityDesc(item)"
                  effect="dark"
                  :enterable="false"
                  placement="top"
                  popper-class="plan-tip-popper"
                >
                  <Icon class="cap-help-icon" icon="ep:question-filled" width="13" @click.stop="() => undefined" />
                </el-tooltip>
              </el-checkbox>
            </el-checkbox-group>
            <div v-if="isHookMode" class="form-tip">钩子方式下能力由平台按此处声明校验（未声明的过滤/排序/关键字入口不开放）</div>
          </el-form-item>
        </el-col>
        <el-col v-if="showExportSettings" :span="24">
          <el-form-item label="导出列" prop="exportColumns">
            <el-select
              v-model="state.form.exportColumns"
              collapse-tags
              collapse-tags-tooltip
              filterable
              multiple
              placeholder="留空导出模型全部可导出字段"
              style="width: 100%"
            >
              <el-option
                v-for="item in exportColumnOptions"
                :key="item.fieldKey"
                :label="`${item.name}（${item.fieldKey}）`"
                :value="item.fieldKey"
              >
                <span>{{ item.name }}（{{ item.fieldKey }}）</span>
                <el-tag v-if="item.isRef" class="export-option-tag" effect="plain" size="small" type="info">引用</el-tag>
              </el-option>
            </el-select>
            <div class="form-tip">
              导出方案的默认列，导出时可在导出设置弹窗中临时改选；留空导出模型全部可导出字段（隐藏列、读时计算字段与内部状态列不可导出）。
            </div>
          </el-form-item>
        </el-col>
        <el-col v-if="showExportSettings" :span="24">
          <el-form-item label="展示类型">
            <div class="celltype-editor">
              <el-table
                :data="cellTypeRows"
                border
                empty-text="当前导出列中没有 ID 或数组字段（仅这两类可标记为图片/文件）"
                size="small"
              >
                <el-table-column label="字段" min-width="200">
                  <template #default="{ row }">{{ row.name }}（{{ row.fieldKey }}）</template>
                </el-table-column>
                <el-table-column label="字段类型" width="100">
                  <template #default="{ row }">{{ row.type === "ID" ? "ID" : "数组" }}</template>
                </el-table-column>
                <el-table-column label="导出行展示" width="160">
                  <template #default="{ row }">
                    <el-select
                      :model-value="state.form.exportCellTypes?.[row.fieldKey] ?? 'TEXT'"
                      @change="(value: BizExportCellType) => setCellType(row.fieldKey, value)"
                    >
                      <el-option
                        v-for="item in CELL_TYPE_OPTIONS"
                        :key="item.value"
                        :label="item.label"
                        :value="item.value"
                      />
                    </el-select>
                  </template>
                </el-table-column>
              </el-table>
              <div class="form-tip">
                仅 ID 与数组字段可标记：文本原样导出；图片内嵌到单元格（取不到图时降级为下载链接）；文件导出文件名并附下载链接。标记随方案保存，导出设置弹窗中改选列后仅保留仍在列内的标记。
              </div>
            </div>
          </el-form-item>
        </el-col>
        <el-col v-if="showExportSettings" :span="12">
          <el-form-item label="导出行数上限" prop="exportMaxRows">
            <el-input-number
              v-model="state.form.exportMaxRows"
              :max="exportLimit"
              :min="1"
              controls-position="right"
              :placeholder="`默认 ${exportLimit}`"
              style="width: 100%"
            />
            <div class="form-tip">
              一次导出的最大行数（1~{{ exportLimit }}，留空按平台默认 {{ exportLimit }}）；实际生效上限还受平台配置约束，超出会报错提示，不会悄悄少导数据。
            </div>
          </el-form-item>
        </el-col>
        <el-col v-if="!isHookMode" :span="24">
          <el-form-item label="查询参数定义">
            <div class="param-editor">
              <el-table :data="state.form.params" border empty-text="未定义查询参数" size="small">
                <el-table-column label="参数名" min-width="130">
                  <template #default="{ row }">
                    <el-input v-model="row.name" placeholder="脚本入参键名" />
                  </template>
                </el-table-column>
                <el-table-column label="展示标签" min-width="120">
                  <template #default="{ row }">
                    <el-input v-model="row.label" placeholder="界面显示名" />
                  </template>
                </el-table-column>
                <el-table-column label="类型" width="130">
                  <template #default="{ row }">
                    <el-select v-model="row.type" placeholder="请选择">
                      <el-option v-for="item in paramTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
                    </el-select>
                  </template>
                </el-table-column>
                <el-table-column align="center" label="必填" width="70">
                  <template #default="{ row }">
                    <el-checkbox v-model="row.required" />
                  </template>
                </el-table-column>
                <el-table-column label="默认值" min-width="120">
                  <template #default="{ row }">
                    <el-input v-model="row.defaultValue" placeholder="字符串形式" />
                  </template>
                </el-table-column>
                <el-table-column label="字典编码" min-width="160">
                  <template #default="{ row }">
                    <el-select
                      v-model="row.dictCode"
                      clearable
                      filterable
                      :disabled="row.type !== 'DICT'"
                      placeholder="DICT 类型使用"
                    >
                      <el-option
                        v-for="item in dictOptions"
                        :key="item.code"
                        :label="`${item.name}（${item.code}）`"
                        :value="item.code"
                      />
                    </el-select>
                  </template>
                </el-table-column>
                <el-table-column align="center" label="操作" width="60">
                  <template #default="{ $index }">
                    <el-button class="minBtn" icon="Delete" link type="danger" @click="removeParam($index)" />
                  </template>
                </el-table-column>
              </el-table>
              <el-button class="add-param-btn" icon="Plus" plain size="small" type="primary" @click="addParam">
                新增参数
              </el-button>
            </div>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="跨模型声明" prop="allowedModels">
            <el-select
              v-model="state.form.allowedModels"
              allow-create
              default-first-option
              filterable
              multiple
              :loading="crossModelLoading"
              placeholder="请选择或输入模型编码"
              style="width: 100%"
            >
              <el-option v-for="item in crossModelOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <div class="form-tip">
              声明查询脚本可跨模型访问的模型编码清单（主模型无需填写，外部只读模型不支持）；未声明的模型运行时会被拒绝访问；与查询脚本自身声明的可访问模型取交集。
            </div>
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="showDialog = false">取 消</el-button>
        <el-button :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, reactive, ref, watch } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { bizQueryPlanApi } from "@/api/modules/system/bizQueryPlan";
import { bizQueryScriptApi } from "@/api/modules/system/bizQueryScript";
import { bizDesignApi } from "@/api/modules/system/bizDesign";
import { dyDictApi } from "@/api/modules/system/dict";
import { excludeReadTimeCalcFields } from "@/utils/bizCalcConfig";
import { normalizePlanShape } from "@/components/designer/utils/planShape";

const props = defineProps<{
  modelId: string;
  /** 设计页当前业务ID：脚本/钩子下拉只列本业务的脚本 */
  businessId?: string;
}>();

const queryPlanFormRef = ref<FormInstance>();
const showDialog = ref(false);
const mode = ref<OpenDialogTypeWithoutView>("add");
const loading = ref(false);

// 读场景（由左侧当前页签带入，弹窗内只读；聚合仅查询脚本方式可用）
const sceneOptions: { value: BizQueryPlanScene; label: string; desc: string }[] = [
  { value: "LIST", label: "列表（LIST）", desc: "业务列表页取数通道，支持分页、筛选、排序" },
  {
    value: "EXPORT",
    label: "导出（EXPORT）",
    desc: "业务列表导出按钮取数通道，不分页、按行数上限拦截；导出列与上限在此配置，并在导出时由用户临时改选"
  },
  { value: "BY_IDS", label: "按标识（BY_IDS）", desc: "按一组主键批量取回数据行，用于引用回填、按选中行导出等" },
  {
    value: "LOOKUP",
    label: "选择器（LOOKUP）",
    desc: "选项数据源，供选择框/单选框/复选框/级联选择器/树形选择器/穿梭框使用；需声明选项数据格式（平面/层级）与加载方式（关键字分页/一次全量/按父节点逐级），组件只能绑定形状匹配的方案"
  },
  { value: "AGGREGATE", label: "聚合（AGGREGATE）", desc: "统计指标取数通道，结果不分页，仅支持查询脚本方式" }
];
const currentSceneDesc = computed(() => sceneOptions.find(item => item.value === state.form.scene)?.desc ?? "");
/** 读场景只读展示文案：由左侧当前页签决定，弹窗内不可切换 */
const currentSceneLabel = computed(() => sceneOptions.find(item => item.value === state.form.scene)?.label ?? state.form.scene);

/** 字典编码候选（DICT 类型查询参数使用，打开弹窗时懒加载一次） */
const dictOptions = ref<DictVO[]>([]);
const dictLoaded = ref(false);
const loadDictOptions = async () => {
  if (dictLoaded.value) return;
  dictLoaded.value = true;
  try {
    const { data } = await dyDictApi().getAll();
    dictOptions.value = data ?? [];
  } catch {
    // 失败提示由全局拦截器统一弹出，并允许下次打开重试
    dictLoaded.value = false;
  }
};

/** 跨模型声明候选：数据模型全量（排除外部只读模型与当前主模型），供下拉选择 */
const crossModelList = ref<BizDataModelListItem[]>([]);
const crossModelLoading = ref(false);
const crossModelOptions = computed(() =>
  crossModelList.value
    .filter(model => model.id !== props.modelId)
    .map(model => ({ value: model.code, label: `${model.name}（${model.code}）` }))
);
const loadCrossModelOptions = async () => {
  if (crossModelList.value.length) return;
  crossModelLoading.value = true;
  try {
    const { data } = await bizDesignApi().getAllDataModelList();
    crossModelList.value = (data ?? []).filter(model => model.storageType !== "EXTERNAL");
  } catch {
    // 失败提示由全局拦截器统一弹出，下拉保持为空
  } finally {
    crossModelLoading.value = false;
  }
};
// 能力声明键
const capabilityOptions: { value: BizQueryCapability; label: string; desc: string }[] = [
  {
    value: "filter",
    label: "过滤",
    desc: "允许调用方传入筛选条件。未声明时前端不提供筛选入口；查询脚本方式下，带筛选条件调用还要求脚本本身声明了过滤能力。"
  },
  {
    value: "sort",
    label: "排序",
    desc: "允许调用方传入排序条件。未声明时前端不提供排序入口；查询脚本方式下，带排序条件调用还要求脚本本身声明了排序能力。"
  },
  {
    value: "exactTotal",
    label: "精确总数",
    desc: "要求返回真实命中的总行数（分页器算总页数用的那个总数）。模型直查本来就精确；查询脚本方式下声明后脚本必须返回 total，不返回会拒绝执行；不声明时脚本若未返回总数，只能按「(页码-1)×每页+本页行数」估算。"
  },
  {
    value: "export",
    label: "导出",
    desc: "已废弃：导出改由「导出」场景的独立方案承担，列表等方案上的导出声明不再影响导出入口（存量声明保留但不再参与判定）。需要在业务列表导出时，请到左侧「导出」页签配置导出方案。"
  },
  {
    value: "keyword",
    label: "关键字搜索",
    desc: "允许接收用户输入的关键字并按它过滤，选择器场景必须声明；未声明时选择器不提供关键字搜索。"
  }
];
// 导出场景的能力说明：导出只声明导出与可选过滤，其余能力在导出链路不下发也不消费
const EXPORT_CAPABILITY_DESC: Partial<Record<BizQueryCapability, string>> = {
  filter: "允许导出时传入筛选条件。导出设置弹窗始终可设置条件；脚本方式的导出脚本未声明过滤能力时，带条件的导出会被拒绝。",
  sort: "导出请求不下发排序条件，导出方案无需声明排序能力。",
  exactTotal: "导出不分页，总数即实际导出行数，不消费精确总数。",
  export: "导出方案固定声明导出能力，不可取消。",
  keyword: "导出请求不下发关键字，导出方案无需声明关键字搜索能力。"
};
// 导出场景不可勾选的能力：导出恒声明，排序/精确总数/关键字在导出链路不生效
const EXPORT_LOCKED_CAPS: BizQueryCapability[] = ["export", "sort", "exactTotal", "keyword"];
// 查询参数值类型
const paramTypeOptions: { value: BizQueryParamType; label: string }[] = [
  { value: "STRING", label: "字符串" },
  { value: "NUMBER", label: "数字" },
  { value: "DATE", label: "日期" },
  { value: "DATETIME", label: "日期时间" },
  { value: "BOOLEAN", label: "布尔" },
  { value: "DICT", label: "数据字典" }
];
// 读场景 → 可绑定的查询脚本类型（后端按同一映射校验）
const PLAN_SCRIPT_SCENE: Record<BizQueryPlanScene, BizQueryScriptScene> = {
  LIST: "QUERY_PAGE",
  EXPORT: "EXPORT",
  BY_IDS: "QUERY_BY_IDS",
  LOOKUP: "LOOKUP",
  AGGREGATE: "AGGREGATE"
};

const createEmptyForm = (): BizQueryPlanDTO => ({
  id: undefined,
  modelId: "",
  scene: "LIST",
  name: "",
  mode: "MODEL",
  scriptId: undefined,
  beforeHookId: undefined,
  afterHookId: undefined,
  pagingMode: "SERVER",
  maxRows: 1000,
  optionFormat: "FLAT",
  optionLoadMode: "PAGED",
  optionValueField: undefined,
  optionParentField: undefined,
  labelField: undefined,
  keywordFields: [],
  capabilities: [],
  params: [],
  allowedModels: [],
  exportColumns: [],
  exportCellTypes: {},
  exportMaxRows: undefined,
  sort: 0,
  enabled: true
});

// 模型字段（显示字段与搜索字段都排除读时计算字段：C3 不落库，既不能作选项文本的来源列，也不能参与关键字过滤；
// 搜索字段额外排除 AES 加密列，与后端保存校验同口径）
const modelFields = ref<BizDataModelField[]>([]);
/** 不可作为选项取值列的类型（数组/对象没有可比较的标量取值） */
const OPTION_EXCLUDED_TYPES = ["ARRAY_MAX", "ARRAY_1000", "OBJECT"];
// 选项取值列候选：与后端 assertOptionField 同口径——未隐藏、非读时计算、非 AES 加密、非数组/对象类型
const labelFieldOptions = computed(() =>
  excludeReadTimeCalcFields(modelFields.value).filter(
    item =>
      !item.hidden &&
      item.encryptType !== "AES" &&
      item.platformEncryptType !== "AES" &&
      !OPTION_EXCLUDED_TYPES.includes(String(item.type))
  )
);
// 关键字搜索字段候选：AES 不支持模糊搜索，其余口径与取值列一致
const selectableFields = computed(() => labelFieldOptions.value);

// 模型字段清单：选择器方案编辑时需要，失败不阻塞其他配置（保存时后端会再校验）
const loadModelFields = async () => {
  if (modelFields.value.length > 0) return;
  try {
    const { data } = await bizDesignApi().getModelFieldList({ modelId: props.modelId });
    modelFields.value = data ?? [];
  } catch {
    /* empty */ // 失败提示由全局拦截器统一弹出
  }
};

const [state, reset] = useResettableReactive<{ form: BizQueryPlanDTO }>({ form: createEmptyForm() });
// 选择器 + 模型直查：选项文本与关键字搜索字段来自模型字段
const isLookupModel = computed(() => state.form.scene === "LOOKUP" && state.form.mode === "MODEL");
// 选择器场景（模型/脚本都适用选项形状与加载方式）
const isLookup = computed(() => state.form.scene === "LOOKUP");
const isLookupTree = computed(() => isLookup.value && state.form.optionFormat === "TREE");
const isLookupPaged = computed(() => isLookup.value && state.form.optionLoadMode === "PAGED");
// 平面只支持关键字分页/一次全量；层级只支持一次全量/按父节点逐级（后端保存校验同口径）
const loadModeOptions = computed(() => {
  const tree = isLookupTree.value;
  const flat = isLookup.value && !tree;
  return [
    { value: "PAGED" as BizQueryOptionLoadMode, label: "关键字分页（PAGED）：用户输入后按关键字分页取数", disabled: !flat },
    { value: "FULL" as BizQueryOptionLoadMode, label: "一次全量（FULL）：一次取回全部选项", disabled: !isLookup.value },
    { value: "LAZY" as BizQueryOptionLoadMode, label: "按父节点逐级（LAZY）：展开时取下一层", disabled: !tree }
  ];
});
const loadModeTip = computed(() => {
  if (isLookupTree.value) return "层级数据可选：一次全量 或 按父节点逐级（逐级下不支持平台分页）";
  return "平面数据可选：关键字分页（需声明关键字搜索能力）或 一次全量";
});
// 钩子加工：仅列表与导出场景，走查询前/后钩子脚本，不需要查询脚本与分页参数
const isHookMode = computed(() => state.form.mode === "HOOK");
const hookModeAvailable = computed(() => state.form.scene === "LIST" || state.form.scene === "EXPORT");
// 非分页加载不使用平台分页：隐藏分页策略与内存上限（保存时后端同样强制服务端分页）
const showPagingMode = computed(
  () =>
    !isHookMode.value &&
    state.form.scene !== "AGGREGATE" &&
    state.form.scene !== "EXPORT" &&
    !(isLookup.value && !isLookupPaged.value)
);
// 导出场景：导出设置与能力声明口径均按该场景生效
const isExportScene = computed(() => state.form.scene === "EXPORT");
// 关键字能力：关键字分页下必须声明且不可取消；全量/逐级可自由勾选；
// 导出场景只保留过滤——导出恒声明，排序/精确总数/关键字在导出链路不下发也不消费
const isCapabilityLocked = (value: BizQueryCapability) =>
  isExportScene.value ? EXPORT_LOCKED_CAPS.includes(value) : value === "keyword" && isLookupPaged.value;
// 能力说明：导出场景换用导出口径文案，避免沿用列表/选择器的说明
const capabilityDesc = (item: { value: BizQueryCapability; desc: string }) =>
  (isExportScene.value ? EXPORT_CAPABILITY_DESC[item.value] : undefined) ?? item.desc;
// 导出设置仅导出场景可配
const showExportSettings = isExportScene;
// 平台导出行数上限：输入框上限与占位文案跟随系统配置，不写死数值
const exportLimit = ref(10000);
const loadExportLimit = async () => {
  try {
    const { data } = await bizQueryPlanApi().exportLimit();
    if (data > 0) exportLimit.value = data;
  } catch {
    /* empty */ // 失败提示由全局拦截器统一弹出，沿用默认上限
  }
};
/** 导出时后端会跳过的内部列（主键与内部状态列），不进入导出列候选 */
const EXPORT_HIDDEN_KEYS = ["id", "deleted", "comp_id", "version", "sort_no", "create_ip", "update_ip"];
// 本模型可导出字段：与后端导出白名单同口径——排除隐藏列、读时计算字段与内部状态列
const mainExportColumnOptions = computed(() =>
  excludeReadTimeCalcFields(modelFields.value).filter(
    item => !item.hidden && !EXPORT_HIDDEN_KEYS.includes(item.fieldKey)
  )
);
// 引用属性字段（OBJECT 引用字段展开的「引用字段键$目标字段键」合成键）：由后端按目标模型字段生成
const refAttrFieldList = ref<BizDataModelField[]>([]);
const loadRefAttrFields = async () => {
  if (refAttrFieldList.value.length > 0) return;
  try {
    const { data } = await bizDesignApi().getRefAttrFields({ modelId: props.modelId });
    refAttrFieldList.value = data ?? [];
  } catch {
    /* empty */ // 失败提示由全局拦截器统一弹出；仅少一批导出列候选，不阻塞其它配置
  }
};
// 引用合成键分隔符（与后端 REF_ATTR_SEPARATOR 一致）
const REF_ATTR_SEPARATOR = "$";
// 导出列候选：本模型可导出字段 + 引用属性合成键（引用列导出的是被引用行的目标字段值，而非引用ID）；
// 引用列紧跟所属引用字段之后排列，便于按「人员 → 人员/姓名」的顺序勾选
const exportColumnOptions = computed(() => {
  const grouped = new Map<string, BizDataModelField[]>();
  for (const item of excludeReadTimeCalcFields(refAttrFieldList.value)) {
    if (!item.fieldKey) continue;
    const index = item.fieldKey.indexOf(REF_ATTR_SEPARATOR);
    const parent = index > 0 ? item.fieldKey.slice(0, index) : "";
    grouped.set(parent, [...(grouped.get(parent) ?? []), item]);
  }
  const options: (BizDataModelField & { isRef: boolean })[] = [];
  for (const item of mainExportColumnOptions.value) {
    options.push({ ...item, isRef: false });
    for (const ref of grouped.get(item.fieldKey) ?? []) {
      options.push({ ...ref, isRef: true });
    }
    grouped.delete(item.fieldKey);
  }
  // 一级引用字段本身不可导出（隐藏/内部列）时，其引用列追加到末尾，避免候选静默丢失
  for (const refs of grouped.values()) {
    for (const ref of refs) {
      options.push({ ...ref, isRef: true });
    }
  }
  return options;
});
/** 可标记图片/文件的字段类型：ID（单个）与数组（多个）；与后端 MEDIA_EXPORT_FIELD_TYPES 同口径 */
const MEDIA_FIELD_TYPES = ["ID", "ARRAY_MAX", "ARRAY_1000"];
/** 导出列展示类型选项 */
const CELL_TYPE_OPTIONS: { value: BizExportCellType; label: string }[] = [
  { value: "TEXT", label: "文本" },
  { value: "IMAGE", label: "图片（内嵌）" },
  { value: "FILE", label: "文件（名称+链接）" }
];
// 可标记展示类型的字段：仅当前导出列范围内的本模型 ID/数组字段（导出列为空表示全部可导出字段；引用列不支持）
const cellTypeRows = computed(() => {
  const selected = state.form.exportColumns ?? [];
  return mainExportColumnOptions.value.filter(
    item =>
      MEDIA_FIELD_TYPES.includes(String(item.type)) &&
      (selected.length === 0 || selected.includes(item.fieldKey))
  );
});
// 写回展示类型：文本即默认值，从映射里删除，避免提交无意义的键
const setCellType = (fieldKey: string, value: BizExportCellType) => {
  if (!state.form.exportCellTypes) state.form.exportCellTypes = {};
  if (value === "TEXT") delete state.form.exportCellTypes[fieldKey];
  else state.form.exportCellTypes[fieldKey] = value;
};
// 剔除不在导出列范围内的标记（导出列为空表示全部字段，不清）
const pruneCellTypes = (columns?: string[]) => {
  const map = state.form.exportCellTypes;
  if (!map || !columns?.length) return;
  Object.keys(map).forEach(key => {
    if (!columns.includes(key)) delete map[key];
  });
};
watch(() => state.form.exportColumns, columns => pruneCellTypes(columns), { deep: true });
const rules = reactive<FormRules<BizQueryPlanDTO>>({
  name: [{ required: true, message: "请输入方案名称", trigger: "blur" }],
  scene: [{ required: true, message: "请选择读场景", trigger: "change" }],
  mode: [{ required: true, message: "请选择查询方式", trigger: "change" }],
  // 分页策略：钩子方式下该字段被清空且不展示，校验放行
  pagingMode: [
    {
      validator: (_rule, value, callback) => {
        if (!isHookMode.value && !value) callback(new Error("请选择分页策略"));
        else callback();
      },
      trigger: "change"
    }
  ],
  // 脚本方式必填：校验器按当前方式判定，MODEL 方式下留空不拦
  scriptId: [
    {
      validator: (_rule, value, callback) => {
        if (state.form.mode === "SCRIPT" && !value) callback(new Error("请选择查询脚本"));
        else callback();
      },
      trigger: "change"
    }
  ],
  // 钩子方式必填：查询前/后钩子至少选择一个（合并校验挂在查询前钩子上，避免两处重复报错）
  beforeHookId: [
    {
      validator: (_rule, value, callback) => {
        if (isHookMode.value && !value && !state.form.afterHookId) callback(new Error("请至少选择一个查询钩子"));
        else callback();
      },
      trigger: "change"
    }
  ],
  // 选择器必须声明关键字搜索能力（仅关键字分页强制）；模型方式下还必须配置显示字段与搜索字段（与后端保存校验同口径）
  capabilities: [
    {
      validator: (_rule, value, callback) => {
        if (state.form.scene === "LOOKUP" && state.form.optionLoadMode === "PAGED" && !(value ?? []).includes("keyword"))
          callback(new Error("关键字分页的选择器方案必须声明关键字搜索能力"));
        else callback();
      },
      trigger: "change"
    }
  ],
  optionFormat: [
    {
      validator: (_rule, value, callback) => {
        if (isLookup.value && !value) callback(new Error("请选择选项数据格式"));
        else callback();
      },
      trigger: "change"
    }
  ],
  optionLoadMode: [
    {
      validator: (_rule, value, callback) => {
        if (isLookup.value && !value) callback(new Error("请选择选项加载方式"));
        else callback();
      },
      trigger: "change"
    }
  ],
  labelField: [
    {
      validator: (_rule, value, callback) => {
        if (isLookupModel.value && !value) callback(new Error("请选择选项显示字段"));
        else callback();
      },
      trigger: "change"
    }
  ],
  optionParentField: [
    {
      validator: (_rule, value, callback) => {
        if (isLookupModel.value && isLookupTree.value && !value) callback(new Error("层级选项必须配置父级字段"));
        else callback();
      },
      trigger: "change"
    }
  ],
  keywordFields: [
    {
      validator: (_rule, value, callback) => {
        if (!isLookupModel.value) return callback();
        // 关键字分页必填；逐级声明了关键字能力时同样必填（后端按同一口径校验）
        const lazyWithKeyword =
          state.form.optionLoadMode === "LAZY" && (state.form.capabilities ?? []).includes("keyword");
        if ((isLookupPaged.value || lazyWithKeyword) && !(value ?? []).length)
          callback(new Error("请配置关键字搜索字段"));
        else callback();
      },
      trigger: "change"
    }
  ]
});
const emits = defineEmits<{ (e: "onDataChange"): void }>();

// 切到内存分页时补默认行数上限
watch(
  () => state.form.pagingMode,
  pagingMode => {
    if (pagingMode === "MEMORY" && !state.form.maxRows) state.form.maxRows = 1000;
  }
);

// 导出设置随读场景显隐：非导出场景清空，避免隐藏状态下的配置被原样提交（后端保存同样会清理）
watch(showExportSettings, allow => {
  if (allow) {
    loadModelFields();
    loadRefAttrFields();
    return;
  }
  state.form.exportColumns = [];
  state.form.exportCellTypes = {};
  state.form.exportMaxRows = undefined;
});

/** 导出场景能力归一：恒含导出能力，剔除导出链路不生效的能力（与后端保存口径一致） */
const normalizeExportCapabilities = () => {
  if (!isExportScene.value) return;
  const current = state.form.capabilities ?? [];
  if (current.includes("export") && current.every(cap => cap === "filter" || cap === "export")) return;
  state.form.capabilities = [...current.filter(cap => cap === "filter"), "export"];
};

// 切到导出场景立即归一：导出固定勾选，排序/精确总数/关键字不再保留
watch(isExportScene, isExport => {
  if (isExport) normalizeExportCapabilities();
});

// ==================== 脚本方式：可绑定脚本清单 ====================
const scriptLoading = ref(false);
const scriptList = ref<QueryScriptVO[]>([]);
// 只允许绑定「有生效版本且未停用」的脚本：与后端 assertPublished 口径一致
const bindableScripts = computed(() =>
  scriptList.value.filter(item => item.status !== "DISABLED" && (item.currentVersion ?? 0) > 0)
);
const scriptOptionLabel = (item: QueryScriptVO) => `${item.name}（v${item.currentVersion ?? 0}）`;

// 请求序号：读场景连续切换时丢弃过期响应
let scriptLoadSeq = 0;
const loadScripts = async () => {
  const seq = ++scriptLoadSeq;
  scriptList.value = [];
  if (state.form.mode !== "SCRIPT") {
    scriptLoading.value = false;
    return;
  }
  const scene = PLAN_SCRIPT_SCENE[state.form.scene];
  scriptLoading.value = true;
  try {
    const { data } = await bizQueryScriptApi().getPageList({
      pageNum: 1,
      pageSize: 200,
      scene,
      businessId: props.businessId || undefined
    });
    if (seq === scriptLoadSeq) scriptList.value = data.data ?? [];
  } catch {
    /* empty */ // 失败提示由全局拦截器统一弹出
  }
  if (seq === scriptLoadSeq) scriptLoading.value = false;
};

// ==================== 钩子方式：可绑定的查询前/后钩子清单 ====================
const hookLoading = ref(false);
const beforeHookScripts = ref<QueryScriptVO[]>([]);
const afterHookScripts = ref<QueryScriptVO[]>([]);
// 已发布口径与脚本方式一致：未停用且至少有一个生效版本
const isBindableScript = (item: QueryScriptVO) => item.status !== "DISABLED" && (item.currentVersion ?? 0) > 0;
/**
 * 钩子下拉选项：只列已发布脚本；编辑旧方案时若所选脚本已停用/未发布，
 * 补一条占位项保证回显不丢值（后端返回脚本名称字段时同样按 id 匹配）。
 *
 * @param list 已加载的钩子脚本清单
 * @param selectedId 方案当前绑定的钩子ID
 * @returns 下拉选项
 */
const buildHookOptions = (list: QueryScriptVO[], selectedId?: string) => {
  const options = list
    .filter(isBindableScript)
    .map(item => ({ id: item.id, label: `${item.name}（v${item.currentVersion ?? 0}）` }));
  if (selectedId && !options.some(option => option.id === selectedId)) {
    options.push({ id: selectedId, label: "已停用或未发布的脚本" });
  }
  return options;
};
const beforeHookOptions = computed(() => buildHookOptions(beforeHookScripts.value, state.form.beforeHookId));
const afterHookOptions = computed(() => buildHookOptions(afterHookScripts.value, state.form.afterHookId));

// 请求序号：方式/场景连续切换时丢弃过期响应
let hookLoadSeq = 0;
const loadHookScripts = async () => {
  const seq = ++hookLoadSeq;
  beforeHookScripts.value = [];
  afterHookScripts.value = [];
  if (!isHookMode.value) {
    hookLoading.value = false;
    return;
  }
  hookLoading.value = true;
  try {
    // 后端暂无「按模型取已发布脚本」接口：按场景取前 200 条，前端再过滤已发布
    const [before, after] = await Promise.all([
      bizQueryScriptApi().getPageList({
        pageNum: 1,
        pageSize: 200,
        scene: "HOOK_BEFORE",
        businessId: props.businessId || undefined
      }),
      bizQueryScriptApi().getPageList({
        pageNum: 1,
        pageSize: 200,
        scene: "HOOK_AFTER",
        businessId: props.businessId || undefined
      })
    ]);
    if (seq !== hookLoadSeq) return;
    beforeHookScripts.value = before.data.data ?? [];
    afterHookScripts.value = after.data.data ?? [];
  } catch {
    /* empty */ // 失败提示由全局拦截器统一弹出
  }
  if (seq === hookLoadSeq) hookLoading.value = false;
};

// 钩子变化时重新校验「至少选择一个」（合并校验挂在查询前钩子上）
const onHookChange = () => {
  queryPlanFormRef.value?.validateField("beforeHookId");
};

/** 读场景/查询方式切换：清掉与新形状不匹配的绑定，并补齐选择器必需能力 */
const onShapeChange = () => {
  // 钩子加工仅列表与导出场景：场景切走后回落模型直查
  if (isHookMode.value && !hookModeAvailable.value) state.form.mode = "MODEL";
  if (isHookMode.value) {
    // 钩子方式不使用查询脚本/分页/参数：切过来时清空，避免脏数据入库
    state.form.scriptId = undefined;
    state.form.pagingMode = undefined;
    state.form.maxRows = undefined;
    state.form.params = [];
  } else {
    // 切回模型直查/脚本方式：清空钩子绑定，补齐分页策略默认值
    state.form.beforeHookId = undefined;
    state.form.afterHookId = undefined;
    if (!state.form.pagingMode) state.form.pagingMode = "SERVER";
  }
  // 聚合场景只支持脚本方式：读场景不可在此切换，直接把查询方式拉回脚本
  if (state.form.mode === "MODEL" && state.form.scene === "AGGREGATE") state.form.mode = "SCRIPT";
  // 聚合结果与导出结果不分页：固定服务端分页，清掉内存分页上限
  if ((state.form.scene === "AGGREGATE" || state.form.scene === "EXPORT") && state.form.pagingMode !== "SERVER") {
    state.form.pagingMode = "SERVER";
    state.form.maxRows = undefined;
  }
  if (!isLookupModel.value) {
    state.form.labelField = undefined;
    state.form.keywordFields = [];
  }
  if (isLookup.value) {
    // 切回选择器时补回缺省形状（非选择器场景会被清空）
    if (!state.form.optionFormat) state.form.optionFormat = "FLAT";
    if (!state.form.optionLoadMode) state.form.optionLoadMode = "PAGED";
    // 格式与加载方式联动：层级不支持关键字分页、平面不支持逐级，非法组合就地回落为一次全量
    if (isLookupTree.value && state.form.optionLoadMode === "PAGED") state.form.optionLoadMode = "FULL";
    if (!isLookupTree.value && state.form.optionLoadMode === "LAZY") state.form.optionLoadMode = "FULL";
    // 非分页加载不使用平台分页：清掉分页策略与内存上限（后端保存时同样强制服务端分页）
    if (state.form.optionLoadMode !== "PAGED") {
      state.form.pagingMode = "SERVER";
      state.form.maxRows = undefined;
    }
    // 父级字段仅层级使用；值/父级字段仅模型直查使用
    if (!isLookupTree.value) state.form.optionParentField = undefined;
    if (!isLookupModel.value) {
      state.form.optionValueField = undefined;
      state.form.optionParentField = undefined;
    }
    // 关键字分页必须声明关键字能力：进入即补上，避免漏勾后保存被后端拒绝
    if (state.form.optionLoadMode === "PAGED" && !state.form.capabilities.includes("keyword")) {
      state.form.capabilities.push("keyword");
    }
  } else {
    state.form.optionFormat = undefined;
    state.form.optionLoadMode = undefined;
    state.form.optionValueField = undefined;
    state.form.optionParentField = undefined;
  }
  if (isLookupModel.value || showExportSettings.value) loadModelFields();
  if (showExportSettings.value) loadRefAttrFields();
  loadScripts();
  loadHookScripts();
  queryPlanFormRef.value?.clearValidate([
    "scriptId",
    "labelField",
    "keywordFields",
    "optionFormat",
    "optionLoadMode",
    "optionValueField",
    "optionParentField",
    "beforeHookId",
    "afterHookId",
    "pagingMode"
  ]);
};

const addParam = () => {
  state.form.params.push({ name: "", label: "", type: "STRING", required: false, defaultValue: "", dictCode: "" });
};const removeParam = (index: number) => {
  state.form.params.splice(index, 1);
};

const acceptParams = async (
  dialogMode: OpenDialogTypeWithoutView,
  scene: BizQueryPlanScene,
  row?: BizQueryPlanListDTO
) => {
  mode.value = dialogMode;
  showDialog.value = true;
  reset();
  void loadCrossModelOptions();
  void loadDictOptions();
  void loadExportLimit();
  state.form.modelId = props.modelId;
  state.form.scene = scene;
  // 聚合场景只支持查询脚本方式：新增时直接落到脚本方式，避免打开即处于禁用组合
  if (dialogMode === "add" && scene === "AGGREGATE") state.form.mode = "SCRIPT";
  if (dialogMode === "update" && row) {
    // 列表数据不含能力声明/参数定义等字段，先用行数据回填再异步取详情补全（带防竞态判断）
    state.form.id = row.id;
    state.form.modelId = row.modelId;
    state.form.name = row.name;
    state.form.mode = row.mode;
    state.form.scriptId = row.scriptId;
    state.form.beforeHookId = row.beforeHookId;
    state.form.afterHookId = row.afterHookId;
    state.form.pagingMode = row.pagingMode;
    state.form.optionFormat = row.optionFormat;
    state.form.optionLoadMode = row.optionLoadMode;
    const { data } = await bizQueryPlanApi().getById({ id: row.id });
    if (showDialog.value && state.form.id === data.id) {
      Object.assign(state.form, data);
    }
  }
  // 导出上限空值归一为空：后端空值回显为 null，直接喂给数字输入框会被当成「已填 0」
  if (!state.form.exportMaxRows) state.form.exportMaxRows = undefined;
  // 展示类型空值归一为空对象：后端空值回显为 null，界面上按「全部文本」展示
  if (!state.form.exportCellTypes) state.form.exportCellTypes = {};
  // 编辑回显按缺省归一选项形状：存量方案空值按「平面 + 关键字分页」解释，避免回显为空导致误判
  if (isLookup.value) {
    const shape = normalizePlanShape(state.form);
    state.form.optionFormat = shape.format;
    state.form.optionLoadMode = shape.loadMode;
    // 关键字分页的关键字能力锁定为已勾选
    if (isLookupPaged.value && !state.form.capabilities.includes("keyword")) state.form.capabilities.push("keyword");
  }
  // 导出方案回显即归一能力声明：存量方案里的排序/精确总数/关键字在导出链路不生效，直接剔除；新增时固定勾选导出
  normalizeExportCapabilities();
  // 打开时按当前方式清理不匹配的绑定，避免存量脏数据被原样提交
  if (isHookMode.value) {
    state.form.scriptId = undefined;
    state.form.pagingMode = undefined;
    state.form.maxRows = undefined;
    state.form.params = [];
  } else {
    state.form.beforeHookId = undefined;
    state.form.afterHookId = undefined;
  }
  // 已绑定的脚本/钩子可能编辑过（类型/生效版本变化），打开即按当前读场景重拉清单
  loadScripts();
  loadHookScripts();
  if (isLookupModel.value || showExportSettings.value) loadModelFields();
  if (showExportSettings.value) loadRefAttrFields();
  queryPlanFormRef.value?.clearValidate();
};

const onSubmit = () => {
  queryPlanFormRef.value?.validate(async valid => {
    if (!valid) return;
    loading.value = true;
    try {
      // 提交前剔除已不在导出列范围内的展示类型标记，避免脏键被后端拒绝
      pruneCellTypes(state.form.exportColumns);
      await bizQueryPlanApi().addOrUpdate(state.form);
      ElMessage.success(mode.value === "add" ? "添加成功" : "修改成功");
      emits("onDataChange");
      showDialog.value = false;
    } catch (e) {
      /* empty */ // 失败提示由全局拦截器统一弹出，这里只吞掉避免 unhandled rejection
    }
    loading.value = false;
  });
};

defineExpose({ acceptParams });
</script>
<style lang="scss" scoped>
/* 内容区在弹窗内滚动：22+ 表单项与内嵌表格再多也不会撑出屏幕（预留标题与底部按钮高度） */
.plan-dialog-body {
  max-height: calc(100vh - 220px);
  padding-right: 4px;
  overflow-y: auto;
}

/* 导出列下拉项右侧的只读标记：提示该列来自引用模型的目标字段 */
.export-option-tag {
  margin-left: 8px;
  vertical-align: middle;
}

.form-tip {
  width: 100%;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

.cap-help-icon {
  margin-left: 2px;
  color: var(--el-text-color-placeholder);
  vertical-align: -2px;
  cursor: help;

  &:hover {
    color: var(--el-color-primary);
  }
}

.param-editor {
  width: 100%;

  .add-param-btn {
    margin-top: 8px;
  }
}
</style>

<style lang="scss">
/* 长帮助文案需要换行：tooltip 通过 popper-class 挂到 body 上，故用全局样式 */
.plan-tip-popper.el-popper {
  max-width: 320px;
  line-height: 1.6;
  white-space: normal;
  word-break: break-word;
}
</style>
