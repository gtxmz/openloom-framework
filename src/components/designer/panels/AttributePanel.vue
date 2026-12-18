<template>
  <div class="attribute-panel">
    <!-- 基础信息 -->
    <div class="section">
      <div class="section-title">基础信息</div>
      <el-form label-position="top">
        <el-form-item label="标签名">
          <el-input v-model="componentLabel" @change="onLabelChange" />
        </el-form-item>
        <el-form-item v-if="selectedComponent?.input" label="字段名">
          <div class="field-config">
            <el-radio-group
              v-if="isFieldSourceFree"
              v-model="fieldSource"
              size="small"
              class="field-source-toggle"
              @change="onFieldSourceChange"
            >
              <el-radio-button value="custom">自定义</el-radio-button>
              <el-radio-button value="model" :disabled="!hasDataModel">模型</el-radio-button>
            </el-radio-group>
            <el-input v-if="isFieldSourceFree && fieldSource === 'custom'" v-model="componentField" @change="onFieldChange" />
            <el-tree-select
              v-else
              :model-value="componentModelFieldId"
              :data="modelFieldTree"
              :props="{ label: 'label', children: 'children', disabled: 'disabled' }"
              node-key="value"
              filterable
              clearable
              check-strictly
              :render-after-expand="false"
              placeholder="从数据模型选择"
              style="width: 100%"
              @update:model-value="onModelFieldSelect"
            />
            <el-alert
              v-if="!isFieldSourceFree && !componentModelFieldId"
              type="warning"
              :closable="false"
              class="model-binding-tip"
              title="业务视图控件必须绑定数据模型字段"
            />
            <el-alert
              v-if="effectiveFieldSource === 'model' && modelBindingTip"
              type="info"
              :closable="false"
              class="model-binding-tip"
              :title="modelBindingTip"
            />
            <el-alert
              v-if="effectiveFieldSource === 'model' && dictFieldTip"
              type="info"
              :closable="false"
              class="dict-field-tip"
              :title="dictFieldTip"
            />
            <el-alert
              v-if="selectedModelField?.refAttr"
              type="info"
              :closable="false"
              class="ref-attr-alert"
              title="引用属性只读，随主数据加载，不参与提交"
            />
          </div>
        </el-form-item>
      </el-form>
      <!-- 模板过期提示 -->
      <el-alert v-if="templateOutdatedInfo" type="warning" :closable="false" class="template-outdated-alert">
        <template #title>
          模板「{{ templateOutdatedInfo.templateName }}」有新版本 v{{ templateOutdatedInfo.latestVersion }}（当前 v{{
            templateOutdatedInfo.currentVersion
          }}）
        </template>
        <el-button size="small" type="warning" plain @click="upgradeDialogVisible = true">升级</el-button>
      </el-alert>
    </div>

    <!-- 组件属性（根据propConfigs动态渲染） -->
    <div v-if="propConfigs.length" class="section">
      <div class="section-title">组件属性</div>
      <el-form label-position="top">
        <template v-for="config in propConfigs" :key="`${selectedComponent?.id ?? ''}__${config.name}`">
          <el-form-item v-if="!config.show || config.show(componentProps)" :label="config.label" :error="propErrors[config.name]">
            <component
              :is="getPropEditor(config.type) ?? UnknownPropEditor"
              :config="config"
              :model-value="getPropValue(config.name)"
              :all-props="componentProps"
              :error="propErrors[config.name]"
              :on-sibling-change="onPropChange"
              @update:model-value="onPropChange(config.name, $event)"
            />
            <!-- 属性提示 -->
            <template v-if="config.tips" #label>
              <span class="icon-container">
                {{ config.label }}
                <IconHelp>{{ config.tips }}</IconHelp>
              </span>
            </template>
          </el-form-item>
        </template>
      </el-form>
    </div>

    <!-- 模板升级对话框 -->
    <TemplateUpgradeDialog
      :visible="upgradeDialogVisible"
      :component="selectedComponent"
      @close="upgradeDialogVisible = false"
      @upgraded="upgradeDialogVisible = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, inject } from "vue";
import IconHelp from "@/components/IconHelp/index.vue";
import { useDesigner } from "../hooks/useDesigner";
import { useComponentTemplates } from "../hooks/useComponentTemplates";
import TemplateUpgradeDialog from "./TemplateUpgradeDialog.vue";
import UnknownPropEditor from "./propEditors/UnknownPropEditor.vue";
import { getPropEditor } from "./propEditors/registry";
import { componentRegistry } from "../components";
import { DESIGNER_DATA_MODEL_KEY } from "../types";
import type { PropConfigItem, ComponentSchema, PlatformType } from "../types";
import type { DataModel } from "@/components/WorkflowEditor/types";
import { getModelBindingRule, isModelNodeSelectable, type ModelBindingRule } from "../types/modelTypeMapping";
import { dictMeta, loadDictMeta } from "@/components/ConditionGroupEditor/dictOptions";
import { dictShapeMatches } from "../utils/dictShape";
import { findModelNodeById } from "../utils/modelFieldTree";
import { FIELD_NAME_FREE_TYPES } from "../utils/fieldSourceValidation";

defineOptions({ name: "AttributePanel" });

const designerStore = useDesigner();
const { getOutdatedInfo } = useComponentTemplates();

const selectedComponent = computed(() => designerStore.selectedComponent);

// 模板过期检测 + 升级对话框状态
const templateOutdatedInfo = computed(() => (selectedComponent.value ? getOutdatedInfo(selectedComponent.value) : null));
const upgradeDialogVisible = ref(false);

// 基础信息绑定
const componentLabel = ref("");
const componentField = ref("");

// 字段来源模式：自定义 / 从数据模型选择
const fieldSource = ref<"custom" | "model">("custom");
const componentModelFieldId = ref<string | undefined>(undefined);

/**
 * 字段来源是否可自由切换：业务视图设计器（modelOnly）只允许绑定模型字段；
 * 字段名不指向模型字段的组件（循环容器等）维持自由编辑
 */
const isFieldSourceFree = computed(
  () => designerStore.fieldSourceMode !== "modelOnly" || FIELD_NAME_FREE_TYPES.has(selectedComponent.value?.type ?? "")
);
/** 实际生效的字段来源（受限模式下恒为模型） */
const effectiveFieldSource = computed<"custom" | "model">(() =>
  isFieldSourceFree.value ? fieldSource.value : "model"
);

// 数据模型（由设计器 index.vue provide）
const dataModel = inject(DESIGNER_DATA_MODEL_KEY, undefined);
const hasDataModel = computed(() => !!dataModel?.value?.length);

interface ModelFieldNode {
  value: string;
  label: string;
  disabled?: boolean;
  children?: ModelFieldNode[];
}

/** 将 DataModel 转为 el-tree-select 数据，按当前组件规则标记不可选节点；子表整表节点附加标注 */
function toModelTree(models: DataModel[], rule: ModelBindingRule | null, insideSubTable: boolean): ModelFieldNode[] {
  return models.map(m => ({
    value: m.id,
    label: `${m.label} (${m.fieldKey})${m.subTable ? "（明细表）" : ""}`,
    disabled: rule && !isModelNodeSelectable(rule, m, insideSubTable) ? true : undefined,
    children: m.children?.length ? toModelTree(m.children, rule, insideSubTable || !!m.subTable) : undefined
  }));
}

/** 当前组件的模型绑定规则（null 表示不做过滤） */
const modelBindingRule = computed<ModelBindingRule | null>(() =>
  selectedComponent.value ? getModelBindingRule(selectedComponent.value.type) : null
);

/** 绑定范围提示（规则中配置了 tip 时展示） */
const modelBindingTip = computed(() => modelBindingRule.value?.tip ?? "");

const modelFieldTree = computed<ModelFieldNode[]>(() => {
  if (!dataModel?.value) return [];
  return toModelTree(dataModel.value, modelBindingRule.value, false);
});

/** 选中组件绑定的模型字段节点（引用属性节点据此显示只读配置提示） */
const selectedModelField = computed(() => {
  const id = componentModelFieldId.value;
  return id && dataModel?.value ? findModelNodeById(dataModel.value, id) : null;
});

/** 递归查找组件的父级组件（即 children 中包含指定 id 的组件） */
function findParentComponent(id: string, components?: ComponentSchema[]): ComponentSchema | null {
  const list = components ?? designerStore.pageSchema.components;
  for (const comp of list) {
    if (comp.children?.some(child => child.id === id)) {
      return comp;
    }
    if (comp.children?.length) {
      const found = findParentComponent(id, comp.children);
      if (found) return found;
    }
  }
  return null;
}

/** 当前选中组件是否位于表单容器内（labelWidth / size 由表单容器统一控制） */
const isInsideFormContainer = computed(() => {
  if (!selectedComponent.value) return false;
  const parent = findParentComponent(selectedComponent.value.id);
  return parent?.type === "form";
});

/** 当前选中组件是否位于循环容器内（宫格项的图标/文字字段绑定仅在循环容器内可用） */
const isInsideLoopContainer = computed(() => {
  if (!selectedComponent.value) return false;
  const parent = findParentComponent(selectedComponent.value.id);
  return parent?.type === "loopContainer";
});

/**
 * 字典字段锁定态：绑定的 CODE 字段带字典、当前组件消费数据来源配置、字典形态匹配时返回字段字典 id。
 * 命中后数据来源固定为 dict、dictId 跟随字段，不允许手动改（换值域请到数据模型改字段字典）。
 */
const dictFieldLock = computed<string | null>(() => {
  const mf = selectedModelField.value;
  if (!mf || mf.type !== "CODE" || !mf.dictId) return null;
  // 用组件注册表的原始配置判断，避免与 propConfigs（本计算属性的消费方）形成循环依赖
  const rawConfigs = selectedComponent.value
    ? (componentRegistry.get(selectedComponent.value.type, designerStore.designerPlatform)?.propConfigs ?? [])
    : [];
  if (!rawConfigs.some(config => config.name === "optionsDataSource")) return null;
  const shape = rawConfigs.find(config => config.name === "dictId")?.dictShape;
  if (shape) {
    const meta = dictMeta(mf.dictId);
    // 元数据加载中/失败不锁定，加载完成后 reactive 自动切换；形态不匹配由提示引导换控件或改字段字典
    if (!meta || !dictShapeMatches(shape, meta.tree)) return null;
  }
  return mf.dictId;
});

// 当前组件的 propConfigs（按平台过滤）
const propConfigs = computed<PropConfigItem[]>(() => {
  if (!selectedComponent.value) return [];
  const config = componentRegistry.get(selectedComponent.value.type, designerStore.designerPlatform);
  let configs = config?.propConfigs ?? [];
  // 当组件位于表单容器内时，隐藏 labelWidth 和 size 属性（由表单容器统一控制）
  if (isInsideFormContainer.value) {
    configs = configs.filter(c => c.name !== "labelWidth" && c.name !== "size");
  }
  // 宫格项的图标/文字字段绑定仅在循环容器内可用（循环容器外无行数据可读），非循环容器内隐藏
  if (selectedComponent.value.type === "gridItem" && !isInsideLoopContainer.value) {
    configs = configs.filter(c => c.name !== "iconField" && c.name !== "textField");
  }
  // 按设计器平台参数过滤属性：
  // - designerPlatform === "all": 只显示无 platform 字段的通用属性
  // - designerPlatform === "pc": 显示通用 + platform 包含 "pc" 的属性
  // - designerPlatform === "mobile": 显示通用 + platform 包含 "mobile" 的属性
  const platform = designerStore.designerPlatform;
  if (platform === "all") {
    configs = configs.filter(c => !c.platform);
  } else {
    configs = configs.filter(c => !c.platform || c.platform.includes(platform));
  }
  // 字典字段锁定：数据来源与字典两项置灰（浅拷贝，避免污染组件注册表里的共享配置）
  if (dictFieldLock.value) {
    configs = configs.map(c =>
      c.name === "optionsDataSource" || c.name === "dictId" ? { ...c, disabled: true } : c
    );
  }
  return configs;
});

// 属性校验错误信息（key 为属性名，value 为错误信息）
const propErrors = computed<Record<string, string>>(() => {
  const errors: Record<string, string> = {};
  for (const config of propConfigs.value) {
    if (config.validate) {
      const err = config.validate(componentProps.value[config.name], componentProps.value);
      if (err) errors[config.name] = err;
    }
  }
  return errors;
});

// 当前组件的 props（对于未设置的属性，自动回退到 propConfig 的 defaultValue）
const componentProps = computed<Record<string, any>>(() => {
  const props = selectedComponent.value?.props ?? {};
  const configs = propConfigs.value;
  const result: Record<string, any> = { ...props };
  for (const config of configs) {
    if (result[config.name] === undefined && config.defaultValue !== undefined) {
      result[config.name] = config.defaultValue;
    }
  }
  // 字典锁定态直接回显字段字典，避免存量快照旧值造成“已锁定但显示旧字典”
  const lock = dictFieldLock.value;
  if (lock) {
    result.optionsDataSource = "dict";
    result.dictId = lock;
  }
  return result;
});

/** 当前组件是否支持数据字典选项来源（propConfigs 中含数据来源配置的选项类组件） */
const supportsDictSource = computed(() => propConfigs.value.some(c => c.name === "optionsDataSource"));

/** 当前组件要求的字典形态（dictId 配置项声明，未声明表示不限制） */
const selectedDictShape = computed(() => propConfigs.value.find(c => c.name === "dictId")?.dictShape);

/** 字典字段绑定引导：绑定字段为字典类型但组件无法消费/字典形态不匹配/未使用数据字典数据源时提示 */
const dictFieldTip = computed(() => {
  if (dictFieldLock.value) {
    //锁定的字典本身被停用时优先提示停用，否则用户会困惑为何没有选项
    if (dictMeta(dictFieldLock.value)?.enable === false) return "字段字典已停用，请到数据模型修改字段字典";
    return "数据来源已锁定为字段字典，如需更换请到数据模型修改字段字典";
  }
  const mf = selectedModelField.value;
  if (!mf || mf.type !== "CODE" || !mf.dictId) return "";
  if (!supportsDictSource.value) {
    return "该字段为数据字典类型，当前组件无法展示字典项名称，建议改用选择框等组件";
  }
  const shape = selectedDictShape.value;
  if (shape) {
    const meta = dictMeta(mf.dictId);
    // 加载中（undefined）不提示，避免闪烁；null=加载失败
    if (meta === undefined) return "";
    if (meta === null) {
      return "数据字典信息加载失败，无法确认字典形态，请检查网络后重新选择字段";
    }
    if (!dictShapeMatches(shape, meta.tree)) {
      return shape === "tree"
        ? "该字段绑定的数据字典为平面字典，当前组件仅支持树形字典"
        : "该字段绑定的数据字典为树形字典，当前组件仅支持平面字典";
    }
  }
  if (componentProps.value.optionsDataSource !== "dict") {
    return "该字段已配置数据字典，请在「数据来源」中选择「数据字典」以展示字典项名称";
  }
  return "";
});

// 监听选中组件变化，加载基础信息
watch(
  () => designerStore.selectedComponentId,
  () => {
    if (selectedComponent.value) {
      componentLabel.value = selectedComponent.value.label ?? "";
      componentField.value = selectedComponent.value.field ?? "";
      // 同步字段来源模式
      componentModelFieldId.value = selectedComponent.value.modelFieldId;
      fieldSource.value = selectedComponent.value.modelFieldId ? "model" : "custom";
    }
  },
  { immediate: true }
);

/** 组件材料默认标签（拖入画布时的初始标签，如「输入框」） */
function defaultComponentLabel(type: string): string {
  const definition = componentRegistry.get(type, designerStore.designerPlatform);
  return (definition?.defaultSchema.label ?? definition?.label ?? "").trim();
}

/**
 * 标签是否仍为自动（跟随字段中文名）：
 * labelAuto 显式标记优先；存量数据未标记时，仅当标签为空或等于组件材料默认名称才视为自动，
 * 避免覆盖用户已手改的标签
 */
function isLabelAuto(component: ComponentSchema): boolean {
  if (component.labelAuto !== undefined) {
    return component.labelAuto !== false;
  }
  const current = (component.label ?? "").trim();
  return !current || current === defaultComponentLabel(component.type);
}

/** 更新标签名：手改后不再自动跟随，清空则恢复跟随 */
function onLabelChange(val: string) {
  if (!selectedComponent.value) return;
  designerStore.updateComponentInfo(selectedComponent.value.id, {
    label: val,
    labelAuto: !(val ?? "").trim()
  });
}

/** 更新字段名 */
function onFieldChange(val: string) {
  if (!selectedComponent.value) return;
  designerStore.updateComponentInfo(selectedComponent.value.id, { field: val });
}

/** 字段来源切换 */
function onFieldSourceChange(val: string | number | boolean | undefined) {
  if (!selectedComponent.value) return;
  if (val === "custom") {
    // 切回自定义：清除模型绑定，field 保留当前值可编辑
    componentModelFieldId.value = undefined;
    designerStore.updateComponentInfo(selectedComponent.value.id, { modelFieldId: undefined });
  }
}

/** 从数据模型选择字段 */
async function onModelFieldSelect(fieldId: string | undefined) {
  const component = selectedComponent.value;
  if (!component) return;
  const componentId = component.id;
  componentModelFieldId.value = fieldId;
  if (fieldId && dataModel?.value) {
    const modelField = findModelNodeById(dataModel.value, fieldId);
    if (modelField) {
      // 先写字段绑定保持交互即时性
      const info: Partial<ComponentSchema> = {
        field: modelField.fieldKey,
        modelFieldId: fieldId
      };
      // 标签自动跟随字段中文名：用户手改过（labelAuto=false）则保留自己的标签
      const autoLabel = (modelField.label || modelField.fieldKey || "").trim();
      if (autoLabel && isLabelAuto(component)) {
        info.label = autoLabel;
        info.labelAuto = true;
        componentLabel.value = autoLabel;
      }
      designerStore.updateComponentInfo(componentId, info);
      // 字典字段自动快照数据源配置：运行时渲染不再持有数据模型，dictId 必须设计态写入
      if (modelField.type !== "CODE" || !modelField.dictId || !supportsDictSource.value) return;
      const shape = selectedDictShape.value;
      if (shape) {
        // 组件限定了字典形态：先加载元数据校验，不匹配/失败均不写入，由提示引导用户
        const meta = await loadDictMeta(modelField.dictId);
        // await 期间切换了组件或字段则放弃写入，避免串写
        if (selectedComponent.value?.id !== componentId || componentModelFieldId.value !== fieldId) return;
        if (!meta || !dictShapeMatches(shape, meta.tree)) return;
      }
      if (selectedComponent.value?.id !== componentId) return;
      // 合并最新 props 写入，避免覆盖 await 期间的其他属性改动
      designerStore.updateComponentProps(componentId, {
        optionsDataSource: "dict",
        dictId: modelField.dictId
      });
      return;
    }
  }
  // 清空选择
  designerStore.updateComponentInfo(componentId, {
    field: "",
    modelFieldId: undefined
  });
}

/** 获取属性值（hidden 为 schema 级字段，与大纲隐藏状态共用同一字段，保持双向同步） */
function getPropValue(name: string): any {
  if (name === "hidden") {
    return selectedComponent.value?.hidden ?? false;
  }
  return componentProps.value[name];
}

/** 解析 select 选项（支持函数动态生成，按设计器平台过滤带 platform 的选项） */
function resolveOptions(
  config: PropConfigItem
): Array<{ label: string; value: any; platform?: Array<PlatformType>; disabled?: boolean }> {
  let options: Array<{ label: string; value: any; platform?: Array<PlatformType>; disabled?: boolean }>;
  if (typeof config.options === "function") {
    options = config.options(componentProps.value);
  } else {
    options = config.options ?? [];
  }
  // 按设计器平台过滤选项（规则与属性过滤一致）：
  // - "all": 只显示无 platform 的通用选项
  // - "pc"/"mobile": 显示通用 + platform 包含对应平台的选项
  const platform = designerStore.designerPlatform;
  if (platform === "all") {
    return options.filter(o => !o.platform);
  }
  return options.filter(o => !o.platform || o.platform.includes(platform));
}

/** checkbox 属性中被禁用的选项值集合（按属性名缓存，避免每个复选框重复计算） */
const disabledOptionValues = computed<Record<string, any[]>>(() => {
  const map: Record<string, any[]> = {};
  for (const config of propConfigs.value) {
    if (config.type === "checkbox" && config.options) {
      const disabled = resolveOptions(config)
        .filter(o => o.disabled)
        .map(o => o.value);
      if (disabled.length) map[config.name] = disabled;
    }
  }
  return map;
});

// 选项级禁用的通用联动：checkbox 属性的已选值变为禁用时自动剔除（如表格关闭“显示查询栏”后剔除工具按钮中的“搜索”）
watch(
  () => [componentProps.value, disabledOptionValues.value] as const,
  ([props, disabledMap]) => {
    if (!selectedComponent.value) return;
    const patches: Record<string, any> = {};
    for (const [name, disabled] of Object.entries(disabledMap)) {
      const selected = props[name];
      if (Array.isArray(selected) && disabled.some(v => selected.includes(v))) {
        patches[name] = selected.filter(v => !disabled.includes(v));
      }
    }
    if (Object.keys(patches).length) {
      designerStore.updateComponentProps(selectedComponent.value.id, patches);
    }
  },
  { deep: true }
);

/** 更新组件属性 */
function onPropChange(name: string, value: any) {
  if (!selectedComponent.value) return;
  // hidden 与大纲隐藏功能共用 schema.hidden 字段，确保属性面板与大纲双向同步
  if (name === "hidden") {
    designerStore.setHidden(selectedComponent.value.id, value);
    return;
  }
  // 关闭多选列时联动关闭删除/复制按钮
  if (name === "showSelectionColumn" && value === false) {
    designerStore.updateComponentProps(selectedComponent.value.id, {
      showSelectionColumn: false,
      showDeleteButton: false,
      showCopyButton: false
    });
    return;
  }
  // 关闭“显示查询栏”时联动剔除工具按钮中无效的“搜索”选项（查询栏不显示时勾选搜索无意义）
  if (name === "showSearch" && value === false) {
    const tb = componentProps.value.toolButton;
    if (Array.isArray(tb) && tb.includes("search")) {
      designerStore.updateComponentProps(selectedComponent.value.id, {
        showSearch: false,
        toolButton: tb.filter((v: any) => v !== "search")
      });
      return;
    }
  }
  designerStore.updateComponentProps(selectedComponent.value.id, { [name]: value });
}

</script>

<style scoped lang="scss">
:deep(.el-form-item--label-top .el-form-item__label) {
  font-size: 14px !important;
  margin-bottom: 0;
}
:deep(.el-form-item) {
  margin-bottom: 5px !important;
}
// 校验错误为绝对定位在表单项底部（约14px高），5px 间距放不下会压到下一项标签，错误态需放大间距
:deep(.el-form-item.is-error) {
  margin-bottom: 20px !important;
}
.attribute-panel {
  padding-right: 5px;
  .section {
    margin-bottom: 16px;

    .section-title {
      margin-top: 5px;
      font-size: 14px;
      font-weight: bold;
      color: #606266;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f0f0f0;
    }

    .field-config {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 6px;

      .field-source-toggle {
        :deep(.el-radio-button__inner) {
          padding: 4px 12px;
          font-size: 12px;
        }
      }
    }

    .template-outdated-alert {
      margin-top: 4px;

      :deep(.el-alert__title) {
        font-size: 12px;
      }

      .el-button {
        margin-top: 6px;
      }
    }

    .ref-attr-alert {
      margin-top: 2px;

      :deep(.el-alert__title) {
        font-size: 12px;
      }
    }

    .model-binding-tip {
      margin-top: 2px;

      :deep(.el-alert__title) {
        font-size: 12px;
      }
    }
  }

  :deep(.el-form-item) {
    margin-bottom: 12px;

    .el-form-item__label {
      font-size: 12px;
      color: #606266;
      padding-bottom: 4px;
    }
  }

  :deep(.el-input-number) {
    width: 100%;
  }

  :deep(.el-slider) {
    padding: 0 8px;
  }

  .prop-input-wrapper {
    width: 100%;

    .prop-error {
      margin-top: 4px;
      font-size: 12px;
      color: var(--el-color-danger);
      line-height: 1.4;
    }
  }

  .json-prop-wrapper {
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: flex-start;

    .code-preview {
      width: 100%;
      background: #f5f7fa;
      border: 1px solid #ebeef5;
      border-radius: 4px;
      padding: 6px 8px;
      margin-bottom: 2px;
      max-height: 60px;
      overflow: hidden;

      .code-preview-text {
        font-family: monospace;
        font-size: 11px;
        color: #606266;
        line-height: 1.4;
        margin: 0;
        white-space: pre-wrap;
        word-break: break-all;
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
      }
    }
  }

  .y-axis-limit-wrapper {
    width: 100%;

    .func-edit-trigger {
      .code-preview {
        background: #f5f7fa;
        border: 1px solid #ebeef5;
        border-radius: 4px;
        padding: 6px 8px;
        margin-bottom: 6px;
        max-height: 60px;
        overflow: hidden;

        .code-preview-text {
          font-family: monospace;
          font-size: 11px;
          color: #606266;
          line-height: 1.4;
          margin: 0;
          white-space: pre-wrap;
          word-break: break-all;
          overflow: hidden;
          text-overflow: ellipsis;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          line-clamp: 2;
          -webkit-box-orient: vertical;
        }
      }
    }
  }

  .code-prop-wrapper {
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: flex-start;

    .code-preview {
      width: 100%;
      background: #f5f7fa;
      border: 1px solid #ebeef5;
      border-radius: 4px;
      padding: 6px 8px;
      margin-bottom: 2px;
      max-height: 60px;
      overflow: hidden;

      .code-preview-text {
        font-family: monospace;
        font-size: 11px;
        color: #606266;
        line-height: 1.4;
        margin: 0;
        white-space: pre-wrap;
        word-break: break-all;
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
      }
    }
  }

  .column-config-editor {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;

    .column-config-item {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border: 1px solid #ebeef5;
      border-radius: 4px;
      background: #fafafa;

      .column-config-fields {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 4px;

        .search-config-row {
          display: flex;
          gap: 4px;

          > .el-select,
          > .el-input {
            flex: 1;
            min-width: 0;
          }
        }
      }

      .column-config-actions {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        flex-shrink: 0;

        .el-button {
          width: 28px;
          height: 28px;
          margin: 0;
        }
      }
    }
  }

  .tabbar-items-editor {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;

    .tabbar-item-entry {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border: 1px solid #ebeef5;
      border-radius: 4px;
      background: #fafafa;

      .tabbar-item-fields {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .tabbar-item-actions {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        flex-shrink: 0;

        .el-button {
          width: 28px;
          height: 28px;
          margin: 0;
        }
      }
    }
  }

  .toolbar-buttons-editor {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;

    .toolbar-button-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 6px 8px;
      border: 1px solid #ebeef5;
      border-radius: 4px;
      background: #fafafa;

      .toolbar-button-code-row {
        display: flex;
        gap: 6px;

        .el-button {
          flex: 1;
          margin: 0;
        }
      }

      .toolbar-button-main {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .toolbar-button-fields {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .toolbar-button-actions {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        flex-shrink: 0;

        .el-button {
          width: 28px;
          height: 28px;
          margin: 0;
        }
      }
    }
  }

  .list-items-editor {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;

    .list-item-entry {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border: 1px solid #ebeef5;
      border-radius: 4px;
      background: #fafafa;

      .list-item-actions {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        flex-shrink: 0;

        .el-button {
          width: 28px;
          height: 28px;
          margin: 0;
        }
      }
    }
  }

  .list-item-fields {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .list-item-inline-field {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;

    .list-item-field-label {
      font-size: 12px;
      color: #909399;
    }
  }

  .string-list-editor {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;

    .string-list-row {
      display: flex;
      align-items: center;
      gap: 4px;

      > :first-child {
        flex: 1;
        min-width: 0;
      }
    }

    .string-list-actions {
      display: flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;

      .el-button {
        width: 24px;
        height: 24px;
        margin: 0;
      }
    }
  }

  .object-fields-editor {
    width: 100%;
    padding: 6px 8px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    background: #fafafa;
    display: flex;
  }

  .style-object-editor {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;

    .style-object-row {
      display: flex;
      align-items: center;
      gap: 4px;

      .el-input {
        flex: 1;
        min-width: 0;
      }

      .el-button {
        width: 24px;
        height: 24px;
        margin: 0;
        flex-shrink: 0;
      }
    }
  }
}
</style>
