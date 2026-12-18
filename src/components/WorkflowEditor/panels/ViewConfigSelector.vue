<template>
  <div class="view-config-selector">
    <!-- 视图配置（视图 + 版本两级选择，绑定保存为 {code, version}） -->
    <el-form-item label="PC视图" required>
      <div class="view-config">
        <el-select v-model="pcViewId" placeholder="选择PC端视图" clearable style="flex: 1" @change="onViewChange('pc')">
          <el-option
            v-for="view in viewList"
            :key="view.id"
            :label="view.name"
            :value="view.id"
            :disabled="isPcView(view.type) ? false : true"
          >
            <div class="view-option">
              <span class="view-option-name">{{ view.name }}</span>
              <el-tag size="small" :type="viewTagMap[view.type].tag">{{ viewTagMap[view.type].label }}</el-tag>
            </div>
          </el-option>
        </el-select>
        <el-select v-if="pcViewId" v-model="pcVersion" placeholder="版本" style="width: 130px" @change="notifyChange">
          <el-option
            v-for="ver in pcVersions"
            :key="ver.version"
            :label="ver.latest ? `最新 v${ver.version}` : `v${ver.version}`"
            :value="ver.version"
          />
        </el-select>
      </div>
    </el-form-item>
    <el-form-item label="移动视图" :required="mobileRequired">
      <div class="view-config">
        <el-select
          v-model="mobileViewId"
          placeholder="选择移动端视图"
          clearable
          style="flex: 1"
          @change="onViewChange('mobile')"
        >
          <el-option
            v-for="view in viewList"
            :key="view.id"
            :label="view.name"
            :value="view.id"
            :disabled="isMobileView(view.type) ? false : true"
          >
            <div class="view-option">
              <span class="view-option-name">{{ view.name }}</span>
              <el-tag size="small" :type="viewTagMap[view.type].tag">{{ viewTagMap[view.type].label }}</el-tag>
            </div>
          </el-option>
        </el-select>
        <el-select v-if="mobileViewId" v-model="mobileVersion" placeholder="版本" style="width: 130px" @change="notifyChange">
          <el-option
            v-for="ver in mobileVersions"
            :key="ver.version"
            :label="ver.latest ? `最新 v${ver.version}` : `v${ver.version}`"
            :value="ver.version"
          />
        </el-select>
      </div>
    </el-form-item>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { ElMessage } from "element-plus";
import type { ViewOption, ViewOptionType, ViewRef } from "../types";
import { bizDesignApi } from "@/api/modules/system/bizDesign";

const props = withDefaults(
  defineProps<{
    viewList?: ViewOption[];
    /** PC端视图绑定原始值（新格式 {code, version}；旧数据为视图ID字符串，需兼容） */
    pcView?: unknown;
    /** 移动端视图绑定原始值（新格式 {code, version}；旧数据为视图ID字符串，需兼容） */
    mobileView?: unknown;
    /** 移动视图是否必填（仅控制必填星号展示；人工节点必填，开始节点可选） */
    mobileRequired?: boolean;
    disabled?: boolean;
  }>(),
  {
    viewList: () => [],
    pcView: undefined,
    mobileView: undefined,
    mobileRequired: true,
    disabled: false
  }
);

/** 用户交互导致视图绑定变化（清空/改选/改版本）；回显不触发，避免打开面板即回写节点 */
const emit = defineEmits<{
  (e: "change"): void;
}>();

const pcViewId = ref("");
const pcVersion = ref(0);
const pcVersions = ref<{ version: number; latest: boolean }[]>([]);
const mobileViewId = ref("");
const mobileVersion = ref(0);
const mobileVersions = ref<{ version: number; latest: boolean }[]>([]);

/** 按端聚合的内部状态槽，避免重复的 if/else 分支 */
const slotMap = {
  pc: { viewId: pcViewId, version: pcVersion, versions: pcVersions },
  mobile: { viewId: mobileViewId, version: mobileVersion, versions: mobileVersions }
};

/** 视图是否适用于PC端（含双平台与PC基础视图） */
const isPcView = (type: ViewOption["type"]) => type === "pc" || type === "all" || type === "base_pc" || type === "base_all";
/** 视图是否适用于移动端（含双平台与移动基础视图） */
const isMobileView = (type: ViewOption["type"]) =>
  type === "mobile" || type === "all" || type === "base_mobile" || type === "base_all";

/** 视图类型标签配置（与视图管理页一致） */
const viewTagMap: Record<ViewOptionType, { label: string; tag: "primary" | "success" | "warning" | "info" }> = {
  base_pc: { label: "基础视图-PC", tag: "warning" },
  base_mobile: { label: "基础视图-移动端", tag: "info" },
  base_all: { label: "基础视图-双平台", tag: "primary" },
  pc: { label: "PC端", tag: "primary" },
  mobile: { label: "移动端", tag: "success" },
  all: { label: "双平台", tag: "warning" }
};

/** 已加载版本清单的视图ID（避免节点 watch 反复触发重复请求） */
const loadedVersionsFor = { pc: "", mobile: "" };
/** 视图引用反查失败提示标记（避免重复弹提示） */
const warnedViewRef = { pc: false, mobile: false };

/** 加载选中视图的版本清单（合并主表最新版本号，最新在前；返回版本号列表） */
const loadViewVersions = async (viewId: string, key: "pc" | "mobile"): Promise<number[]> => {
  loadedVersionsFor[key] = viewId;
  const slot = slotMap[key];
  const view = props.viewList.find(v => v.id === viewId);
  if (!view) {
    slot.versions.value = [];
    return [];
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
  slot.versions.value = versions.map(v => ({ version: v, latest: v === view.version }));
  return versions;
};

/** 解析回显版本号：指定版本存在则用之，否则取最新版本 */
const resolveVersion = (viewId: string, version: number, versions: number[]) => {
  const view = props.viewList.find(v => v.id === viewId);
  if (!view) return 0;
  if (version > 0 && versions.includes(version)) return version;
  return view.version;
};

/** 通知父面板视图绑定已变化（触发节点属性落库） */
const notifyChange = () => emit("change");

/** 视图下拉切换：重置版本为最新 */
const onViewChange = (key: "pc" | "mobile") => {
  const slot = slotMap[key];
  const viewId = slot.viewId.value;
  if (!viewId) {
    slot.version.value = 0;
    slot.versions.value = [];
    notifyChange();
    return;
  }
  loadViewVersions(viewId, key).then(versions => {
    slot.version.value = resolveVersion(viewId, 0, versions);
    notifyChange();
  });
};

/** 回显视图引用（兼容新格式 {code, version} 与旧格式 视图ID字符串） */
const syncViewRef = (viewRef: unknown, key: "pc" | "mobile") => {
  const slot = slotMap[key];
  let viewId = "";
  let version = 0;
  if (viewRef && typeof viewRef === "object") {
    const viewRefObj = viewRef as ViewRef;
    const view = props.viewList.find(v => v.code === viewRefObj.code);
    viewId = view?.id ?? "";
    version = viewRefObj.version ?? 0;
  } else if (viewRef) {
    // 旧格式：视图ID字符串
    viewId = String(viewRef);
  }
  slot.viewId.value = viewId;
  if (!viewId) {
    slot.version.value = 0;
    slot.versions.value = [];
    if (viewRef && !props.disabled && !warnedViewRef[key]) {
      warnedViewRef[key] = true;
      ElMessage.warning(`节点绑定的${key === "pc" ? "PC" : "移动"}视图不存在，请重新选择`);
    }
    return;
  }
  warnedViewRef[key] = false;
  if (loadedVersionsFor[key] === viewId) {
    slot.version.value = resolveVersion(
      viewId,
      version,
      slot.versions.value.map(v => v.version)
    );
    return;
  }
  loadViewVersions(viewId, key).then(versions => {
    slot.version.value = resolveVersion(viewId, version, versions);
  });
};

/** 表单值转节点属性视图引用（编码+版本号） */
const toViewRef = (viewId: string, version: number): ViewRef | undefined => {
  if (!viewId) return undefined;
  const view = props.viewList.find(v => v.id === viewId);
  if (!view) return undefined;
  return { code: view.code, version: version || view.version };
};

/** 当前视图引用（归一化 {code, version}；未选或反查不到为 undefined），供父面板落库时组装节点属性 */
const getViewRefs = (): { pcView?: ViewRef; mobileView?: ViewRef } => ({
  pcView: toViewRef(pcViewId.value, pcVersion.value),
  mobileView: toViewRef(mobileViewId.value, mobileVersion.value)
});

defineExpose({ getViewRefs });

// 节点视图绑定 / 视图列表变化时重新回显（视图列表常异步加载完成后才可反查 code → id）
watch(
  [() => props.pcView, () => props.mobileView, () => props.viewList],
  () => {
    pcViewId.value = "";
    mobileViewId.value = "";
    syncViewRef(props.pcView, "pc");
    syncViewRef(props.mobileView, "mobile");
  },
  { immediate: true }
);
</script>

<style scoped lang="scss">
.view-config {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
}
</style>

<!-- 视图下拉选项渲染在 body 弹层中，scoped 样式需顶层规则（嵌套在组件根类内无法命中） -->
<style lang="scss">
.view-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;

  .view-option-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
