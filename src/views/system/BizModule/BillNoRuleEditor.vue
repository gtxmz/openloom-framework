<template>
  <SegmentRuleEditor
    :model-value="segments"
    :palette="palette"
    :singleton-types="SINGLETON_TYPES"
    group="billNoRule"
    empty-text="从上方拖拽组件到此处拼接单据号规则"
    :create-segment="createSegment"
    :to-sample="billNoRuleToSample"
    @update:model-value="onSegmentsUpdate"
  >
    <template #control="{ segment }">
      <!-- 固定文本 -->
      <el-input
        v-if="segment.type === 'text'"
        v-model="segment.content"
        placeholder="文本内容"
        size="small"
        class="segment-control segment-control--text"
        :class="{ 'segment-input--error': !segment.content?.trim() }"
      />
      <!-- 日期片段 -->
      <el-select
        v-else-if="segment.type === 'date'"
        v-model="segment.format"
        size="small"
        class="segment-control segment-control--date"
      >
        <el-option v-for="format in DATE_FORMATS" :key="format" :label="format" :value="format" />
      </el-select>
      <!-- 流水号片段 -->
      <template v-else>
        <el-input-number
          v-model="segment.length"
          :min="SERIAL_MIN_LENGTH"
          :max="20"
          size="small"
          class="segment-control segment-control--serial"
          :class="{ 'segment-input--error': segment.length == null || Number.isNaN(segment.length) }"
        />
        <span class="segment-suffix">位流水</span>
      </template>
    </template>
  </SegmentRuleEditor>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import SegmentRuleEditor from "@/components/SegmentRuleEditor/index.vue";
import { billNoRuleToSample, createSegment, DATE_FORMATS, SERIAL_MIN_LENGTH } from "./helper";

defineOptions({ name: "BillNoRuleEditor" });

const props = defineProps<{ modelValue: BillNoSegment[] }>();
const emit = defineEmits<{ "update:modelValue": [value: BillNoSegment[]] }>();

// 组件面板（拖拽来源），clone 模式下原数组不会被修改
const palette: { type: BillNoSegmentType; label: string; tag: string; icon: string }[] = [
  { type: "text", label: "固定文本", tag: "文本", icon: "ep:document" },
  { type: "date", label: "日期片段", tag: "日期", icon: "ep:calendar" },
  { type: "serial", label: "流水号片段", tag: "流水", icon: "ep:tickets" }
];

// 画布中最多存在一个的片段类型（固定文本可多个）
const SINGLETON_TYPES: BillNoSegmentType[] = ["date", "serial"];

// 当前已拼接的片段（单向读取父级数据，结构变更通过 emit 回传）
const segments = computed<BillNoSegment[]>(() => props.modelValue ?? []);

const onSegmentsUpdate = (list: BillNoSegment[]) => {
  emit("update:modelValue", list);
};
</script>

<style lang="scss" scoped>
.segment-control {
  &--text {
    width: 110px;
  }

  &--date {
    width: 130px;
  }

  &--serial {
    width: 110px;
  }
}

.segment-suffix {
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
