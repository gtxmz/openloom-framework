<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :indent="20"
      :pagination="false"
      :request-api="dyPageApi().getTree"
      row-key="id"
      title="动态页面列表"
      :row-class-name="tableRowClassName"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-button v-auth="SUPER_ADMIN" circle plain type="primary" @click="addDyPage()">
          <Icon icon="ep:plus" width="20" />
        </el-button>
        <el-tooltip :enterable="false" content="展开/折叠" effect="dark" placement="top">
          <el-button circle plain type="info" @click="toggleExpandAll()">
            <Icon icon="ep:sort" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <!-- 菜单图标 -->
      <template #icon="scope">
        <IconValue :icon="scope.row.icon || ''" style="position: relative; top: 3px" :size="20" />
      </template>
      <!-- 菜单操作 -->
      <template #operation="scope">
        <el-button
          v-auth="SUPER_ADMIN"
          class="minBtn"
          icon="Plus"
          link
          type="primary"
          @click="addDyPage(scope.row.id)"
          :disabled="!scope.row.isDir"
        />
        <el-button v-auth="SUPER_ADMIN" class="minBtn" icon="Edit" link type="primary" @click="editDyPage(scope.row)" />
        <el-tooltip :enterable="false" content="发布" effect="dark" placement="top">
          <span class="minBtn">
            <el-popconfirm
              :hide-after="0"
              :title="`确定发布页面[${scope.row.name}]？发布后立即对运行中的页面生效。`"
              width="260"
              :disabled="scope.row.isDir"
              @confirm="publishPage(scope.row)"
            >
              <template #reference>
                <el-button
                  v-auth="SUPER_ADMIN"
                  :disabled="scope.row.isDir"
                  :loading="publishingId === scope.row.id"
                  icon="Promotion"
                  link
                  type="primary"
                />
              </template>
            </el-popconfirm>
          </span>
        </el-tooltip>
        <el-tooltip :enterable="false" content="版本管理" effect="dark" placement="top">
          <span class="minBtn">
            <el-button
              v-auth="SUPER_ADMIN"
              :disabled="scope.row.isDir"
              class="minBtn"
              icon="Files"
              link
              type="primary"
              @click="openVersionDialog(scope.row)"
            />
          </span>
        </el-tooltip>
        <el-tooltip :enterable="false" content="分享" effect="dark" placement="top">
          <span class="minBtn">
            <el-button
              v-auth="SUPER_ADMIN"
              :disabled="scope.row.isDir"
              class="minBtn"
              icon="Share"
              link
              type="primary"
              @click="openShareDialog(scope.row)"
            />
          </span>
        </el-tooltip>
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除页面[${scope.row.name}]？`"
          width="200"
          @confirm="deletePage(scope.row.id)"
        >
          <template #reference>
            <span class="ml12 minBtn">
              <el-button v-auth="SUPER_ADMIN" :loading="deletingId === scope.row.id" icon="Delete" link type="danger" />
            </span>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>

    <!-- 选择新增类型对话框（第一步：类型，第二步：平台） -->
    <el-dialog
      v-model="typeDialogVisible"
      :title="addTypeStep === 'type' ? '新增' : '选择平台'"
      width="420px"
      draggable
      destroy-on-close
    >
      <!-- 第一步：选择新增类型 -->
      <template v-if="addTypeStep === 'type'">
        <div class="add-option-list">
          <div class="add-option" @click="onChooseAddType('page')">
            <Icon icon="mdi:view-grid-outline" width="22" class="add-option-icon" />
            <div class="add-option-body">
              <div class="add-option-title">动态页面</div>
              <div class="add-option-desc">通过拖拽组件可视化设计页面</div>
            </div>
            <Icon icon="ep:arrow-right" width="16" class="add-option-arrow" />
          </div>
          <div class="add-option" @click="onChooseAddType('folder')">
            <Icon icon="carbon:folder" width="22" class="add-option-icon folder" />
            <div class="add-option-body">
              <div class="add-option-title">文件夹</div>
              <div class="add-option-desc">创建文件夹用于归类管理动态页面</div>
            </div>
            <Icon icon="ep:arrow-right" width="16" class="add-option-arrow" />
          </div>
        </div>
      </template>
      <!-- 第二步：选择平台 -->
      <template v-else>
        <div class="platform-warning">
          <Icon icon="ep:warning" width="14" />
          平台类型一旦选定，后续无法修改
        </div>
        <div class="add-option-list">
          <div class="add-option" @click="onChoosePlatform('pc')">
            <Icon icon="ep:monitor" width="22" class="add-option-icon" />
            <div class="add-option-body">
              <div class="add-option-title">PC端</div>
              <div class="add-option-desc">仅 PC 端展示，无跨端优化，可选组件与属性更多</div>
            </div>
            <Icon icon="ep:arrow-right" width="16" class="add-option-arrow" />
          </div>
          <div class="add-option" @click="onChoosePlatform('mobile')">
            <Icon icon="ep:iphone" width="22" class="add-option-icon" />
            <div class="add-option-body">
              <div class="add-option-title">移动端</div>
              <div class="add-option-desc">仅移动端展示，无跨端优化，可选组件与属性更多</div>
            </div>
            <Icon icon="ep:arrow-right" width="16" class="add-option-arrow" />
          </div>
          <div class="add-option" @click="onChoosePlatform('all')">
            <Icon icon="mdi:devices" width="22" class="add-option-icon" />
            <div class="add-option-body">
              <div class="add-option-title">双平台</div>
              <div class="add-option-desc">一套开发兼容 PC 与移动端，两端展示效果不同；可选组件与属性较少，适合简单页面</div>
            </div>
            <Icon icon="ep:arrow-right" width="16" class="add-option-arrow" />
          </div>
        </div>
        <div class="platform-back">
          <el-button link @click="addTypeStep = 'type'">← 返回选择类型</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 分享设置对话框 -->
    <el-dialog v-model="shareDialogVisible" title="分享设置" width="500px" draggable destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="启用分享">
          <el-switch v-model="shareForm.shareable" />
        </el-form-item>
        <el-form-item label="需登录访问">
          <el-switch v-model="shareForm.shareLoginRequired" :disabled="!shareForm.shareable" />
        </el-form-item>
        <el-form-item label="分享地址">
          <el-input :model-value="shareUrl" readonly>
            <template #append>
              <el-button @click="copy2Clipboard(shareUrl)">复制</el-button>
            </template>
          </el-input>
          <div v-if="!shareForm.shareable" class="share-tip">分享已关闭，他人无法访问该地址</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="shareDialogVisible = false">取消</el-button>
        <el-button :loading="shareSubmitting" type="primary" @click="submitShare">确定</el-button>
      </template>
    </el-dialog>

    <!-- 新增/编辑文件夹对话框 -->
    <el-dialog
      v-model="folderDialogVisible"
      :title="editingFolderId ? '编辑文件夹' : '新增文件夹'"
      width="500px"
      draggable
      destroy-on-close
    >
      <el-form ref="folderFormRef" :model="folderForm" :rules="folderRules" label-width="80px">
        <el-form-item label="名称" prop="name">
          <el-input v-model="folderForm.name" placeholder="请输入文件夹名称" />
        </el-form-item>
        <el-form-item label="排序" prop="sort">
          <el-input-number v-model="folderForm.sort" :min="0" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="启用" prop="enable">
          <el-switch v-model="folderForm.enable" />
        </el-form-item>
        <el-form-item label="父级" prop="parentId">
          <SelectDynamicPage
            v-model="folderForm.parentId"
            dir
            :exclude-id="editingFolderId"
            placeholder="请选择父级文件夹（不选则为顶级）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="folderDialogVisible = false">取消</el-button>
        <el-button :loading="folderSubmitting" type="primary" @click="submitFolder">确定</el-button>
      </template>
    </el-dialog>

    <!-- 版本管理对话框 -->
    <VersionHistoryDialog
      v-model="versionDialogVisible"
      title="页面版本"
      :fetch-versions="fetchVersions"
      :restore="restoreVersion"
      :remove="deleteVersion"
      allow-delete
      :draft-update-time="versionPage?.draftUpdateTime"
      restore-scope-text="该版本的页面设计内容（Schema，含页面名称）将切为当前生效版本"
      keep-scope-text="草稿保留不动；父文件夹 / 排序 / 启用 / 分享设置等元数据、其他版本内容与 maxVersion 均不变"
      footer-tip="恢复仅把该版本的设计内容切为当前生效版本，草稿保留；当前生效版本不可删除，删除后版本号不会复用。"
      @changed="onVersionChanged"
    />
  </div>
</template>

<script lang="tsx" setup>
import { getEnv } from "@/config/env";
import { computed, reactive, ref } from "vue";
import type { FormInstance, FormRules } from "element-plus";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import ProTable from "@/components/ProTable/index.vue";
import SelectDynamicPage from "@/components/SelectDynamicPage/index.vue";
import { SUPER_ADMIN } from "@/config";
import { Icon } from "@iconify/vue/dist/offline";
import IconValue from "@/components/IconValue/index.vue";
import { hasPerms } from "@/utils/perms";
import { ElMessage } from "element-plus";
import mittBus from "@/utils/mittBus";
import { copy2Clipboard } from "@/utils/clipboard";
import { dyPageApi } from "@/api/modules/system/dyPage";
import VersionStatusTag from "@/components/VersionStatusTag/index.vue";
import VersionHistoryDialog from "@/components/VersionHistoryDialog/index.vue";

const proTableRef = ref<ProTableInstance>();
import { router } from "@/routers";
import type { DesignerPlatform } from "@/components/designer/types";
const deletingId = ref<string>();
const publishingId = ref<string>();
const changingStatusId = ref<string>();
let isExpandAll = false;
// 表格配置项
const columns = reactive<ColumnProps<DynamicPage>[]>([
  {
    prop: "name",
    label: "名称",
    align: "left",
    search: { el: "input" },
    minWidth: 280,
    fixed: "left",
    render: scope => (
      <span style="display: inline-flex; align-items: center; gap: 4px;">
        <div style="height: 12px" />
        <Icon icon={scope.row.isDir ? "carbon:folder" : "mdi:view-grid-outline"} width="18" />
        <span>{scope.row.name}</span>
      </span>
    )
  },
  {
    prop: "platform",
    label: "平台类型",
    width: 100,
    render: scope => {
      if (scope.row.isDir) return <></>;
      const map: Record<string, { type: "primary" | "success" | "warning"; label: string }> = {
        pc: { type: "primary", label: "PC端" },
        mobile: { type: "success", label: "移动端" },
        all: { type: "warning", label: "双平台" }
      };
      const item = map[scope.row.platform || ""];
      return item ? <el-tag type={item.type}>{item.label}</el-tag> : <></>;
    }
  },
  {
    prop: "version",
    label: "版本",
    width: 170,
    render: scope => {
      if (scope.row.isDir) return <></>;
      return (
        <VersionStatusTag
          version={scope.row.version}
          latestVersion={scope.row.latestVersion}
          hasDraft={scope.row.hasDraft}
        />
      );
    }
  },
  {
    prop: "shareable",
    label: "页面分享",
    width: 120,
    search: { el: "select" },
    enum: [
      { label: "启用", value: true },
      { label: "禁用", value: false }
    ],
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.shareable ? "禁用" : "启用"}页面[${scope.row.name}]的分享？`}
          onConfirm={() => setShareable(scope.row.id!, !scope.row.shareable, scope.row.shareLoginRequired)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(SUPER_ADMIN)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.shareable}
                active-value={true}
                inactive-value={false}
                disabled={!hasPerms(SUPER_ADMIN)}
                loading={scope.row.id === sharePageId.value && shareSubmitting.value}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  {
    prop: "shareLoginRequired",
    label: "登录访问",
    width: 120,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.shareLoginRequired ? "禁用" : "启用"}页面[${scope.row.name}]的登录访问限制？`}
          onConfirm={() => setShareable(scope.row.id!, scope.row.shareable, !scope.row.shareLoginRequired)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(SUPER_ADMIN)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.shareLoginRequired}
                active-value={true}
                inactive-value={false}
                disabled={!hasPerms(SUPER_ADMIN)}
                loading={scope.row.id === sharePageId.value && shareSubmitting.value}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  { prop: "sort", label: "排序", width: 80 },
  {
    prop: "enable",
    label: "启用",
    width: 80,
    search: { el: "select" },
    enum: [
      { label: "启用", value: true },
      { label: "禁用", value: false }
    ],
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "禁用" : "启用"}页面[${scope.row.name}]${scope.row.isDir ? "及其所有子页面？" : "?"}`}
          onConfirm={() => setEnable(scope.row)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(SUPER_ADMIN)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.enable}
                active-value={true}
                inactive-value={false}
                disabled={!hasPerms(SUPER_ADMIN)}
                loading={scope.row.id === changingStatusId.value}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  { prop: "operation", label: "操作", width: 170, fixed: "right" }
]);

// ==================== 新增类型选择 ====================
const typeDialogVisible = ref(false);
/** 对话框步骤：type 选择类型 / platform 选择平台 */
const addTypeStep = ref<"type" | "platform">("type");
let addPageParentId: string | undefined;

const addDyPage = (id?: string) => {
  addPageParentId = id;
  addTypeStep.value = "type";
  typeDialogVisible.value = true;
};

const onChooseAddType = (type: "page" | "folder") => {
  if (type === "page") {
    // 新增动态页面：先选择平台类型（pc / mobile / all）
    addTypeStep.value = "platform";
    return;
  }
  typeDialogVisible.value = false;
  editingFolderId.value = undefined;
  folderForm.value = { name: "", sort: 0, enable: true, parentId: addPageParentId || "" };
  folderDialogVisible.value = true;
};

/** 选择平台后跳转新增页面：/system/dyPage/add[/{parentId}]/{platform} */
const onChoosePlatform = (platform: DesignerPlatform) => {
  typeDialogVisible.value = false;
  router.push(`/system/dyPage/add${addPageParentId ? "/" + addPageParentId : ""}/${platform}`);
};

const tableRowClassName = ({ row }: { row: DynamicPage; rowIndex: number }) => {
  if (!row.enable) {
    return "table-row-disabled";
  }
  return "";
};

// ==================== 新增/编辑文件夹 ====================
const folderDialogVisible = ref(false);
const folderFormRef = ref<FormInstance>();
const folderSubmitting = ref(false);
const editingFolderId = ref<string | undefined>();
const folderForm = ref<{ name: string; sort: number; enable: boolean; parentId: string }>({
  name: "",
  sort: 0,
  enable: true,
  parentId: ""
});
const folderRules: FormRules = {
  name: [{ required: true, message: "请输入文件夹名称", trigger: "blur" }],
  sort: [{ required: true, message: "请输入排序", trigger: "blur" }],
  enable: [{ required: true, message: "请选择是否启用", trigger: "change" }]
};

const submitFolder = async () => {
  const valid = await folderFormRef.value?.validate().catch(() => false);
  if (!valid) return;
  folderSubmitting.value = true;
  try {
    const data: DynamicPage = {
      id: editingFolderId.value,
      name: folderForm.value.name,
      sort: folderForm.value.sort,
      enable: folderForm.value.enable,
      parentId: folderForm.value.parentId || undefined,
      shareable: false,
      shareLoginRequired: true,
      isDir: true
    };
    await dyPageApi().addOrUpdate(data);
    ElMessage.success(editingFolderId.value ? "文件夹更新成功" : "文件夹创建成功");
    folderDialogVisible.value = false;
    mittBus.emit("dyPageChange");
  } finally {
    folderSubmitting.value = false;
  }
};
const editDyPage = (page: DynamicPage) => {
  if (page.isDir) {
    editingFolderId.value = page.id;
    folderForm.value = {
      name: page.name,
      sort: page.sort ?? 0,
      enable: page.enable ?? true,
      parentId: page.parentId || ""
    };
    folderDialogVisible.value = true;
  } else {
    router.push(`/system/dyPage/edit/${page.id!}`);
  }
};
//展开/折叠所有行
const toggleExpandAll = () => {
  isExpandAll = !isExpandAll;
  proTableRef.value?.tableData.forEach(expandRow);
};
//展开/折叠指定行及其子行
const expandRow = (row: DynamicPage) => {
  if (row) {
    proTableRef.value?.element?.toggleRowExpansion(row, isExpandAll);
    if (row.children) {
      row.children.forEach(expandRow);
    }
  }
};
/** 发布：把草稿内容发布为新的当前生效版本（列表页仅传元数据，设计内容由后端取草稿/当前生效版本） */
const publishPage = (row: DynamicPage) => {
  publishingId.value = row.id;
  dyPageApi()
    .publish({ id: row.id, name: row.name, isDir: false, parentId: row.parentId, sort: row.sort, enable: row.enable })
    .then(res => {
      if (res.data === false) {
        ElMessage.info("内容未变化，无需发布");
      } else {
        ElMessage.success("发布成功");
      }
      proTableRef.value?.getTableList();
      mittBus.emit("dyPageChange");
    })
    .finally(() => {
      publishingId.value = undefined;
    });
};
const deletePage = (id: string) => {
  deletingId.value = id;
  dyPageApi()
    .delete(id)
    .then(() => {
      deletingId.value = "";
      mittBus.emit("dyPageChange");
    })
    .catch(() => (deletingId.value = ""));
};
const setEnable = (row: DynamicPage) => {
  changingStatusId.value = row.id;
  dyPageApi()
    .setEnable(row.id!, !row.enable)
    .then(() => {
      changingStatusId.value = "";
      ElMessage.success("更新成功");
      mittBus.emit("dyPageChange");
    })
    .catch(() => (changingStatusId.value = ""));
};
const setShareable = async (id: string, shareable: boolean, shareLoginRequired: boolean) => {
  sharePageId.value = id;
  shareForm.shareable = shareable;
  shareForm.shareLoginRequired = shareLoginRequired;
  await submitShare();
};

// ==================== 分享设置 ====================
const shareDialogVisible = ref(false);
const shareSubmitting = ref(false);
const sharePageId = ref("");
const shareForm = reactive({ shareable: false, shareLoginRequired: true });

// 分享地址：按当前页面地址判断路由模式（hash 带 #/，否则 history），部署 base 取环境变量 VITE_PUBLIC_PATH（与 vite base、http 请求同源）
const shareUrl = computed(() => {
  const isHashMode = location.hash.startsWith("#/");
  const base = (getEnv("VITE_PUBLIC_PATH") ?? "").replace(/\/+$/, "");
  return `${location.origin}${base}${isHashMode ? "/#/page/" : "/page/"}${sharePageId.value}`;
});

const openShareDialog = (row: DynamicPage) => {
  sharePageId.value = row.id!;
  shareForm.shareable = row.shareable ?? false;
  shareForm.shareLoginRequired = row.shareLoginRequired ?? true;
  shareDialogVisible.value = true;
};

const submitShare = async () => {
  shareSubmitting.value = true;
  try {
    await dyPageApi().setShare(sharePageId.value, shareForm.shareable, shareForm.shareLoginRequired);
    ElMessage.success("分享设置已保存");
    shareDialogVisible.value = false;
    mittBus.emit("dyPageChange");
  } finally {
    shareSubmitting.value = false;
    sharePageId.value = "";
  }
};

mittBus.on("dyPageChange", () => proTableRef.value?.getTableList());

// ==================== 版本管理 ====================
const versionDialogVisible = ref(false);
const versionPage = ref<DynamicPage>();

const openVersionDialog = (row: DynamicPage) => {
  versionPage.value = row;
  versionDialogVisible.value = true;
};

const fetchVersions = (pageNum: number, pageSize: number) =>
  dyPageApi().getVersions({ id: versionPage.value!.id!, pageNum, pageSize });

const restoreVersion = (version: number) => dyPageApi().restoreVersion(versionPage.value!.id!, version);

const deleteVersion = (version: number) => dyPageApi().deleteVersion(versionPage.value!.id!, version);

const onVersionChanged = () => {
  proTableRef.value?.getTableList();
  mittBus.emit("dyPageChange");
};
</script>
<style lang="scss" scoped>
:deep(.success-row) {
  --el-table-tr-bg-color: var(--el-color-success-light-9);
}
.add-option-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.add-option {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background-color 0.2s;

  &:hover {
    border-color: var(--el-color-primary);
    background-color: var(--el-color-primary-light-9);

    .add-option-arrow {
      color: var(--el-color-primary);
    }
  }
}
.add-option-icon {
  flex-shrink: 0;
  color: var(--el-color-primary);
}
.add-option-body {
  flex: 1;
  min-width: 0;
}
.add-option-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.add-option-desc {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}
.add-option-arrow {
  flex-shrink: 0;
  color: var(--el-text-color-placeholder);
  transition: color 0.2s;
}
.platform-warning {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-bottom: 14px;
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--el-color-warning);
  background-color: var(--el-color-warning-light-9);
}
.platform-back {
  text-align: center;
  margin-top: 14px;
}
.share-tip {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}
</style>
