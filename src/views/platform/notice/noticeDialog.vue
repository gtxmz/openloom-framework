<template>
  <el-dialog v-model="show" :close-on-click-modal="false" :title="dialogTitle" destroy-on-close draggable width="1000px">
    <el-scrollbar v-loading="detailLoading" max-height="650px">
      <el-form ref="noticeDialogFormRef" :model="state.form" :rules="rules" label-width="100px" style="padding-right: 20px">
        <el-row :gutter="20" style="margin: 0">
          <el-col :span="12">
            <el-form-item label="标题" prop="title">
              <el-input
                v-model="state.form.title"
                :disabled="viewMode"
                maxlength="200"
                placeholder="请输入通知标题"
                show-word-limit
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="类型" prop="type">
              <el-select v-model="state.form.type" :disabled="viewMode || isEdit" placeholder="请选择通知类型">
                <el-option v-for="item in noticeType" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="发布范围" prop="scopeType">
              <el-radio-group v-model="state.form.scopeType" :disabled="viewMode || isEdit">
                <el-radio v-for="item in scopeType" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col v-if="state.form.scopeType === 'DEPT'" :span="24">
            <el-form-item label="指定部门" prop="deptIds">
              <SelectDept v-model="state.form.deptIds" multiple :disabled="viewMode || isEdit" />
            </el-form-item>
          </el-col>
          <el-col v-if="state.form.scopeType === 'USER'" :span="24">
            <el-form-item label="指定人员" prop="userIds">
              <SelectUser v-model="state.form.userIds" :limit="99" :disabled="viewMode || isEdit" :maxCollapseTags="5" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="内容" prop="content">
              <RichTextEditor v-model="state.form.content" height="400px" :read-only="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="跳转路径" prop="routePath">
              <el-input
                v-model="state.form.routePath"
                :disabled="viewMode"
                clearable
                placeholder="选填，点击通知时跳转的页面路由，如 /platform/xxx"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="紧急" prop="urgent">
              <el-switch v-model="state.form.urgent" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="置顶" prop="top">
              <el-switch v-model="state.form.top" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="启用" prop="enable">
              <el-switch v-model="state.form.enable" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col v-if="state.form.urgent" :span="12">
            <el-form-item label="紧急截止" prop="urgentExp">
              <el-date-picker
                v-model="state.form.urgentExp"
                :disabled="viewMode"
                placeholder="紧急状态截止时间"
                style="width: 100%"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="置顶排序" prop="topSort">
              <el-input-number v-model="state.form.topSort" :disabled="viewMode" :min="0" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </el-scrollbar>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="show = false">取 消</el-button>
        <el-button v-if="!viewMode" :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<!--通知发布/编辑对话框-->
<script lang="ts" setup>
import { computed, reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import { noticeApi } from "@/api/modules/platform/notice";
import { noticeType, scopeType } from "@/utils/dict";
import mittBus from "@/utils/mittBus";
import { useNoticeStore } from "@/stores/modules/notice";
import SelectDept from "@/components/SelectDept/index.vue";
import SelectUser from "@/components/SelectUser/index.vue";
import RichTextEditor from "@/components/RichTextEditor/index.vue";

defineOptions({ name: "NoticeDialog" });

const noticeDialogFormRef = ref<FormInstance>();
const loading = ref(false);
// 编辑/查看模式详情获取期间的局部 loading（API 已关闭全屏遮罩）
const detailLoading = ref(false);
const viewMode = ref(true);
const show = ref(false);
const noticeStore = useNoticeStore();
const [state, reset] = useResettableReactive<{
  mode: OpenDialogType;
  form: Notice;
}>({
  mode: "add",
  form: {
    id: "",
    type: "ANNOUNCEMENT",
    title: "",
    content: "",
    routePath: "",
    scopeType: "ALL",
    deptIds: [],
    userIds: [],
    urgent: false,
    urgentExp: "",
    top: false,
    topSort: 0,
    enable: true
  }
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const dialogTitle = computed(() => (state.mode === "add" ? "发布通知" : state.mode === "update" ? "编辑通知" : "查看通知"));
// 编辑模式：类型与发布范围发布后不可变更，置灰处理；指定部门/人员选择器只读
const isEdit = computed(() => state.mode === "update");
//表单验证规则
const rules = reactive<FormRules<Notice>>({
  title: [{ required: true, trigger: "change", message: "请输入通知标题" }],
  type: [{ required: true, trigger: "change", message: "请选择通知类型" }],
  scopeType: [{ required: true, trigger: "change", message: "请选择发布范围" }],
  // 富文本编辑器内容为 HTML，去标签后为空视为未填写
  content: [
    {
      required: true,
      trigger: "change",
      validator: (_, value, callback) => {
        const text = (value || "").replace(/<[^>]+>/g, "").trim();
        if (!text) {
          callback(new Error("请输入通知内容"));
        } else {
          callback();
        }
      }
    }
  ],
  // 跳转路径选填；非空时必须以 / 开头，且仅含合法路由字符
  routePath: [
    {
      trigger: "change",
      validator: (_, value, callback) => {
        if (!value) {
          callback();
          return;
        }
        if (!/^\/[a-zA-Z0-9/_\-:]*$/.test(value)) {
          callback(new Error("跳转路径需以 / 开头，仅支持字母、数字、/、_、-、: 字符"));
        } else {
          callback();
        }
      }
    }
  ]
});
const onSubmit = () => {
  loading.value = true;
  noticeDialogFormRef.value?.validate(async valid => {
    if (valid) {
      // 自定义校验：消息类型不允许发布给全员
      if (state.form.type === "MESSAGE" && state.form.scopeType === "ALL") {
        loading.value = false;
        ElMessage.warning("消息类型通知不能发布给全员，请选择指定部门或指定人员");
        return;
      }
      // 提交前按发布范围/紧急状态清洗关联字段，避免无效字段传给后端
      const payload: Notice = { ...state.form };
      if (payload.scopeType === "ALL") {
        delete payload.deptIds;
        delete payload.userIds;
      } else if (payload.scopeType === "DEPT") {
        delete payload.userIds;
        if (!payload.deptIds?.length) {
          loading.value = false;
          ElMessage.warning("请选择指定部门");
          return;
        }
      } else if (payload.scopeType === "USER") {
        delete payload.deptIds;
        if (!payload.userIds?.length) {
          loading.value = false;
          ElMessage.warning("请选择指定人员");
          return;
        }
      }
      if (!payload.urgent) {
        delete payload.urgentExp;
      }
      // 未置顶或 topSort 被清空（null/undefined）时兜底为 0
      if (!payload.top || payload.topSort === null || payload.topSort === undefined) {
        payload.topSort = 0;
      }
      noticeApi()
        .addOrUpdate(payload)
        .then(() => {
          ElMessage.success(`${state.form.id ? "更新" : "发布"}成功！`);
          show.value = false;
          loading.value = false;
          emits("onDataChange");
          // 通知头部徽标立即刷新未读数
          mittBus.emit("noticeChange");
          noticeStore.fetchUnreadCount();
        })
        .catch(() => (loading.value = false));
    } else {
      loading.value = false;
    }
  });
};
const acceptParams = (params: NoticeDialogProps) => {
  viewMode.value = params.mode === "view";
  // reset 会将整个 state 重置回初始值（含 mode: "add"），必须先 reset 再赋 mode，否则编辑态被覆盖为发布态
  reset();
  state.mode = params.mode;
  if (params.mode !== "add") {
    // 先用列表数据（row）深拷贝回填，避免直接引用 ProTable 的响应式数据
    // 列表接口 getManagePageList 不返回 content、deptIds、userIds、urgentExp 等字段，
    // 需先调用 getDetail 获取完整数据，成功后再打开对话框（缺失字段由 reset 初始值兜底）
    Object.assign(state.form, deepClone(params.row ?? {}));
    if (params.row?.id) {
      // 先获取完整数据，成功后再显示对话框；API 已关闭全屏 loading，用局部 detailLoading 兜底状态
      detailLoading.value = true;
      noticeApi()
        .getDetail(params.row.id, params.mode === "update")
        .then(({ data: detail }) => {
          // 防竞态：请求期间已切换至其他通知（id 变化）时，忽略旧请求结果
          if (state.form.id === detail.id) {
            Object.assign(state.form, deepClone(detail));
            noticeDialogFormRef.value?.clearValidate();
            show.value = true;
          }
        })
        .catch(() => {
          // 获取详情失败：不打开对话框，避免展示不完整/空数据
          show.value = false;
          ElMessage.error("获取通知详情失败");
        })
        .finally(() => {
          detailLoading.value = false;
        });
    } else {
      noticeDialogFormRef.value?.clearValidate();
      show.value = true;
    }
  } else {
    noticeDialogFormRef.value?.clearValidate();
    show.value = true;
  }
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped>
/* 富文本内容校验失败时，编辑器容器边框变红（与 el-input 等校验失败风格一致） */
:deep(.el-form-item.is-error) .rich-text-editor {
  border-color: var(--el-color-danger);
}
</style>
