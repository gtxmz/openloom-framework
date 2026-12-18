<template>
  <!-- biz-view-select 视图选择器（随业务联动，绑定 {code, version}；供业务组件配置详情视图） -->
  <div class="view-ref-config">
    <el-select
      :model-value="detailViewId"
      clearable
      filterable
      :placeholder="allProps.businessId ? '请选择视图' : '请先选择业务'"
      :disabled="!allProps.businessId"
      style="width: 100%"
      @change="onDetailViewChange"
    >
      <el-option v-for="view in bizViewOptions" :key="view.id" :label="view.name" :value="view.id" />
    </el-select>
    <el-select
      v-if="detailViewId"
      :model-value="detailViewVersion"
      placeholder="版本"
      style="width: 100%; margin-top: 8px"
      @change="onDetailViewVersionChange"
    >
      <el-option
        v-for="ver in detailViewVersions"
        :key="ver.version"
        :label="ver.latest ? `最新 v${ver.version}` : `v${ver.version}`"
        :value="ver.version"
      />
    </el-select>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "biz-view-select" 分支（模板 L348-377 + 脚本 L1393-1501）
// 控件实例与单个 config 绑定：回显取值读 modelValue（等价原 componentProps[config.name]，仅在 syncDetailView/watch 内读取），
// 写值由原 onPropChange("detailView", ...) 改为 emit("update:modelValue")，由 AttributePanel 收口；
// isBizTableSelected 原为面板级 computed，控件内自取（useDesigner 的 selectedComponent.type 判定）
// 三重时序防重逻辑逐行保留：bizViewsLoadKey（维度键短路，防重复加载视图列表）、
// loadedViewVersionsFor（记录已加载版本清单的视图ID，防回显 watch 反复触发重复请求）、syncDetailView（列表异步到达后按 code 反查回显）
import { computed, ref, watch } from "vue";
import { bizDesignApi } from "@/api/modules/system/bizDesign";
import { filterViewOptionsByPlatform } from "../../utils/viewPlatform";
import { useDesigner } from "../../hooks/useDesigner";
import type { ViewOption } from "@/components/WorkflowEditor/types";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "BizViewSelectPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 设计器上下文（业务表格选中态判定 + 平台过滤）
const designerStore = useDesigner();

/** 业务表格选中态（原面板级 computed isBizTableSelected 的控件内等价承接） */
const isBizTableSelected = computed(() => designerStore.selectedComponent?.type === "bizTable");

// ==================== biz-view-select 详情视图选择器（业务组件属性，绑定 {code, version}） ====================

/** 业务视图列表（随选中组件 businessId 联动加载） */
const allBizViews = ref<ViewOption[]>([]);

/** 平台过滤后的视图选项（PC 物料只列PC/双平台视图，移动物料只列移动端/双平台视图） */
const bizViewOptions = computed(() => filterViewOptionsByPlatform(allBizViews.value, designerStore.designerPlatform));

/** 详情视图回显状态：视图ID + 版本号（未选中为0；落库格式 {code, version}） */
const detailViewId = ref("");
const detailViewVersion = ref(0);
const detailViewVersions = ref<{ version: number; latest: boolean }[]>([]);
/** 已加载版本清单的视图ID（避免回显 watch 反复触发重复请求） */
let loadedViewVersionsFor = "";

/** 加载选中视图的版本清单（合并主表最新版本号，最新在前） */
const loadDetailViewVersions = async (viewId: string) => {
  loadedViewVersionsFor = viewId;
  const view = allBizViews.value.find(v => v.id === viewId);
  if (!view) {
    detailViewVersions.value = [];
    return;
  }
  // 版本清单接口已分页化：版本号下拉需完整清单，取单页大值拿全部版本
  const list = (await bizDesignApi()
    .getViewVersions({ viewId, pageNum: 1, pageSize: 1000 })
    .then(res => res.data?.list ?? [])) as { version: number }[];
  const versions = list.map(v => v.version);
  if (!versions.includes(view.version)) {
    versions.unshift(view.version);
  }
  versions.sort((a, b) => b - a);
  detailViewVersions.value = versions.map(v => ({ version: v, latest: v === view.version }));
};

/** 回显详情视图（{code, version} → 视图ID + 版本；已配版本不在清单时回落最新版本） */
const syncDetailView = () => {
  const refValue = props.modelValue as { code?: string; version?: number } | undefined;
  const view = refValue?.code ? allBizViews.value.find(v => v.code === refValue.code) : undefined;
  detailViewId.value = view?.id ?? "";
  if (!view) {
    detailViewVersion.value = 0;
    detailViewVersions.value = [];
    return;
  }
  const pickVersion = () => {
    const wanted = refValue?.version ?? 0;
    detailViewVersion.value = wanted > 0 && detailViewVersions.value.some(v => v.version === wanted) ? wanted : view.version;
  };
  // 清单可能被列表重载流程清空，非空才视为已加载，否则重新拉取
  if (loadedViewVersionsFor === view.id && detailViewVersions.value.length > 0) {
    pickVersion();
    return;
  }
  loadDetailViewVersions(view.id).then(pickVersion);
};

// 视图列表加载（随业务/设计器平台变化重载；数组 getter 在任何属性变更时都会重跑，
// 用维度键短路保证仅选中态/业务/平台实际变化时才清空重载）
let bizViewsLoadKey = "";
watch(
  () => [isBizTableSelected.value, props.allProps.businessId, designerStore.designerPlatform] as const,
  async ([selected, businessId, platform]) => {
    const key = `${selected ? 1 : 0}|${businessId ?? ""}|${platform ?? ""}`;
    if (bizViewsLoadKey === key) return;
    bizViewsLoadKey = key;
    allBizViews.value = [];
    if (!selected || !businessId) return;
    const { data } = await bizDesignApi().getViewList(businessId);
    allBizViews.value = (data ?? []) as ViewOption[];
  },
  { immediate: true }
);

// 视图列表/已配详情视图变化后重新回显（列表异步到达后才能按 code 反查）
watch([() => allBizViews.value, () => props.modelValue], syncDetailView, { immediate: true });

/** 视图切换（清空则删除配置，选中则取最新版本落库） */
async function onDetailViewChange(viewId: string) {
  if (!viewId) {
    detailViewVersion.value = 0;
    detailViewVersions.value = [];
    emit("update:modelValue", undefined);
    return;
  }
  const view = allBizViews.value.find(v => v.id === viewId);
  if (!view) return;
  await loadDetailViewVersions(viewId);
  detailViewVersion.value = view.version;
  emit("update:modelValue", { code: view.code, version: detailViewVersion.value });
}

/** 版本切换（落库所选版本） */
function onDetailViewVersionChange(version: number) {
  const view = allBizViews.value.find(v => v.id === detailViewId.value);
  if (!view) return;
  detailViewVersion.value = version;
  emit("update:modelValue", { code: view.code, version });
}
</script>
