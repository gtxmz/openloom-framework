<template>
  <SegmentRuleEditor
    :model-value="segments"
    :palette="palette"
    :singleton-types="SINGLETON_TYPES"
    group="flowTitleRule"
    empty-text="从上方拖拽组件到此处拼接流程标题规则"
    :create-segment="createFlowTitleSegment"
    :to-sample="flowTitleRuleToSample"
    :sample-warn="isSampleTooLong"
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
    </template>
  </SegmentRuleEditor>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import SegmentRuleEditor from "@/components/SegmentRuleEditor/index.vue";
import { createFlowTitleSegment, DATE_FORMATS, flowTitleRuleToSample } from "./helper";

defineOptions({ name: "FlowTitleRuleEditor" });

const props = defineProps<{ modelValue?: FlowTitleSegment[] }>();
const emit = defineEmits<{ "update:modelValue": [value: FlowTitleSegment[]] }>();

// 组件面板（拖拽来源），clone 模式下原数组不会被修改
const palette: { type: FlowTitleSegmentType; label: string; tag: string; icon: string }[] = [
  { type: "text", label: "固定文本", tag: "文本", icon: "ep:document" },
  { type: "date", label: "日期片段", tag: "日期", icon: "ep:calendar" },
  { type: "moduleName", label: "模块名", tag: "模块", icon: "ep:folder" },
  { type: "businessName", label: "业务名", tag: "业务", icon: "ep:briefcase" },
  { type: "submitter", label: "提交人", tag: "提交人", icon: "ep:user" }
];

// 画布中最多存在一个的片段类型（固定文本可多个）
const SINGLETON_TYPES: FlowTitleSegmentType[] = ["date", "moduleName", "businessName", "submitter"];

// 流程实例标题列长度上限（sys_flow_instance.title 255）
const TITLE_MAX_LENGTH = 255;
const isSampleTooLong = (sample: string) => sample.length > TITLE_MAX_LENGTH;

// 当前已拼接的片段（单向读取父级数据，结构变更通过 emit 回传）
const segments = computed<FlowTitleSegment[]>(() => props.modelValue ?? []);

const onSegmentsUpdate = (list: FlowTitleSegment[]) => {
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
}
</style>
