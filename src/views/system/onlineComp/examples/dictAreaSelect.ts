import type { OnlineCompExample } from "./types";

const PC_SOURCE = `<template>
  <div class="dict-area" :class="{ 'is-locked': locked }">
    <div class="dict-area__row">
      <label class="dict-area__label">字典下拉</label>
      <el-select
        v-model="dictValue"
        filterable
        clearable
        :disabled="locked"
        placeholder="选择字典项"
        style="width: 240px"
        @change="commit"
      >
        <el-option v-for="item in dictItems" :key="String(item.value)" :label="item.label" :value="item.value" />
      </el-select>
    </div>
    <div class="dict-area__row">
      <label class="dict-area__label">省市区</label>
      <el-cascader
        v-model="region"
        :options="cascaderOptions"
        :disabled="locked"
        clearable
        style="width: 320px"
        @visible-change="onAreaVisible"
        @change="commit"
      />
    </div>
    <div class="dict-area__tip">{{ dictSourceText }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface DictItem {
  value: any;
  label: string;
  disable?: boolean;
}

interface AreaList {
  province_list: Record<string, string>;
  city_list: Record<string, string>;
  county_list: Record<string, string>;
}

interface CascaderOption {
  value: string;
  label: string;
  children?: CascaderOption[];
}

interface SelectValue {
  dictValue?: any;
  region?: string[];
}

interface OnlineHost {
  formDisabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue?: SelectValue;
    dictId?: string;
    dictCode?: string;
    disabled?: boolean;
    readonly?: boolean;
    __host?: OnlineHost;
  }>(),
  {
    modelValue: () => ({}),
    dictId: "",
    dictCode: "",
    disabled: false,
    readonly: false,
    __host: () => ({})
  }
);

const emit = defineEmits<{
  "update:modelValue": [value: SelectValue];
  change: [value: SelectValue];
}>();

const dictValue = ref<any>("");
const region = ref<string[]>([]);
const dictItems = ref<DictItem[]>([]);
const dictSourceText = ref("未配置字典：请在属性面板选择字典或填写字典编码");
const areaData = ref<AreaList | null>(null);

const locked = computed(() => props.disabled || props.readonly || props.__host?.formDisabled === true);

const cascaderOptions = computed<CascaderOption[]>(() => {
  const data = areaData.value;
  if (!data) return [];
  const provinces = Object.entries(data.province_list ?? {}).map(([code, name]) => ({
    value: code,
    label: name,
    children: [] as CascaderOption[]
  }));
  const provinceMap = new Map(provinces.map(item => [item.value, item]));
  const cities = Object.entries(data.city_list ?? {}).map(([code, name]) => {
    const node: CascaderOption = { value: code, label: name, children: [] };
    const parent = provinceMap.get(code.slice(0, 2) + "0000");
    if (parent) parent.children?.push(node);
    return { code, node };
  });
  const cityMap = new Map(cities.map(item => [item.code, item.node]));
  for (const [code, name] of Object.entries(data.county_list ?? {})) {
    const parent = cityMap.get(code.slice(0, 4) + "00");
    parent?.children?.push({ value: code, label: name });
  }
  return provinces;
});

async function loadDict() {
  try {
    if (props.dictId) {
      dictItems.value = await sdk.meta.dict(props.dictId);
      dictSourceText.value = "数据来源：sdk.meta.dict(dictId)";
    } else if (props.dictCode) {
      dictItems.value = await sdk.meta.dictByCode(props.dictCode);
      dictSourceText.value = "数据来源：sdk.meta.dictByCode(code)";
    } else {
      dictItems.value = [];
      dictSourceText.value = "未配置字典：请在属性面板选择字典或填写字典编码";
    }
  } catch (error) {
    dictItems.value = [];
    dictSourceText.value = "字典加载失败：" + (error as Error).message;
  }
}

async function loadArea() {
  if (areaData.value) return;
  areaData.value = await sdk.meta.areaList();
}

function onAreaVisible(visible: boolean) {
  if (visible) void loadArea();
}

function commit() {
  const value: SelectValue = { dictValue: dictValue.value, region: region.value };
  emit("update:modelValue", value);
  emit("change", value);
}

watch(
  () => props.modelValue,
  value => {
    dictValue.value = value?.dictValue ?? "";
    region.value = value?.region ?? [];
  },
  { immediate: true, deep: true }
);

watch(() => [props.dictId, props.dictCode], () => void loadDict());

onMounted(() => {
  void loadDict();
});
<\/script>

<style scoped>
.dict-area {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}
.dict-area.is-locked {
  opacity: 0.8;
}
.dict-area__row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.dict-area__label {
  width: 72px;
  flex: none;
  font-size: 13px;
  color: #606266;
}
.dict-area__tip {
  font-size: 12px;
  color: #909399;
}
</style>
`;

const MOBILE_SOURCE = `<template>
  <div class="dict-area">
    <van-field
      :model-value="dictLabel"
      readonly
      is-link
      label="字典项"
      placeholder="请选择"
      @click="openDict"
    />
    <van-field
      :model-value="regionText"
      readonly
      is-link
      label="省市区"
      placeholder="请选择"
      @click="openArea"
    />
    <van-popup v-model:show="dictVisible" position="bottom" round>
      <van-picker
        :columns="dictColumns"
        @confirm="onDictConfirm"
        @cancel="dictVisible = false"
      />
    </van-popup>
    <van-popup v-model:show="areaVisible" position="bottom" round>
      <van-area
        :area-list="areaList"
        :value="region[region.length - 1]"
        @confirm="onAreaConfirm"
        @cancel="areaVisible = false"
      />
    </van-popup>
    <div class="dict-area__tip">{{ dictSourceText }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface DictItem {
  value: any;
  label: string;
}

interface AreaList {
  province_list: Record<string, string>;
  city_list: Record<string, string>;
  county_list: Record<string, string>;
}

interface SelectValue {
  dictValue?: any;
  region?: string[];
}

interface OnlineHost {
  formDisabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue?: SelectValue;
    dictId?: string;
    dictCode?: string;
    disabled?: boolean;
    readonly?: boolean;
    __host?: OnlineHost;
  }>(),
  {
    modelValue: () => ({}),
    dictId: "",
    dictCode: "",
    disabled: false,
    readonly: false,
    __host: () => ({})
  }
);

const emit = defineEmits<{
  "update:modelValue": [value: SelectValue];
  change: [value: SelectValue];
}>();

const dictValue = ref<any>("");
const region = ref<string[]>([]);
const dictItems = ref<DictItem[]>([]);
const dictSourceText = ref("未配置字典：请在属性面板选择字典或填写字典编码");
const areaData = ref<AreaList | null>(null);
const dictVisible = ref(false);
const areaVisible = ref(false);

const locked = computed(() => props.disabled || props.readonly || props.__host?.formDisabled === true);
const dictColumns = computed(() => dictItems.value.map(item => ({ text: item.label, value: item.value })));
const dictLabel = computed(() => {
  const matched = dictItems.value.find(item => String(item.value) === String(dictValue.value));
  return matched ? matched.label : "";
});
const areaList = computed(() => areaData.value ?? { province_list: {}, city_list: {}, county_list: {} });
const regionText = computed(() => {
  const data = areaData.value;
  if (!data || !region.value.length) return "";
  return region.value
    .map(code => data.province_list[code] ?? data.city_list[code] ?? data.county_list[code] ?? code)
    .join(" / ");
});

async function loadDict() {
  try {
    if (props.dictId) {
      dictItems.value = await sdk.meta.dict(props.dictId);
      dictSourceText.value = "数据来源：sdk.meta.dict(dictId)";
    } else if (props.dictCode) {
      dictItems.value = await sdk.meta.dictByCode(props.dictCode);
      dictSourceText.value = "数据来源：sdk.meta.dictByCode(code)";
    } else {
      dictItems.value = [];
      dictSourceText.value = "未配置字典：请在属性面板选择字典或填写字典编码";
    }
  } catch (error) {
    dictItems.value = [];
    dictSourceText.value = "字典加载失败：" + (error as Error).message;
  }
}

async function openDict() {
  if (locked.value) return;
  if (!dictItems.value.length) await loadDict();
  dictVisible.value = true;
}

async function openArea() {
  if (locked.value) return;
  if (!areaData.value) areaData.value = await sdk.meta.areaList();
  areaVisible.value = true;
}

function commit() {
  const value: SelectValue = { dictValue: dictValue.value, region: region.value };
  emit("update:modelValue", value);
  emit("change", value);
}

function onDictConfirm(event: any) {
  dictValue.value = event?.selectedValues?.[0] ?? "";
  dictVisible.value = false;
  commit();
}

function onAreaConfirm(event: any) {
  region.value = (event?.selectedOptions ?? []).map((item: any) => item.code);
  areaVisible.value = false;
  commit();
}

watch(
  () => props.modelValue,
  value => {
    dictValue.value = value?.dictValue ?? "";
    region.value = value?.region ?? [];
  },
  { immediate: true, deep: true }
);

watch(() => [props.dictId, props.dictCode], () => void loadDict());

onMounted(() => {
  void loadDict();
});
<\/script>

<style scoped>
.dict-area {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  background: #fff;
  border-radius: 8px;
  overflow: hidden;
}
.dict-area__tip {
  padding: 8px 16px;
  font-size: 12px;
  color: #969799;
}
</style>
`;

const META = JSON.stringify(
  {
    isContainer: false,
    respondsTo: ["disabled", "readonly"],
    slots: [],
    defaultSchema: { input: true, props: { dictId: "", dictCode: "" } },
    propConfigs: [
      { name: "dictId", label: "数据字典", type: "dict-select", placeholder: "选择数据字典" },
      { name: "dictCode", label: "字典编码", type: "input", placeholder: "按编码取字典，与字典选择二选一" }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值变化",
        description: "字典项或地区变化时触发",
        params: [{ name: "value", type: "object", description: "包含 dictValue 与 region 的对象" }]
      }
    ],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "dict-area-select",
  name: "字典与区划选择",
  code: "dict-area-select",
  description:
    "元数据能力：sdk.meta.dict / dictByCode 取字典启用项、sdk.meta.areaList 按需加载三级地区（PC 转级联树、移动端直接喂 van-area）。",
  meta: META,
  sourcePc: PC_SOURCE,
  sourceMobile: MOBILE_SOURCE
};

export default example;
