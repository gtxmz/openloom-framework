<template>
  <el-dialog
    v-model="visible"
    :title="isEdit ? '编辑接口（配置类型）' : '新增接口（配置类型）'"
    width="700px"
    destroy-on-close
    draggable
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="formData" :rules="formRules" label-position="top" size="default">
      <el-form-item label="接口名称" prop="name">
        <el-input v-model="formData.name" placeholder="请输入接口名称，如：获取用户列表" />
      </el-form-item>

      <el-form-item label="接口地址" prop="url">
        <el-input v-model="formData.url" placeholder="支持 ${组件ID} 动态变量，如：/api/user/${userId}">
          <template #prepend>
            <el-select v-model="formData.method" style="width: 100px">
              <el-option label="GET" value="get" />
              <el-option label="POST" value="post" />
              <el-option label="PUT" value="put" />
              <el-option label="DELETE" value="delete" />
            </el-select>
          </template>
        </el-input>
      </el-form-item>

      <!-- 请求体配置：仅 POST/PUT 时显示 -->
      <template v-if="showBody">
        <el-form-item>
          <el-checkbox v-model="formData.paramsAsBody">使用调用方 params 作为请求体</el-checkbox>
          <div class="params-as-body-hint">
            开启后，调用 <code>callApi(id, params)</code> 时传入的
            <code>params</code> 将直接作为请求体发送，下方请求体配置将被忽略
          </div>
        </el-form-item>

        <template v-if="!formData.paramsAsBody">
          <el-form-item label="请求类型">
            <el-select v-model="formData.contentType" style="width: 100%">
              <el-option label="JSON" value="json" />
              <el-option label="Form Data" value="form-data" />
              <el-option label="X-WWW-Form-Urlencoded" value="x-www-form-urlencoded" />
              <el-option label="XML" value="xml" />
            </el-select>
          </el-form-item>

          <!-- JSON/XML 请求体：Monaco 编辑器 -->
          <el-form-item v-if="isMonacoBody" label="请求体">
            <div class="body-hint">支持 <code>${组件ID}</code> 和 <code>${组件ID.属性名}</code> 动态变量</div>
            <MonacoEditor
              v-model="formData.body"
              :language="formData.contentType === 'xml' ? 'xml' : 'json'"
              height="200"
              template-vars
              :completion-provider="bodyCompletionProvider"
            />
          </el-form-item>

          <!-- Form 键值对请求体：值输入带 ${组件ID} 候选 -->
          <el-form-item v-else label="请求参数">
            <div class="body-hint">值支持 <code>${组件ID}</code> 和 <code>${组件ID.属性名}</code> 动态变量</div>
            <KvEditor v-model="formData.formData" :value-fields="requestBodyFields" />
          </el-form-item>
        </template>
      </template>

      <!-- 缓存配置 -->
      <el-form-item label="缓存时长（秒）">
        <el-input-number
          v-model="formData.cacheDuration"
          :min="0"
          :step="1"
          :precision="0"
          controls-position="right"
          placeholder="空=全局默认"
          style="width: 180px"
        />
        <span class="cache-hint">为空时使用全局默认缓存时长，设为 0 禁用缓存</span>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="handleConfirm">确认</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { FormInstance, FormRules } from "element-plus";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import type { CompletionProviderConfig } from "@/components/MonacoEditor/index.vue";
import * as monaco from "@/components/MonacoEditor/monaco";
import KvEditor from "@/components/KvEditor/index.vue";
import type { ExpressionFieldOption } from "@/components/ExpressionInput/expressionInput";
import { useDesigner } from "../hooks/useDesigner";
import { flattenComponentList } from "../utils/componentTree";
import type { ApiDefinition } from "../types";

defineOptions({ name: "ApiDialog" });

const visible = defineModel<boolean>("visible", { default: false });

const props = defineProps<{
  /** 编辑时的初始数据 */
  initialData?: ApiDefinition | null;
  /** 是否为编辑模式 */
  isEdit?: boolean;
  /** 已有接口名称列表（用于重复校验） */
  existingNames?: string[];
}>();

const emit = defineEmits<{
  confirm: [data: Omit<ApiDefinition, "id" | "type" | "code">];
}>();

const formRef = ref<FormInstance>();

interface FormDataState {
  name: string;
  url: string;
  method: "get" | "post" | "put" | "delete";
  contentType: "json" | "form-data" | "x-www-form-urlencoded" | "xml";
  body: string;
  formData: Array<{ key: string; value: string }>;
  cacheDuration?: number;
  paramsAsBody: boolean;
}

const formData = ref<FormDataState>({
  name: "",
  url: "",
  method: "get",
  contentType: "json",
  body: "",
  formData: [{ key: "", value: "" }],
  cacheDuration: undefined,
  paramsAsBody: false
});

const formRules: FormRules = {
  name: [
    { required: true, message: "请输入接口名称", trigger: "blur" },
    {
      validator: (_rule: any, value: string, callback: any) => {
        if (value && props.existingNames?.includes(value.trim())) {
          callback(new Error("接口名称已存在，请修改"));
        } else {
          callback();
        }
      },
      trigger: "blur"
    }
  ],
  url: [{ required: true, message: "请输入接口地址", trigger: "blur" }]
};

/** 是否显示请求体配置 */
const showBody = computed(() => formData.value.method === "post" || formData.value.method === "put");

/** 是否使用 Monaco 编辑器编辑请求体 */
const isMonacoBody = computed(() => formData.value.contentType === "json" || formData.value.contentType === "xml");

const designerStore = useDesigner();
/** 扁平化组件清单（请求体模板变量候选来源，含标签/头部/底部子组件） */
const flatComponents = computed(() => flattenComponentList(designerStore.pageSchema.components, true));

/**
 * 键值对请求体的「值」候选
 *
 * 候选值写组件 ID 本身：ExpressionInput 的占位符模式把 "${" 作为起始标记，
 * 光标后输入的 token 不含 "${"，应用候选时会自动补 "}"，最终得到 `${组件ID}`。
 */
const requestBodyFields = computed<ExpressionFieldOption[]>(() =>
  flatComponents.value
    .filter(comp => !!comp.id)
    .map(comp => ({
      value: comp.id,
      label: comp.label || comp.type,
      group: "组件",
      description: comp.field ? `${comp.type} · ${comp.field}` : comp.type
    }))
);

/**
 * 请求体模板变量候选
 * <p>仅在 JSON/XML 请求体编辑器中启用：输入 `${` 后提示当前页面组件 ID，选中即补全为 `${组件ID}`；
 * 属性名（`${组件ID.属性名}`）输入点号后由用户自行填写，平台不限制具体属性。</p>
 */
const bodyCompletionProvider = computed<CompletionProviderConfig | undefined>(() => {
  if (!isMonacoBody.value) return undefined;
  const components = flatComponents.value;
  return {
    triggerCharacters: ["$", "{", "."],
    provideCompletionItems: (model, position) => {
      const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      if (!/\$\{[\w$]*$/.test(linePrefix)) return { suggestions: [] };
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn
      };
      return {
        suggestions: components.map((comp, index) => ({
          label: comp.id,
          kind: monaco.languages.CompletionItemKind.Variable,
          insertText: `${comp.id}}`,
          detail: comp.field ? `${comp.label || comp.type} · ${comp.field}` : comp.label || comp.type,
          documentation: {
            value: `组件 ID：\`${comp.id}\`\n\n类型：\`${comp.type}\`${comp.field ? `\n\n字段名：\`${comp.field}\`` : ""}\n\n取值写 \`\${${comp.id}}\`，取属性写 \`\${${comp.id}.属性名}\``
          },
          range,
          sortText: String(index).padStart(3, "0")
        }))
      };
    }
  };
});

/** 监听对话框打开，初始化表单数据 */
watch(visible, val => {
  if (val) {
    if (props.isEdit && props.initialData) {
      const d = props.initialData;
      formData.value = {
        name: d.name || "",
        url: d.url || "",
        method: d.method || "get",
        contentType: d.contentType || "json",
        body: d.body || "",
        formData: d.formData?.length ? d.formData.map(item => ({ ...item })) : [{ key: "", value: "" }],
        cacheDuration: d.cacheDuration,
        paramsAsBody: d.paramsAsBody ?? false
      };
    } else {
      formData.value = {
        name: "",
        url: "",
        method: "get",
        contentType: "json",
        body: "",
        formData: [{ key: "", value: "" }],
        cacheDuration: undefined,
        paramsAsBody: false
      };
    }
  }
});

async function handleConfirm() {
  if (!formRef.value) return;
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  const isPAB = showBody.value && formData.value.paramsAsBody;

  emit("confirm", {
    name: formData.value.name,
    url: formData.value.url,
    method: formData.value.method,
    contentType: showBody.value && !isPAB ? formData.value.contentType : undefined,
    body: showBody.value && !isPAB && isMonacoBody.value ? formData.value.body : undefined,
    formData: showBody.value && !isPAB && !isMonacoBody.value ? formData.value.formData.filter(r => r.key) : undefined,
    paramsAsBody: isPAB ? true : undefined,
    cacheDuration: formData.value.cacheDuration
  });
  visible.value = false;
}
</script>

<style scoped lang="scss">
.body-hint {
  font-size: 12px;
  color: #909399;
  margin-bottom: 8px;

  code {
    color: #409eff;
    background: #ecf5ff;
    padding: 0 4px;
    border-radius: 2px;
    font-size: 11px;
  }
}

.params-as-body-hint {
  font-size: 12px;
  color: #909399;
  margin-top: 6px;
  line-height: 1.6;

  code {
    color: #409eff;
    background: #ecf5ff;
    padding: 0 4px;
    border-radius: 2px;
    font-size: 11px;
  }
}

.cache-hint {
  font-size: 12px;
  color: #909399;
  margin-left: 12px;
  line-height: 32px;
}
</style>
