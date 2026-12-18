<template>
  <el-dialog
    :model-value="visible"
    :title="title"
    width="640px"
    append-to-body
    destroy-on-close
    @update:model-value="onVisibleChange"
  >
    <SegmentRuleEditor
      :model-value="segments"
      :palette="CREATE_FORM_TITLE_PALETTE"
      :singleton-types="CREATE_FORM_TITLE_SINGLETON_TYPES"
      group="createFormTitle"
      empty-text="从上方拖拽变量到此处拼接标题，留空显示「新增业务数据」"
      :create-segment="createCreateFormTitleSegment"
      :to-sample="createFormTitleSegmentsToSample"
      @update:model-value="onSegmentsUpdate"
    >
      <template #control="{ segment }">
        <el-input
          v-if="segment.type === 'text'"
          :model-value="segment.content"
          placeholder="文本内容"
          size="small"
          class="segment-control segment-control--text"
          @update:model-value="onTextChange(segment, $event)"
        />
        <el-select
          v-else-if="segment.type === 'date'"
          :model-value="segment.format"
          size="small"
          class="segment-control segment-control--date"
          @update:model-value="onFormatChange(segment, $event)"
        >
          <el-option v-for="format in CREATE_FORM_TITLE_DATE_FORMATS" :key="format" :label="format" :value="format" />
        </el-select>
      </template>
    </SegmentRuleEditor>

    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" @click="onConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { ref, watch } from "vue";
import SegmentRuleEditor from "@/components/SegmentRuleEditor/index.vue";
import { CREATE_FORM_TITLE_DATE_FORMATS } from "@/components/designer/utils/createFormTitle";
import {
  CREATE_FORM_TITLE_PALETTE,
  CREATE_FORM_TITLE_SINGLETON_TYPES,
  createCreateFormTitleSegment,
  createFormTitleSegmentsToSample,
  parseCreateFormTitle,
  serializeCreateFormTitle,
  type CreateFormTitleSegment
} from "./propEditors/utils/createFormTitleSegments";

defineOptions({ name: "CreateFormTitleDialog" });

const props = withDefaults(
  defineProps<{ visible: boolean; initialTemplate?: string; title?: string }>(),
  { initialTemplate: "", title: "新增页标题" }
);
const emit = defineEmits<{ "update:visible": [value: boolean]; confirm: [template: string] }>();

const segments = ref<CreateFormTitleSegment[]>([]);

// 每次打开都从当前配置值重新解析，关闭时草稿直接丢弃
watch(
  () => props.visible,
  value => {
    if (value) segments.value = parseCreateFormTitle(props.initialTemplate);
  }
);

const onSegmentsUpdate = (list: CreateFormTitleSegment[]) => {
  segments.value = list;
};

const onTextChange = (segment: CreateFormTitleSegment, value: string) => {
  segment.content = value;
};

const onFormatChange = (segment: CreateFormTitleSegment, value: string) => {
  segment.format = value;
};

const close = () => emit("update:visible", false);

const onVisibleChange = (value: boolean) => emit("update:visible", value);

const onConfirm = () => {
  emit("confirm", serializeCreateFormTitle(segments.value));
  close();
};
</script>

<style scoped lang="scss">
.segment-control--text {
  width: 150px;
}

.segment-control--date {
  width: 180px;
}
</style>
