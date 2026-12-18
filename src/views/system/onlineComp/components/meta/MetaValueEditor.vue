<template>
  <div class="meta-value-editor">
    <el-input
      v-if="kind === 'text'"
      :model-value="asText"
      :placeholder="placeholder || tip"
      clearable
      @update:model-value="value => emit('update:modelValue', value === '' ? undefined : value)"
    />

    <el-input-number
      v-else-if="kind === 'number'"
      :model-value="asNumber"
      :controls="false"
      :placeholder="placeholder || tip"
      style="width: 100%"
      @update:model-value="value => emit('update:modelValue', value ?? undefined)"
    />

    <el-switch
      v-else-if="kind === 'switch'"
      :model-value="modelValue === true"
      @update:model-value="value => emit('update:modelValue', value)"
    />

    <el-select
      v-else-if="kind === 'select'"
      :model-value="asText"
      :placeholder="placeholder || '请选择'"
      clearable
      style="width: 100%"
      @update:model-value="value => emit('update:modelValue', value === '' ? undefined : value)"
    >
      <el-option v-for="option in options || []" :key="option" :label="option" :value="option" />
    </el-select>

    <el-select
      v-else-if="kind === 'multi-select'"
      :model-value="asArray"
      :placeholder="placeholder || '请选择'"
      multiple
      clearable
      style="width: 100%"
      @update:model-value="value => emit('update:modelValue', value?.length ? value : undefined)"
    >
      <el-option v-for="option in options || []" :key="option" :label="option" :value="option" />
    </el-select>

    <template v-else-if="kind === 'string-list'">
      <el-input
        type="textarea"
        :rows="rows"
        :model-value="listText"
        :placeholder="tip || '每行一个值'"
        @update:model-value="commitList"
      />
      <div v-if="listError" class="value-error">{{ listError }}</div>
    </template>

    <template v-else>
      <el-input
        type="textarea"
        :rows="rows"
        :model-value="jsonText"
        :placeholder="tip || 'JSON 值'"
        @update:model-value="commitJson"
      />
      <div v-if="jsonError" class="value-error">{{ jsonError }}</div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { MetaFieldKind } from "@/components/designer/online/metaSchema";

defineOptions({ name: "MetaValueEditor" });

const props = withDefaults(
  defineProps<{
    /** 编辑控件形态（与 metaSchema 的 MetaFieldKind 对齐） */
    kind: MetaFieldKind;
    modelValue?: any;
    /** select / multi-select 的可选值 */
    options?: string[];
    /** 填写提示 */
    tip?: string;
    placeholder?: string;
    rows?: number;
  }>(),
  { rows: 3 }
);

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

const asText = computed(() => (props.modelValue === undefined || props.modelValue === null ? "" : String(props.modelValue)));
const asNumber = computed(() => (typeof props.modelValue === "number" ? props.modelValue : undefined));
const asArray = computed<string[]>(() => (Array.isArray(props.modelValue) ? props.modelValue : []));

/** 结构化值以文本编辑，只把合法内容写回；非法时保留上次生效值 */
const jsonText = ref("");
const jsonError = ref("");
const listText = ref("");
const listError = ref("");

function normalizeJson(value: unknown): string {
  return value === undefined ? "" : JSON.stringify(value, null, 2);
}

function safeParse(text: string): { ok: boolean; value?: unknown } {
  if (!text.trim()) return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

watch(
  () => props.modelValue,
  value => {
    // 用户输入后回写会触发本监听，值等价时不重排文本，避免光标跳动
    const current = safeParse(jsonText.value);
    if (current.ok && JSON.stringify(current.value) === JSON.stringify(value)) return;
    jsonText.value = normalizeJson(value);
    jsonError.value = "";
  },
  { immediate: true }
);

watch(
  () => props.modelValue,
  value => {
    const normalized = Array.isArray(value) ? value.join("\n") : "";
    const current = listText.value
      .split("\n")
      .map(line => line.trim())
      .filter(Boolean);
    if (current.join("\n") === normalized) return;
    listText.value = normalized;
    listError.value = "";
  },
  { immediate: true }
);

function commitJson(text: string) {
  jsonText.value = text;
  const parsed = safeParse(text);
  if (!parsed.ok) {
    jsonError.value = "JSON 格式不正确，修改尚未生效";
    return;
  }
  jsonError.value = "";
  emit("update:modelValue", parsed.value);
}

function commitList(text: string) {
  listText.value = text;
  const values = text
    .split("\n")
    .map(line => line.trim())
    .filter(Boolean);
  listError.value = "";
  emit("update:modelValue", values.length ? values : undefined);
}
</script>

<style scoped lang="scss">
.meta-value-editor {
  width: 100%;
}

.value-error {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-danger);
}
</style>
