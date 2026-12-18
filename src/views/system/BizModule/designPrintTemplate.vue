<template>
  <div class="design-print-template">
    <!-- 打印模板列表 -->
    <div class="template-section">
      <ProTable
        ref="tableRef"
        :columns="columns"
        :pagination="false"
        :request-api="requestApi"
        :show-search="false"
        :tool-button="['refresh']"
        highlight-current-row
        @row-dblclick="onDesignRowDblClick"
      >
        <template #tableHeader>
          <span class="section-label">打印模板</span>
          <el-button v-if="!viewOnly" type="primary" circle plain @click="openCreateDialog">
            <Icon icon="ep:plus" width="20" />
          </el-button>
          <el-tooltip v-if="!viewOnly" :enterable="false" content="导入模板（.json）" effect="dark" placement="top">
            <el-button :loading="importing" circle plain @click="triggerImport">
              <Icon icon="ep:upload" width="18" />
            </el-button>
          </el-tooltip>
          <input
            v-if="!viewOnly"
            ref="importInput"
            class="import-input"
            type="file"
            accept=".json,application/json"
            @change="onImportFile"
          />
        </template>
      </ProTable>
    </div>

    <!-- 打印模板设计器（全屏对话框） -->
    <el-dialog
      v-model="designerVisible"
      class="designer-fullscreen-dialog"
      append-to-body
      fullscreen
      destroy-on-close
      :close-on-click-modal="false"
    >
      <template #header>
        <span class="designer-dialog-title">设计打印模板：{{ designerTitle }}</span>
      </template>
      <div v-if="editingHistoryVersion" class="designer-alerts">
        <el-alert
          type="warning"
          :closable="false"
          show-icon
          :title="`基于历史版本 v${historyVersion} 编辑，保存将生成新版本；当前生效 v${designerTarget?.version ?? 0} 不变`"
        />
      </div>
      <div class="designer-body">
        <PrintTemplateDesigner
          v-if="designerVisible"
          :doc="designerDoc"
          :data-model="designerDataModel"
          :model-id="designerTarget?.modelId"
          :paper-size="designerPaper.paperSize"
          :orientation="designerPaper.orientation"
          :margins="designerPaper.margins"
          @save="onDesignerSave"
        />
      </div>
    </el-dialog>

    <!-- 新增/编辑模板元信息对话框 -->
    <el-dialog
      v-model="formVisible"
      :title="formTitle"
      append-to-body
      width="560px"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="模板名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入模板名称" />
        </el-form-item>
        <el-form-item label="模板编码" prop="code">
          <el-input v-model="form.code" placeholder="请输入模板编码（业务内唯一）" />
        </el-form-item>
        <el-form-item label="关联数据模型" prop="modelId">
          <el-select v-model="form.modelId" clearable placeholder="请选择主表数据模型" style="width: 100%">
            <el-option v-for="item in mainModelOptions" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
          <div class="form-tip">设计器字段树按该模型的主表字段与子表明细生成；独立模板可不绑定</div>
        </el-form-item>
        <el-form-item label="纸张尺寸" prop="paperSize">
          <el-select v-model="form.paperSize" style="width: 100%">
            <el-option v-for="item in paperSizeOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="纸张方向" prop="orientation">
          <el-radio-group v-model="form.orientation">
            <el-radio value="portrait">纵向</el-radio>
            <el-radio value="landscape">横向</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="页边距(mm)" prop="margins">
          <el-input v-model="marginsText" placeholder="上,右,下,左，如 15,15,15,15" />
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="请输入描述" />
        </el-form-item>
        <el-form-item label="是否启用" prop="enable">
          <el-switch v-model="form.enable" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formSaving" @click="saveTemplate">确定</el-button>
      </template>
    </el-dialog>

    <!-- 版本管理对话框（查看 / 恢复 / 删除 / 基于历史版本编辑） -->
    <VersionHistoryDialog
      v-model="versionDialogVisible"
      title="打印模板版本"
      :fetch-versions="fetchTemplateVersions"
      :restore="restoreTemplateVersion"
      :remove="deleteTemplateVersion"
      :allow-edit="!viewOnly"
      allow-delete
      show-description
      restore-scope-text="该版本的模板设计内容（Univer 工作簿快照、单元格绑定与明细扩展配置）将写回主表并成为当前生效版本"
      keep-scope-text="不新增版本号（当前生效版本直接切到目标版本）；其他版本内容与版本说明、maxVersion 均不变"
      footer-tip="恢复会重放完整校验（模板存在、关联模型存在）；当前生效版本不可删除。"
      @edit="onVersionEdit"
      @changed="refreshTable"
    />

    <!-- 绑定配置对话框（流程节点 / 工作流） -->
    <PrintTemplateBindDialog v-model="bindVisible" :business-id="props.businessId" :template="bindTarget" />
  </div>
</template>

<script lang="tsx" setup>
import { computed, reactive, ref, h, onMounted } from "vue";
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import VersionHistoryDialog from "@/components/VersionHistoryDialog/index.vue";
import VersionStatusTag from "@/components/VersionStatusTag/index.vue";
import PrintTemplateDesigner from "./printTemplate/PrintTemplateDesigner.vue";
import PrintTemplateBindDialog from "./printTemplate/PrintTemplateBindDialog.vue";
import type { DataModel } from "@/components/WorkflowEditor/types";
import { bizDesignApi } from "@/api/modules/system/bizDesign";
import { deepClone } from "@/utils/dataUtil";
import { Icon } from "@iconify/vue/offline";

defineOptions({ name: "BizDesignPrintTemplate" });

const props = defineProps<{ businessId: string; moduleSystem?: boolean }>();

// 系统模块内打印模板只读：新增/编辑/设计入口隐藏，版本管理保留查看
const viewOnly = computed(() => props.moduleSystem === true);

const tableRef = ref<ProTableInstance>();
const allTemplates = ref<BizPrintTemplate[]>([]);
/** 当前业务的数据模型（主表 + 子表），用于关联模型下拉与设计器字段树 */
const bizModels = ref<BizDataModel[]>([]);
const mainModelOptions = computed(() => bizModels.value.filter(m => m.modelType === "main"));

const paperSizeOptions = [
  { value: "A4", label: "A4（210 × 297 mm）" },
  { value: "A5", label: "A5（148 × 210 mm）" },
  { value: "B5", label: "B5（176 × 250 mm）" },
  { value: "CUSTOM", label: "自定义" }
];

/** 列表请求（不分页，直接按业务查询） */
const requestApi = async () => {
  const res = await bizDesignApi().getPrintTemplateList(props.businessId);
  allTemplates.value = res.data ?? [];
  return { data: allTemplates.value };
};

const refreshTable = () => tableRef.value?.getTableList();

/** 模型ID → 模型名称 */
const modelNameOf = (modelId?: string) => {
  if (!modelId) return "未关联";
  return bizModels.value.find(m => m.id === modelId)?.name ?? "-";
};

const renderEnable = (scope: { row: BizPrintTemplate }) => (
  <el-tag type={scope.row.enable ? "success" : "danger"}>{scope.row.enable ? "启用" : "禁用"}</el-tag>
);

const columns = reactive<ColumnProps<BizPrintTemplate>[]>([
  { prop: "name", label: "模板名称", minWidth: 150 },
  { prop: "code", label: "模板编码", minWidth: 150 },
  { prop: "modelId", label: "关联模型", minWidth: 140, render: scope => <span>{modelNameOf(scope.row.modelId)}</span> },
  {
    prop: "version",
    label: "版本",
    width: 170,
    render: scope => <VersionStatusTag version={scope.row.version} latestVersion={scope.row.latestVersion} />
  },
  { prop: "description", label: "描述", minWidth: 160, showOverflowTooltip: true },
  { prop: "enable", label: "状态", width: 90, render: renderEnable },
  {
    prop: "operation",
    label: "操作",
    width: 230,
    fixed: "right",
    render: scope => {
      if (viewOnly.value) {
        return (
          <>
            <el-tooltip enterable={false} content="导出模板" effect="dark" placement="top">
              <el-button class="minBtn" icon="Download" link type="primary" onClick={() => exportTemplate(scope.row)} />
            </el-tooltip>
            <el-tooltip enterable={false} content="版本管理" effect="dark" placement="top">
              <el-button class="minBtn" icon="Files" link type="primary" onClick={() => openVersionDialog(scope.row)} />
            </el-tooltip>
          </>
        );
      }
      return (
        <>
          <el-tooltip enterable={false} content="设计" effect="dark" placement="top">
            <el-button class="minBtn" icon="MagicStick" link type="warning" onClick={() => onDesignRowDblClick(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="版本管理" effect="dark" placement="top">
            <el-button class="minBtn" icon="Files" link type="primary" onClick={() => openVersionDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="绑定场景" effect="dark" placement="top">
            <el-button class="minBtn" icon="Connection" link type="primary" onClick={() => openBindDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="编辑" effect="dark" placement="top">
            <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => openEditDialog(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="导出模板" effect="dark" placement="top">
            <el-button class="minBtn" icon="Download" link type="primary" onClick={() => exportTemplate(scope.row)} />
          </el-tooltip>
          <el-tooltip enterable={false} content="删除" effect="dark" placement="top">
            <el-button class="minBtn" icon="Delete" link type="danger" onClick={() => removeTemplate(scope.row)} />
          </el-tooltip>
        </>
      );
    }
  }
]);

// ===================== 新增 / 编辑元信息 =====================

const formVisible = ref(false);
const formSaving = ref(false);
const formRef = ref<FormInstance>();
const formMode = ref<"create" | "edit">("create");
const formTitle = computed(() => (formMode.value === "create" ? "新增打印模板" : "编辑打印模板"));
const form = reactive<BizPrintTemplate>(createEmptyForm());
/** 页边距编辑文本（上,右,下,左） */
const marginsText = ref("15,15,15,15");

const rules: FormRules = {
  name: [{ required: true, message: "请输入模板名称", trigger: "blur" }],
  code: [{ required: true, message: "请输入模板编码", trigger: "blur" }]
};

function createEmptyForm(): BizPrintTemplate {
  return {
    id: "",
    name: "",
    code: "",
    modelId: undefined,
    template: undefined,
    paperSize: "A4",
    orientation: "portrait",
    margins: "",
    description: "",
    enable: true,
    version: 0
  };
}

/** 页边距 JSON → 编辑文本 */
const marginsToText = (margins?: string) => {
  if (!margins) return "15,15,15,15";
  try {
    const obj = JSON.parse(margins);
    return [obj.top, obj.right, obj.bottom, obj.left].map((v: any) => (v ?? 15)).join(",");
  } catch {
    return "15,15,15,15";
  }
};

/** 编辑文本 → 页边距 JSON */
const textToMargins = (text: string) => {
  const parts = text.split(/[,，\s]+/).filter(Boolean).map(Number);
  const [top, right, bottom, left] = [parts[0] ?? 15, parts[1] ?? 15, parts[2] ?? 15, parts[3] ?? 15];
  return JSON.stringify({ top, right, bottom, left });
};

const openCreateDialog = () => {
  formMode.value = "create";
  Object.assign(form, createEmptyForm());
  marginsText.value = "15,15,15,15";
  formVisible.value = true;
};

const openEditDialog = (row: BizPrintTemplate) => {
  formMode.value = "edit";
  Object.assign(form, deepClone(row));
  marginsText.value = marginsToText(row.margins);
  formVisible.value = true;
};

const saveTemplate = () => {
  formRef.value?.validate(valid => {
    if (!valid) return;
    formSaving.value = true;
    form.businessId = props.businessId;
    form.margins = textToMargins(marginsText.value);
    // 编辑元信息不携带模板内容（后端保留原内容与版本快照）
    const payload = deepClone(form);
    if (formMode.value === "edit") {
      payload.template = undefined;
    }
    bizDesignApi()
      .addOrUpdatePrintTemplate(payload)
      .then(() => {
        ElMessage.success(formMode.value === "create" ? "新增成功！" : "更新成功！");
        formVisible.value = false;
        refreshTable();
      })
      .finally(() => (formSaving.value = false));
  });
};

const removeTemplate = (row: BizPrintTemplate) => {
  ElMessageBox.confirm(`确定删除打印模板「${row.name}」吗？删除后不可恢复。`, "删除确认", {
    confirmButtonText: "删除",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => bizDesignApi().deletePrintTemplate(row.id))
    .then(() => {
      ElMessage.success("已删除");
      refreshTable();
    })
    .catch(() => undefined);
};

// ===================== 导入 / 导出 =====================

/** 导入文件选择器 */
const importInput = ref<HTMLInputElement>();
const importing = ref(false);

const triggerImport = () => importInput.value?.click();

/** 导出单个模板（不含关联模型与绑定关系：两者都与当前环境 ID 绑定） */
const exportTemplate = (row: BizPrintTemplate) => {
  const payload = {
    kind: "openloom-print-template",
    exportVersion: 1,
    template: {
      name: row.name,
      code: row.code,
      paperSize: row.paperSize,
      orientation: row.orientation,
      margins: row.margins,
      description: row.description,
      template: row.template
    }
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${row.code || "print-template"}-v${row.version ?? 0}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  ElMessage.success("模板已导出");
};

/** 导入模板：编码冲突自动追加后缀，模型需导入后重新关联 */
const onImportFile = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  importing.value = true;
  try {
    const parsed = JSON.parse(await file.text());
    const source = parsed?.template ?? parsed;
    if (!source || typeof source !== "object" || !source.name || !source.code) {
      ElMessage.error("文件格式不正确：缺少模板名称或编码");
      return;
    }
    const existingCodes = new Set(allTemplates.value.map(item => item.code));
    const codeConflict = existingCodes.has(String(source.code));
    let code = String(source.code);
    if (codeConflict) {
      code = `${source.code}_copy`;
      let index = 2;
      while (existingCodes.has(code)) code = `${source.code}_copy${index++}`;
    }
    const entity: BizPrintTemplate = {
      ...createEmptyForm(),
      name: `${source.name}${codeConflict ? "（导入）" : ""}`,
      code,
      paperSize: source.paperSize || "A4",
      orientation: source.orientation || "portrait",
      margins: source.margins || "",
      description: source.description || "",
      template: source.template,
      businessId: props.businessId,
      enable: true
    };
    await bizDesignApi().addOrUpdatePrintTemplate(entity);
    await refreshTable();
    ElMessage.success("导入成功，请关联数据模型后使用");
    const created = allTemplates.value.find(item => item.code === code);
    if (created) openEditDialog(created);
  } catch (error) {
    ElMessage.error("导入失败：文件不是有效的模板 JSON");
  } finally {
    importing.value = false;
  }
};

// ===================== 设计器 =====================

const designerVisible = ref(false);
const designerTarget = ref<BizPrintTemplate>();
const designerTitle = ref("");
/** 设计器载入的模板文档 JSON（Univer 工作簿快照 + 单元格绑定 + 明细扩展） */
const designerDoc = ref("");
const designerDataModel = ref<DataModel[]>([]);
const designerPaper = reactive({ paperSize: "A4", orientation: "portrait", margins: "" });
/** 历史版本编辑目标（非空时保存只能生成新版本） */
const historyVersion = ref(0);
const editingHistoryVersion = computed(() => historyVersion.value > 0 && historyVersion.value !== (designerTarget.value?.version ?? 0));

/** 加载业务数据模型（主表模型字段 + 子表模型作为 OBJECT 节点嵌套） */
const loadBizModels = async () => {
  const res = await bizDesignApi().getDataModelList(props.businessId);
  bizModels.value = res.data ?? [];
};

/** 按主表模型构造设计器字段树：主表字段 + 子表节点（fieldKey=子模型 code） */
const buildDataModelTree = async (mainModelId?: string): Promise<DataModel[]> => {
  if (!mainModelId) return [];
  const visited = new Set<string>([mainModelId]);
  const fieldRes = await bizDesignApi().getModelFieldList({ modelId: mainModelId });
  const tree = toDataModelNodes(fieldRes.data ?? []);
  const subModels = bizModels.value.filter(m => m.modelType === "sub" && m.mainModelId === mainModelId);
  for (const sub of subModels) {
    visited.add(sub.id);
    const subFieldRes = await bizDesignApi().getModelFieldList({ modelId: sub.id });
    tree.push({
      id: sub.id,
      fieldKey: sub.code,
      label: sub.name,
      type: "OBJECT",
      subTable: true,
      relation: sub.relation,
      children: toDataModelNodes(subFieldRes.data ?? [])
    } as DataModel);
  }
  return tree;
};

/** 字段列表 → 设计器字段树节点（隐藏字段不出现；OBJECT 引用字段不递归展开） */
const toDataModelNodes = (fields: BizDataModelField[]): DataModel[] =>
  fields
    .filter(field => !field.hidden)
    .map(field => ({
      id: field.id ?? `virtual_${field.fieldKey}`,
      fieldKey: field.fieldKey,
      label: field.name,
      type: field.type
    }));

/** 打开设计器：row 为列表行；version > 0 时载入指定历史版本内容 */
const openDesigner = async (row: BizPrintTemplate, version = 0) => {
  await loadBizModels();
  designerTarget.value = deepClone(row);
  designerTitle.value = row.name;
  historyVersion.value = version;
  designerPaper.paperSize = row.paperSize || "A4";
  designerPaper.orientation = row.orientation || "portrait";
  designerPaper.margins = row.margins || "";
  if (version > 0 && version !== row.version) {
    // 历史版本内容按编码+版本号读取
    const res = await bizDesignApi().getPrintTemplateByCode({ businessId: props.businessId, code: row.code, version });
    designerDoc.value = res.data ?? "";
  } else {
    designerDoc.value = row.template ?? "";
  }
  designerDataModel.value = await buildDataModelTree(row.modelId);
  designerVisible.value = true;
};

const onDesignRowDblClick = (row: BizPrintTemplate) => {
  if (viewOnly.value) return;
  openDesigner(row);
};

/** 设计器保存：doc 为序列化后的模板文档 */
const onDesignerSave = (payload: { doc: string; paperSize: string; orientation: string; margins: string }) => {
  const target = designerTarget.value;
  if (!target) return;
  const apply = (asNewVersion: boolean, description?: string) => {
    target.template = payload.doc;
    target.paperSize = payload.paperSize;
    target.orientation = payload.orientation;
    target.margins = payload.margins;
    target.businessId = props.businessId;
    target.versionDescription = description;
    const request = asNewVersion
      ? bizDesignApi().savePrintTemplateAsNewVersion(target)
      : bizDesignApi().addOrUpdatePrintTemplate(target);
    return request.then(() => {
      ElMessage.success(asNewVersion ? "已保存为新版本！" : "已更新当前版本！");
      designerVisible.value = false;
      refreshTable();
    });
  };

  // 历史版本编辑只能生成新版本
  if (editingHistoryVersion.value) {
    ElMessageBox.prompt("请输入版本说明（可空）", "保存为新版本", {
      confirmButtonText: "保存",
      cancelButtonText: "取消",
      inputPlaceholder: "本次修改说明"
    })
      .then(({ value }) => apply(true, value || undefined))
      .catch(() => undefined);
    return;
  }

  ElMessageBox({
    title: "保存方式",
    message: h("div", { style: "line-height: 1.8" }, [
      h("div", "更新当前版本：覆盖当前生效内容，版本号不变，已绑定该版本的场景立即使用新内容。"),
      h("div", "保存为新版本：生成新版本号并切为当前生效，历史版本内容保持不变。")
    ]),
    showCancelButton: true,
    showClose: true,
    distinguishCancelAndClose: true,
    confirmButtonText: "更新当前版本",
    cancelButtonText: "保存为新版本",
    type: "warning"
  })
    .then(() => apply(false))
    .catch(action => {
      if (action !== "cancel") return;
      ElMessageBox.prompt("请输入版本说明（可空）", "保存为新版本", {
        confirmButtonText: "保存",
        cancelButtonText: "取消",
        inputPlaceholder: "本次修改说明"
      })
        .then(({ value }) => apply(true, value || undefined))
        .catch(() => undefined);
    });
};

// ===================== 版本管理 =====================

const versionDialogVisible = ref(false);
const versionTarget = ref<BizPrintTemplate>();

const openVersionDialog = (row: BizPrintTemplate) => {
  versionTarget.value = deepClone(row);
  versionDialogVisible.value = true;
};

const fetchTemplateVersions = (pageNum: number, pageSize: number) =>
  bizDesignApi().getPrintTemplateVersions({ templateId: versionTarget.value!.id, pageNum, pageSize });

const restoreTemplateVersion = (version: number) =>
  bizDesignApi().restorePrintTemplateVersion(versionTarget.value!.id, version);

const deleteTemplateVersion = (version: number) =>
  bizDesignApi().deletePrintTemplateVersion(versionTarget.value!.id, version);

/** 基于历史版本编辑：设计器载入该版本内容，保存只允许生成新版本 */
const onVersionEdit = (row: { version: number }) => {
  const target = versionTarget.value;
  if (!target) return;
  versionDialogVisible.value = false;
  openDesigner(target, row.version);
};

// ===================== 绑定场景 =====================

const bindVisible = ref(false);
const bindTarget = ref<BizPrintTemplate>();

const openBindDialog = (row: BizPrintTemplate) => {
  bindTarget.value = deepClone(row);
  bindVisible.value = true;
};

/** 页面加载即拉取数据模型：列表「关联模型」列与新增/编辑对话框下拉都依赖它 */
onMounted(async () => {
  await loadBizModels();
  refreshTable();
});
</script>

<style lang="scss" scoped>
.design-print-template {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  gap: var(--element-spacing);

  .template-section {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .section-label {
    display: inline-flex;
    align-items: center;
    height: 32px;
    margin-right: 12px;
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .import-input {
    display: none;
  }

  .form-tip {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}
</style>

<style lang="scss">
/* 全屏弹窗：标题固定、内容区撑满剩余高度（is-fullscreen 自身 height:100%，改为 flex 列布局） */
.el-overlay-dialog > .el-dialog.designer-fullscreen-dialog {
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;

  .el-dialog__header {
    flex: none;
    padding: 16px;
  }

  .el-dialog__body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 0;
    overflow: hidden;
  }

  /* 弹窗通过 append-to-body 挂到 body，scoped 样式无法命中，高度链必须在这里定义：
     内容区是 flex 列容器，设计区占满剩余高度，避免固定 vh 扣减导致底部空白/溢出 */
  .designer-alerts {
    flex: none;
    padding: 0 12px 8px;
  }

  .designer-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 0 12px 12px;
  }

  .designer-dialog-title {
    font-size: 15px;
    font-weight: 600;
  }
}
</style>
