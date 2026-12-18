<template>
  <div class="data-field-selector">
    <el-select
      :model-value="modelValue"
      filterable
      clearable
      allow-create
      :placeholder="placeholder"
      :loading="loading"
      :disabled="!canFetch"
      style="width: 100%"
      @update:model-value="$emit('update:modelValue', $event)"
    >
      <template #prefix>
        <el-icon :size="14" style="cursor: pointer" title="刷新字段列表" @click.stop="fetchFields">
          <Refresh />
        </el-icon>
      </template>
      <el-option v-for="item in fieldOptions" :key="item.value" :label="item.label" :value="item.value">
        <span>{{ item.label }}</span>
        <span v-if="item.type" style="float: right; color: #909399; font-size: 12px">{{ item.type }}</span>
      </el-option>
    </el-select>
    <div v-if="errorMsg" class="field-error">{{ errorMsg }}</div>
    <div v-if="!canFetch" class="field-hint">请先选择接口</div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, inject } from "vue";
import { Refresh } from "@element-plus/icons-vue";
import http from "@/api/index";
import { useDesigner } from "../hooks/useDesigner";
import { executeApi } from "../hooks/useApiExecutor";
import { createComponentAPI } from "../hooks/useComponentAPI";
import type { PageSchema, ApiDefinition } from "../types";

const props = defineProps<{
  modelValue: string;
  /** API ID 模式：接口管理中的接口 ID */
  apiId?: string;
  /** 直接模式：接口地址 */
  apiUrl?: string;
  /** 直接模式：请求方法 */
  apiMethod?: string;
  /** 直接模式：请求参数 */
  apiParams?: any;
  placeholder?: string;
}>();

defineEmits(["update:modelValue"]);

// 接口管理上下文（用于 API ID 模式）
const designerContext = useDesigner();
const pageSchema = inject<import("vue").Ref<PageSchema>>("designerPageSchema", undefined!);

/** 查找接口定义 */
const resolvedApiDef = computed<ApiDefinition | null>(() => {
  if (!props.apiId) return null;
  const apis = pageSchema?.value?.apis || designerContext?.pageSchema?.apis || [];
  return apis.find(a => a.id === props.apiId) || null;
});

/** 是否具备获取字段的条件 */
const canFetch = computed(() => {
  if (props.apiId) return !!resolvedApiDef.value;
  return !!props.apiUrl;
});

const loading = ref(false);
const errorMsg = ref("");
const fieldOptions = ref<Array<{ label: string; value: string; type: string }>>([]);

/** 解析请求参数 */
function parseApiParams(raw: any): Record<string, any> | undefined {
  if (!raw) return undefined;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** 从直接模式中解析出实际的接口配置 */
const resolvedApiUrl = computed(() => {
  if (props.apiUrl) return props.apiUrl;
  return "";
});
const resolvedApiMethod = computed(() => {
  if (props.apiUrl) return props.apiMethod || "get";
  return "get";
});
const resolvedApiParams = computed(() => {
  if (props.apiUrl) return props.apiParams;
  return undefined;
});

/** 获取数据类型的中文描述 */
function getTypeLabel(val: any): string {
  if (val === null) return "null";
  if (Array.isArray(val)) return "数组";
  const t = typeof val;
  if (t === "object") return "对象";
  if (t === "string") return "字符串";
  if (t === "number") return "数字";
  if (t === "boolean") return "布尔";
  return "";
}

/** 递归收集对象中所有路径 */
function collectPaths(obj: any, prefix: string, results: Array<{ label: string; value: string; type: string }>, depth: number) {
  if (depth > 5 || obj === null || obj === undefined) return;
  if (typeof obj !== "object") return;

  if (Array.isArray(obj)) {
    if (obj.length > 0 && typeof obj[0] === "object" && obj[0] !== null) {
      collectPaths(obj[0], prefix, results, depth + 1);
    }
    return;
  }

  for (const key of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const val = obj[key];

    if (Array.isArray(val)) {
      results.push({ label: path, value: path, type: `数组[${val.length}]` });
      if (val.length > 0 && typeof val[0] === "object" && val[0] !== null) {
        collectPaths(val[0], path, results, depth + 1);
      }
    } else if (val !== null && typeof val === "object") {
      results.push({ label: path, value: path, type: "对象" });
      collectPaths(val, path, results, depth + 1);
    } else {
      results.push({ label: path, value: path, type: getTypeLabel(val) });
    }
  }
}

/** 解析响应并提取字段列表 */
function parseFieldsFromResponse(res: any): Array<{ label: string; value: string; type: string }> {
  const paths: Array<{ label: string; value: string; type: string }> = [];
  if (Array.isArray(res)) {
    paths.push({ label: "(根数组)", value: "", type: `数组[${res.length}]` });
    if (res.length > 0 && typeof res[0] === "object" && res[0] !== null) {
      collectPaths(res[0], "", paths, 0);
    }
  } else if (res !== null && typeof res === "object") {
    collectPaths(res, "", paths, 0);
  }
  return paths;
}

/** 从接口获取响应并解析字段列表 */
async function fetchFields() {
  if (!canFetch.value) return;
  loading.value = true;
  errorMsg.value = "";
  fieldOptions.value = [];
  try {
    let res: any;

    if (props.apiId && resolvedApiDef.value) {
      // API ID 模式：通过 executeApi 执行接口管理中的接口
      const componentAPI = createComponentAPI(pageSchema?.value ?? designerContext?.pageSchema ?? ({} as PageSchema), {}, null);
      res = await executeApi(resolvedApiDef.value, {
        formData: {},
        api: componentAPI,
        http,
        globalApiCacheDuration: (pageSchema?.value ?? designerContext?.pageSchema)?.globalApiCacheDuration,
        params: { pageNum: 1, pageSize: 25 }
      });
    } else {
      // 直接模式：直接发 HTTP 请求
      const url = resolvedApiUrl.value;
      if (!url) return;
      const method = resolvedApiMethod.value.toLowerCase();
      const params = parseApiParams(resolvedApiParams.value);
      switch (method) {
        case "post":
          res = await http.post(url, params);
          break;
        case "put":
          res = await http.put(url, params);
          break;
        case "delete":
          res = await http.delete(url, params);
          break;
        default:
          res = await http.get(url, params);
          break;
      }
    }

    const paths = parseFieldsFromResponse(res);
    fieldOptions.value = paths;
    if (!paths.length) {
      errorMsg.value = "未从响应中解析到可用字段";
    }
  } catch (e: any) {
    errorMsg.value = e?.message || "接口请求失败";
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.data-field-selector {
  width: 100%;
}
.field-error {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-color-danger);
  line-height: 1.4;
}
.field-hint {
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
  line-height: 1.4;
}
</style>
