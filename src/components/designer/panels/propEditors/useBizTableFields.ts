/**
 * bizTable 两个属性编辑控件（BizColumnsPropEditor / BizSearchFieldsPropEditor）共享 composable
 *
 * 自 AttributePanel.vue 迁移（模块注释块 L1503-1586）：
 * - 字段元数据 watch（L1566-1586）：原为面板级单实例 watch（bizColumnModelFields / bizRefAttrFields 赋值 + 默认值填充），
 *   新架构下两个控件各自实例化，统一收敛到本 composable；
 * - 通过模块级缓存 Map<businessId, 字段元数据> + 进行中 Promise 去重，保证同一 businessId 并发只发一次请求；
 * - 每个控件实例持有独立字段 ref，从共享缓存取数（赋值照抄原实现：无 componentId 守卫）；
 * - 默认值写入沿用原逻辑（仅 fillDefaults=true 的调用方执行）：读取选中组件实时 props 判断「=== undefined」，先完成初始化的实例写入
 *   （columns/searchFields 均未声明 defaultValue，直读 props 与原 componentProps 口径等价），
 *   后完成者看到已定义即跳过，无需额外的实例标记；移动端 bizTable 与 PC 同 type，不入默认值以免串写；
 * - 保留 componentId 快照守卫（原 L1573/1578/1581），防止请求期间切换组件后误写列配置；
 * - 与原来唯一语义差异：同一 businessId 再次进入不再重复发起请求（原每次选中都会重拉，多实例化必须的收敛）。
 */

import { computed, ref, watch } from "vue";
import { bizDataApi } from "@/api/modules/system/bizData";
import { excludeReadTimeCalcFields, isReadTimeCalcField } from "@/utils/bizCalcConfig";
import { useDesigner } from "../../hooks/useDesigner";

/** 内置字段：所有业务表固有列 + 流程伪字段（page 接口回填），可作为业务列表列/查询字段 */
export const BIZ_BUILTIN_FIELDS = [
  { label: "记录ID", value: "id" },
  { label: "创建时间", value: "create_time" },
  { label: "创建人", value: "createByName" },
  { label: "更新时间", value: "update_time" },
  { label: "更新人", value: "updateByName" },
  { label: "流程状态", value: "flowState" },
  { label: "当前节点", value: "flowCurrentNodeNames" }
];

/** 不可筛选的伪字段：page 接口回填，不在后端筛选白名单（关联字段候选要剔除） */
export const UNFILTERABLE_BUILTIN_KEYS = new Set(["createByName", "updateByName", "flowState", "flowCurrentNodeNames"]);

/** 默认列填充可见字段类型（与渲染端 LIST_VISIBLE_TYPES 一致） */
const BIZ_DEFAULT_COLUMN_TYPES = new Set(["TEXT", "CODE", "BILL_NO", "INTEGER", "DECIMAL", "DATE", "TIME", "DATETIME", "BOOLEAN", "ID", "ARRAY_1000"]);

/** 默认列：模型全部非内置可见字段，隐藏字段与读时计算字段不参与（选业务后一次性写入列配置） */
function buildDefaultBizColumns(fields: BizDataModelField[]): Array<{ label: string; field: string }> {
  return excludeReadTimeCalcFields(fields)
    .filter(f => !f.builtIn && !f.hidden && BIZ_DEFAULT_COLUMN_TYPES.has(f.type))
    .map(f => ({ label: f.name, field: f.fieldKey }));
}

/** 查询控件默认映射（与渲染端 buildSearchConfig 一致；ID/数组类型 留空走字段推导；CODE 绑字典时默认下拉以自动取字典枚举） */
function defaultSearchElByType(type: string, dictId?: string): string {
  switch (type) {
    case "TEXT":
    case "BILL_NO":
      return "input";
    case "CODE":
      return dictId ? "select" : "input";
    case "INTEGER":
    case "DECIMAL":
      return "input-number";
    case "DATE":
    case "DATETIME":
      return "date-picker";
    case "BOOLEAN":
      return "select";
    default:
      return "";
  }
}

/** 默认查询字段：与默认列同字段集同步生成（隐藏字段、读时计算字段同样排除），属性面板与预览查询项保持一致（可逐项调整控件/算子/选项来源） */
function buildDefaultBizSearchFields(fields: BizDataModelField[]): BizSearchFieldConfig[] {
  return excludeReadTimeCalcFields(fields)
    .filter(f => !f.builtIn && !f.hidden && BIZ_DEFAULT_COLUMN_TYPES.has(f.type))
    .map(f => ({
      field: f.fieldKey,
      label: f.name,
      fieldType: f.type,
      dictId: f.dictId,
      el: defaultSearchElByType(f.type, f.dictId),
      options: "",
      optionsMode: f.type === "CODE" && f.dictId ? "dict" : "static"
    }));
}

/** 字段元数据（getStartForm 返回的主表模型字段 + 引用属性字段） */
export interface BizTableFields {
  fields: BizDataModelField[];
  refAttrFields: BizDataModelField[];
}

/** 模块级字段元数据缓存：同一 businessId 只请求一次，多控件实例共享（原每次选中都会重拉，此为多实例化必须的收敛） */
const fieldsCache = new Map<string, BizTableFields>();

/** 进行中的请求（并发去重）：同一 businessId 并发只发一次请求；请求结束即释放占位（失败未写缓存，后续可重试） */
const inflightRequests = new Map<string, Promise<BizTableFields | null>>();

/**
 * 加载业务发起表单字段元数据（模块级缓存 + 并发去重）
 * 失败时返回 null 且不写缓存（后续再次进入同一 businessId 会重试），由调用方跳过字段赋值与默认值写入
 */
export function loadBizTableFields(businessId: string): Promise<BizTableFields | null> {
  const cached = fieldsCache.get(businessId);
  if (cached) return Promise.resolve(cached);
  const inflight = inflightRequests.get(businessId);
  if (inflight) return inflight;
  const request = bizDataApi()
    .getStartForm({ businessId })
    .then(({ data }) => {
      const result: BizTableFields = { fields: data?.fields ?? [], refAttrFields: data?.refAttrFields ?? [] };
      fieldsCache.set(businessId, result);
      return result;
    })
    .catch(error => {
      // 请求失败：不写缓存（后续进入同一 businessId 可重试；原实现每次选中都重新请求，失败表现为未捕获的 Promise 拒绝）
      console.warn("[Designer] 获取业务发起表单字段失败：", businessId, error);
      return null;
    })
    .finally(() => {
      inflightRequests.delete(businessId);
    });
  inflightRequests.set(businessId, request);
  return request;
}

/**
 * bizTable 字段元数据共享逻辑
 * 每个控件实例各自调用：watch 清空本地 ref → 从共享缓存取数（并发去重）
 * @param options.fillDefaults 是否在列/查询字段未初始化时写入默认值。
 *   仅 PC 列配置/查询字段控件传 true；移动端 bizTable 与 PC 同 type，统一写入会串写脏 props，故默认 false
 */
export function useBizTableFields(options: { fillDefaults?: boolean } = {}) {
  const { fillDefaults = false } = options;
  const designerStore = useDesigner();

  /** 业务列表选中态（原面板级 computed isBizTableSelected 的等价承接：selectedComponent.type === "bizTable"） */
  const isBizTableSelected = computed(() => designerStore.selectedComponent?.type === "bizTable");

  /** 主表模型字段（随选中业务列表组件的 businessId 联动，供列字段下拉选择） */
  const bizColumnModelFields = ref<BizDataModelField[]>([]);

  /** 引用属性字段（getStartForm 返回的合成键条目，供列字段下拉「引用属性」分组；查询字段下拉不含——合成键不在后端查询白名单） */
  const bizRefAttrFields = ref<BizDataModelField[]>([]);

  /**
   * 列/查询字段下拉的可选字段：剔除读时计算（C3）字段。
   * C3 不落库，不能参与过滤、排序与导出；原始 bizColumnModelFields 仍保留全量，供旧配置回显字段名。
   */
  const selectableColumnFields = computed(() => excludeReadTimeCalcFields(bizColumnModelFields.value));
  /** 读时计算字段键集合（旧配置回显时补禁用项，提示不静默丢失） */
  const readTimeFieldKeys = computed(
    () => new Set(bizColumnModelFields.value.filter(f => isReadTimeCalcField(f)).map(f => f.fieldKey))
  );

  watch(
    () => [isBizTableSelected.value, designerStore.selectedComponent?.props?.businessId] as const,
    async ([selected, businessId]) => {
      bizColumnModelFields.value = [];
      bizRefAttrFields.value = [];
      if (!selected || !businessId) return;
      // 记录选中组件，防止请求期间切换组件后误写列配置
      const componentId = designerStore.selectedComponent?.id;
      const result = await loadBizTableFields(businessId);
      if (!result) return;
      bizColumnModelFields.value = result.fields;
      bizRefAttrFields.value = result.refAttrFields;
      if (!fillDefaults) return;
      // 列/查询字段配置未初始化时同步填充默认值；用户清空或删改后不再自动恢复
      // 守卫读取选中组件实时 props（等价原 componentProps 实时计算口径；columns/searchFields 未声明 defaultValue 故直读等价）：
      // 两个控件实例都会执行本 watch，实时值保证先完成者写入、后完成者看到已定义跳过，默认值不会被重复写入
      // （target && 与原 onPropChange 内部的 !selectedComponent 空值早退等价）
      const target = designerStore.selectedComponent;
      if (target && target.id === componentId && target.props?.columns === undefined) {
        designerStore.updateComponentProps(target.id, { columns: buildDefaultBizColumns(bizColumnModelFields.value) });
      }
      if (target && target.id === componentId && target.props?.searchFields === undefined) {
        designerStore.updateComponentProps(target.id, { searchFields: buildDefaultBizSearchFields(bizColumnModelFields.value) });
      }
    },
    { immediate: true }
  );

  /** 字段显示名：内置字段取中文名，模型字段取字段名，引用属性取「主字段名/引用字段名」，其余原样返回 */
  function bizFieldLabel(fieldValue: string): string {
    const builtin = BIZ_BUILTIN_FIELDS.find(f => f.value === fieldValue);
    if (builtin) return builtin.label;
    const model = bizColumnModelFields.value.find(f => f.fieldKey === fieldValue);
    if (model) return model.name;
    const refAttr = bizRefAttrFields.value.find(f => f.fieldKey === fieldValue);
    return refAttr?.name ?? fieldValue;
  }

  /** 查询字段生效控件是否下拉（决定是否显示下拉选项输入框）：显式控件优先，否则按字段推导 */
  function isSelectSearchControl(item: any): boolean {
    if (item.el) return item.el === "select";
    if (item.field === "flowState") return true;
    const mf = bizColumnModelFields.value.find(f => f.fieldKey === item.field);
    return mf?.type === "BOOLEAN";
  }

  return { bizColumnModelFields, bizRefAttrFields, selectableColumnFields, readTimeFieldKeys, bizFieldLabel, isSelectSearchControl };
}
