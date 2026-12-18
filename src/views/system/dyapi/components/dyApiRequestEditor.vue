<template>
  <div class="request-editor">
    <el-row :gutter="15">
      <el-col :span="7">
        <div class="field-label">请求方法</div>
        <el-select v-model="method" style="width: 100%">
          <el-option v-for="item in METHODS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-col>
      <el-col :span="17">
        <div class="field-label">请求类型（Content-Type）</div>
        <el-radio-group v-model="contentType">
          <el-radio-button v-for="item in DY_API_CONTENT_TYPE_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</el-radio-button>
        </el-radio-group>
      </el-col>
    </el-row>

    <div class="param-area">
      <div class="param-grid">
        <div class="field-label">
          Query 参数（URL 参数，SnEL 上下文中经 <code>query.xxx</code> 访问）
        </div>
        <KeyValueTable ref="queryRef" v-model="query" :required-keys="queryRequiredKeys" />

        <div class="field-label">请求头（SnEL 上下文中经 <code>header.xxx</code> 访问）</div>
        <KeyValueTable ref="headerRef" v-model="header" :required-keys="headerRequiredKeys" />
      </div>
    </div>

    <div class="field-label">请求体</div>
    <MonacoEditor v-if="isJson" v-model="body" language="json" :height="180" />
    <KeyValueTable
      v-else-if="isForm"
      ref="formBodyRef"
      v-model="formBody"
      :allow-file="contentType === 'form-data'"
      :required-keys="formRequiredKeys"
    />
    <el-input v-else v-model="body" type="textarea" :rows="5" placeholder="请求体文本" />
  </div>
</template>
<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import KeyValueTable, { type KvRow } from "./KeyValueTable.vue";
import { DY_API_CONTENT_TYPE_OPTIONS } from "../utils/options";

const props = defineProps<{ api?: DynamicApi }>();

const METHODS = ["GET", "POST", "PUT", "DELETE"];

const method = ref("POST");
const contentType = ref("json");
const query = ref<KvRow[]>([]);
const header = ref<KvRow[]>([]);
const formBody = ref<KvRow[]>([]);
const body = ref("");

const queryRef = ref<InstanceType<typeof KeyValueTable>>();
const headerRef = ref<InstanceType<typeof KeyValueTable>>();
const formBodyRef = ref<InstanceType<typeof KeyValueTable>>();

const isJson = computed(() => contentType.value === "json");
const isForm = computed(() => contentType.value === "x-www-form-urlencoded" || contentType.value === "form-data");

/** 接口入参定义（用于必填标记与调试预填） */
const paramList = computed<DyApiParam[]>(() => props.api?.params || []);

/** 指定位置的必填参数名 */
const requiredKeys = (location: DyApiParamLocation) =>
  paramList.value
    .filter(param => param.required && (param.location ?? "QUERY") === location)
    .map(param => String(param.name ?? "").trim())
    .filter(Boolean);

const queryRequiredKeys = computed(() => requiredKeys("QUERY"));
const headerRequiredKeys = computed(() => requiredKeys("HEADER"));
const formRequiredKeys = computed(() => requiredKeys("BODY"));

/** 参数示例值（example 优先，其次 defaultValue；对象/数组按 JSON 文本呈现） */
const paramSample = (param: DyApiParam): { has: boolean; value?: unknown; text: string } => {
  const value = param.example !== undefined && param.example !== null ? param.example : param.defaultValue;
  if (value === undefined || value === null) {
    return { has: false, text: "" };
  }
  return { has: true, value, text: typeof value === "object" ? JSON.stringify(value) : String(value) };
};

/** 无示例/默认值时按类型给出的 JSON 骨架占位值 */
const placeholderValue = (type?: DyApiParamType): unknown => {
  switch (type) {
    case "INTEGER":
    case "NUMBER":
      return 0;
    case "BOOLEAN":
      return false;
    case "OBJECT":
      return {};
    case "ARRAY":
      return [];
    default:
      return "";
  }
};

/** 补齐参数行（已存在的同名键保留用户输入） */
const mergeRows = (target: KvRow[], preset: KvRow[]) => {
  const existing = new Set(target.map(row => String(row.key ?? "").trim()).filter(Boolean));
  preset.forEach(row => {
    if (!existing.has(row.key)) {
      target.push({ ...row });
    }
  });
};

/** 上一次自动生成的 JSON 请求体（用于判断是否已被用户改写） */
let autoBody = "";

/** 按入参定义预填请求骨架（JSON 请求体仅在未被用户改写时生成） */
const applyParamPreset = () => {
  const params = paramList.value;
  if (!params.length) {
    return;
  }
  const queryRows: KvRow[] = [];
  const headerRows: KvRow[] = [];
  const formRows: KvRow[] = [];
  const bodyValues: Record<string, unknown> = {};
  params.forEach(param => {
    const name = String(param.name ?? "").trim();
    if (!name) {
      return;
    }
    const sample = paramSample(param);
    const location = param.location ?? "QUERY";
    const row: KvRow = { key: name, value: sample.has ? sample.text : "" };
    if (location === "HEADER") {
      headerRows.push(row);
    } else if (location === "BODY") {
      formRows.push(row);
      bodyValues[name] = sample.has ? sample.value : placeholderValue(param.type);
    } else {
      queryRows.push(row);
    }
  });
  mergeRows(query.value, queryRows);
  mergeRows(header.value, headerRows);
  mergeRows(formBody.value, formRows);
  if (Object.keys(bodyValues).length > 0) {
    const generated = JSON.stringify(bodyValues, null, 2);
    if (!body.value || body.value === autoBody) {
      body.value = generated;
      autoBody = generated;
    }
  }
};

watch(paramList, applyParamPreset, { immediate: true });

/** 最近一次校验失败的消息（供使用方提示） */
const lastError = ref("");

/** JSON 请求体必填参数校验（语法错误交给服务端提示，不在此拦截） */
const checkJsonBodyRequired = (): string | null => {
  const keys = requiredKeys("BODY");
  if (keys.length === 0) {
    return null;
  }
  let data: Record<string, unknown>;
  try {
    data = body.value ? JSON.parse(body.value) : {};
  } catch (_) {
    return null;
  }
  for (const key of keys) {
    const value = data?.[key];
    if (value === undefined || value === null || value === "") {
      return `请求体参数[${key}]为必填项，请填写`;
    }
  }
  return null;
};

const rowsToRecord = (rows: KvRow[], target: Record<string, string>) => {
  rows.forEach(row => {
    // 带文件的行走 multipart 上传，不进文本参数
    if (row.key && !row.file) target[row.key] = row.value;
  });
};

/**
 * 汇总当前编辑的请求参数（表单类字段合并进 query，与真实请求中 paramMap 的口径一致；
 * 编辑期间 JSON 请求体的语法错误不做预校验，由服务端解析结果体现）
 * @returns 调试/推算请求参数（api 字段由调用方补充）
 */
const toDebugParams = (): Pick<DyApiDebugParams, "method" | "contentType" | "query" | "header" | "body"> => {
  const mergedQuery: Record<string, string> = {};
  rowsToRecord(query.value, mergedQuery);
  if (isForm.value) {
    rowsToRecord(formBody.value, mergedQuery);
  }
  const mergedHeader: Record<string, string> = {};
  rowsToRecord(header.value, mergedHeader);
  return {
    method: method.value,
    contentType: contentType.value,
    query: mergedQuery,
    header: mergedHeader,
    body: isForm.value ? undefined : body.value
  };
};

/**
 * 校验全部参数表（逐表调用不短路，保证所有"有值但未填名称"的行都被标红）
 * @returns 是否全部合法（失败原因经 getError 获取）
 */
const validate = () => {
  const results = [
    queryRef.value?.validate() ?? null,
    headerRef.value?.validate() ?? null,
    isForm.value && formBodyRef.value ? formBodyRef.value.validate() : null,
    isJson.value ? checkJsonBodyRequired() : null
  ];
  const error = results.find(item => !!item) ?? "";
  lastError.value = error;
  return !error;
};

/** 最近一次校验失败的消息 */
const getError = () => lastError.value;

/**
 * 收集 form-data 请求体中的文件行（名称非空且已选文件）
 * @returns 待上传文件列表（key 为表单字段名）
 */
const getFormFiles = () => {
  const files: { key: string; file: File }[] = [];
  formBody.value.forEach(row => {
    if (String(row.key ?? "").trim() && row.file) {
      files.push({ key: row.key, file: row.file });
    }
  });
  return files;
};

defineExpose({ toDebugParams, validate, getFormFiles, getError });
</script>
<style lang="scss" scoped>
.request-editor {
  .field-label {
    margin: 12px 0 6px;
    font-size: 13px;
    color: var(--el-text-color-regular);

    &:first-child {
      margin-top: 0;
    }

    code {
      padding: 1px 4px;
      border-radius: 3px;
      background: var(--el-fill-color-light);
      color: var(--el-color-primary);
    }
  }

  // 按容器实际宽度响应（调试 tab 宽时并排、760px 推算对话框恒单列），故用容器查询而非视口断点
  .param-area {
    container-type: inline-size;
  }

  .param-grid {
    display: grid;
    grid-template-columns: 1fr;
    // 防止行高对齐时较矮的表格被拉伸成带边框的空框
    align-items: start;
  }

  @container (min-width: 900px) {
    .param-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: auto auto;
      // 按列填充：两个 field-label 同处第一行，表格顶部自动对齐；只留列间距（行距由 label 自身下边距提供）
      grid-auto-flow: column;
      column-gap: 15px;
    }

    // 宽态下第二列 label 顶部归零，与第一列齐平
    .param-grid > .field-label {
      margin-top: 0;
    }
  }
}
</style>
