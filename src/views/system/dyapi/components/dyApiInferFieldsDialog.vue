<template>
  <el-dialog
    v-model="visible"
    title="推算响应字段"
    width="760px"
    destroy-on-close
    :close-on-click-modal="false"
    @close="finish('cancel')"
  >
    <el-alert type="info" show-icon :closable="false" style="margin-bottom: 12px">
      响应字段需要通过一次真实查询推算：请填写示例参数后点击「开始推算」。查询只读取结果集结构，不会修改数据
    </el-alert>
    <dyApiRequestEditor ref="editorRef" :api="currentDraft" />
    <template #footer>
      <el-button :disabled="inferring" @click="finish('skip')">{{ mode === "save" ? "跳过并保存" : "关 闭" }}</el-button>
      <el-button type="primary" :loading="inferring" @click="onInfer()">开始推算</el-button>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { ref } from "vue";
import { ElMessage } from "element-plus";
import { dyApi } from "@/api/modules/system/dyApi";
import dyApiRequestEditor from "./dyApiRequestEditor.vue";
import { toBackendDsName } from "../utils/dsName";

/** 推算对话框的用户动作（done=已推算并回填；skip=跳过后继续保存；cancel=取消保存/关闭） */
export type InferAction = "done" | "skip" | "cancel";

const visible = ref(false);
const inferring = ref(false);
const mode = ref<"save" | "refresh">("save");
const editorRef = ref<InstanceType<typeof dyApiRequestEditor>>();
/** 当前推算的接口草稿（响应式引用，供请求参数预填读取入参定义） */
const currentDraft = ref<DynamicApi>();
let draft: DynamicApi | null = null;
let resolver: ((action: InferAction) => void) | null = null;

/**
 * 打开推算对话框（推算成功后直接回填传入草稿的 responseFields）
 * @param api 接口草稿（当前编辑内容，未保存可调）
 * @param dialogMode save=保存流程（按钮为跳过并保存）；refresh=页内重算
 * @returns 用户动作（done / skip / cancel）
 */
const open = (api: DynamicApi, dialogMode: "save" | "refresh" = "save") => {
  draft = api;
  currentDraft.value = api;
  mode.value = dialogMode;
  visible.value = true;
  return new Promise<InferAction>(resolve => {
    resolver = resolve;
  });
};

const finish = (action: InferAction) => {
  visible.value = false;
  const done = resolver;
  resolver = null;
  done?.(action);
};

const onInfer = async () => {
  const editor = editorRef.value;
  if (!draft || !editor) return;
  if (!editor.validate()) {
    ElMessage.error(editor.getError() || "参数校验未通过，请补全后推算");
    return;
  }
  inferring.value = true;
  try {
    // 出参浅拷贝：默认数据源哨兵转回后端空串，草稿显示值保持不变
    const api = { ...draft };
    api.dsName = toBackendDsName(api.dsName);
    const fields = (await dyApi().inferFields({ api, ...editor.toDebugParams() })).data || [];
    draft.responseFields = fields;
    ElMessage.success("已推算到 " + fields.length + " 个响应字段");
    finish("done");
  } catch (_) {
    // 失败提示由全局拦截器弹出，保持对话框打开以便调整参数重试
  }
  inferring.value = false;
};

defineExpose({ open });
</script>
