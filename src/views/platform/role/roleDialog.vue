<template>
  <el-dialog
    v-model="state.dialog.show"
    :title="state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看'"
    destroy-on-close
    draggable
    width="769px"
  >
    <el-form ref="roleDialogFormRef" :model="state.form" :rules="rules" label-width="100px">
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item prop="code">
            <template #label>
              <span class="icon-container">角色编号<IconHelp content="角色编号是工作流等配置的引用键，创建后不可修改" /></span>
            </template>
            <el-input v-model="state.form.code" :disabled="viewMode || !!state.form.id" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="角色名称" prop="name">
            <el-input v-model="state.form.name" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="启用" prop="enable">
            <el-switch v-model="state.form.enable" :active-value="true" :disabled="viewMode" :inactive-value="false" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="通用角色" prop="global">
            <el-switch v-model="state.form.global" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="显示顺序" prop="sort">
            <el-input-number v-model="state.form.sort" :disabled="viewMode" :max="9999990" :min="0" :step="10" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-tabs v-model="activeTab" class="role-perm-tabs">
        <el-tab-pane label="菜单授权" name="menu">
          <el-row :gutter="20">
            <el-col :span="18">
              <el-form-item label="菜单" prop="menus">
                <template #label>
                  <span class="icon-container"> 菜单<IconHelp>拥有了下级菜单则自动具备上级菜单的权限</IconHelp> </span>
                </template>
                <div class="menu-platform-bar">
                  <el-switch
                    :model-value="menuPlatform === 'PC'"
                    active-text="电脑端"
                    inactive-text="移动端"
                    class="platform-switch"
                    inline-prompt
                    @update:model-value="onMenuPlatformUpdate"
                  />
                  <span class="menu-platform-count">
                    电脑端 {{ count("menuList", "PC") }} 项 · 移动端 {{ count("menuList", "MOBILE") }} 项
                  </span>
                </div>
                <el-tree-select
                  v-model="selectedMenuList"
                  :check-strictly="!menuLinkage"
                  :data="platformTree"
                  :disabled="viewMode"
                  :loading="state.menuDataLoading"
                  :props="{ label: 'name' }"
                  check-on-click-node
                  clearable
                  collapse-tags
                  collapse-tags-tooltip
                  filterable
                  multiple
                  node-key="id"
                  show-checkbox
                  tag-type="primary"
                />
              </el-form-item>
            </el-col>
            <el-col :span="6">
              <el-form-item label="父子联动">
                <el-switch v-model="menuLinkage" disabled />
              </el-form-item>
            </el-col>
          </el-row>
        </el-tab-pane>
        <el-tab-pane label="资源授权" name="res">
          <el-row :gutter="20">
            <el-col :span="10">
              <el-form-item label="资源" prop="res">
                <template #label>
                  <span class="icon-container">
                    资源<IconHelp>拥有了上级资源则默认具备其所有下级的权限<br />可在[包含下级]字段去做调整</IconHelp>
                  </span>
                </template>
                <el-tree-select
                  v-model="state.form.resList"
                  :check-strictly="!resLinkage"
                  :data="state.resData"
                  :disabled="viewMode"
                  :loading="state.resDataLoading"
                  :props="{ label: 'name' }"
                  check-on-click-node
                  clearable
                  collapse-tags
                  collapse-tags-tooltip
                  filterable
                  multiple
                  node-key="id"
                  show-checkbox
                  tag-type="primary"
                  @check-change="checkChange"
                />
              </el-form-item>
            </el-col>
            <el-col :span="6">
              <el-form-item label="父子联动">
                <el-switch v-model="resLinkage" disabled />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="包含下级">
                <el-select
                  v-model="state.form.resIncludeSubList"
                  :disabled="viewMode"
                  collapse-tags
                  collapse-tags-tooltip
                  filterable
                  multiple
                  tag-type="primary"
                >
                  <el-option
                    v-for="item in resList.filter((i: { id: any }) => state.form.resList?.includes(i.id))"
                    :key="item.id"
                    :label="item.name"
                    :value="item.id"
                  />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
        </el-tab-pane>
        <el-tab-pane label="业务权限" name="biz">
          <div class="role-biz-filter">
            <el-select
              v-model="bizFilterModuleId"
              clearable
              filterable
              placeholder="请选择模块"
              class="role-biz-filter__item"
              @change="handleBizFilterModuleChange"
            >
              <el-option v-for="item in bizPermList" :key="item.id" :label="item.name" :value="item.id" />
            </el-select>
            <el-select
              v-model="bizFilterBusinessId"
              :disabled="!bizFilterModuleId"
              :placeholder="bizFilterModuleId ? '请选择业务' : '请先选择模块'"
              clearable
              filterable
              class="role-biz-filter__item"
            >
              <el-option v-for="item in bizFilterBusinessOptions" :key="item.id" :label="item.name" :value="item.id" />
            </el-select>
          </div>
          <el-table v-loading="bizPermLoading" :data="bizPermTable" :empty-text="bizTableEmptyText" max-height="300">
            <el-table-column label="模块" min-width="180" prop="modulePath" show-overflow-tooltip />
            <el-table-column label="业务" min-width="140" prop="businessName" show-overflow-tooltip />
            <el-table-column align="center" label="列表" width="70">
              <template #default="{ row }">
                <el-checkbox
                  :disabled="viewMode"
                  :model-value="hasBizPerm(row as BizPermRow, 'page')"
                  @change="toggleBizPerm(row as BizPermRow, 'page', $event as CheckboxValueType)"
                />
              </template>
            </el-table-column>
            <el-table-column align="center" label="详情" width="70">
              <template #default="{ row }">
                <el-checkbox
                  :disabled="viewMode"
                  :model-value="hasBizPerm(row as BizPermRow, 'get')"
                  @change="toggleBizPerm(row as BizPermRow, 'get', $event as CheckboxValueType)"
                />
              </template>
            </el-table-column>
            <el-table-column align="center" label="发起" width="70">
              <template #default="{ row }">
                <el-checkbox
                  :disabled="viewMode"
                  :model-value="hasBizPerm(row as BizPermRow, 'start')"
                  @change="toggleBizPerm(row as BizPermRow, 'start', $event as CheckboxValueType)"
                />
              </template>
            </el-table-column>
            <el-table-column align="center" label="编辑" width="70">
              <template #default="{ row }">
                <el-checkbox
                  :disabled="viewMode"
                  :model-value="hasBizPerm(row as BizPermRow, 'flowEdit')"
                  @change="toggleBizPerm(row as BizPermRow, 'flowEdit', $event as CheckboxValueType)"
                />
              </template>
            </el-table-column>
            <el-table-column align="center" label="删除" width="70">
              <template #default="{ row }">
                <el-checkbox
                  :disabled="viewMode"
                  :model-value="hasBizPerm(row as BizPermRow, 'delete')"
                  @change="toggleBizPerm(row as BizPermRow, 'delete', $event as CheckboxValueType)"
                />
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
      <el-row :gutter="20">
        <el-col :span="24">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="state.form.remark" :disabled="viewMode" :rows="3" type="textarea" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="state.dialog.show = false">取 消</el-button>
        <el-button v-if="!viewMode" :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElTreeSelect, FormInstance, FormRules, type CheckboxValueType } from "element-plus";
import { menuApi } from "@/api/modules/system/menu";
import { RoleDialogProps, RoleBizPermNode, RoleBizPermBusiness, RoleType } from "@/typings/platform/role";
import { roleApi } from "@/api/modules/platform/role";
import { resApi } from "@/api/modules/platform/res";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { usePlatformMenuSelection } from "@/hooks/usePlatformMenuSelection";
import { deepClone } from "@/utils/dataUtil";
import type { BizPermType } from "@/utils/perms";
import IconHelp from "@/components/IconHelp/index.vue";

const roleDialogFormRef = ref<FormInstance>();
const [state, reset] = useResettableReactive<RoleDialogProps>(
  {
    form: {
      id: "",
      code: "",
      name: "",
      global: false,
      menuList: [],
      resList: [],
      resIncludeSubList: [],
      bizPermList: [],
      enable: true,
      sort: 0,
      remark: ""
    },
    dialog: {
      show: false,
      mode: "add"
    },
    menuDataLoading: false,
    resDataLoading: false
  },
  false
);
const loading = ref(false);
//选择菜单时树形结构父子联动
const menuLinkage = ref(true);
//选择资源时树形结构父子联动
const resLinkage = ref(false);
//一维的资源列表
const resList = ref<BaseType[]>([]);
/** 菜单授权：按平台拆分展示，已选值进入时拆分、提交时合并 */
const {
  platform: menuPlatform,
  platformTree,
  load: loadMenuSelection,
  current,
  merge,
  count
} = usePlatformMenuSelection(() => state.menuData);
const selectedMenuList = current("menuList");
// 开关只切换本地展示平台，不发请求
const onMenuPlatformUpdate = (val: boolean | string | number) => {
  menuPlatform.value = val ? "PC" : "MOBILE";
};
const viewMode = ref(true);
const acceptParams = (params: RoleDialogProps) => {
  viewMode.value = params.dialog.mode === "view";
  bizFilterModuleId.value = undefined;
  bizFilterBusinessId.value = undefined;
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
  } else {
    reset();
  }
  //state.menuData = params.menuData;
  loadMenuSelection("menuList", state.form.menuList);
  roleDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
};
//表单验证规则
const rules = reactive<FormRules<RoleType>>({
  code: [{ required: true, message: "角色编码不能为空", trigger: "blur" }],
  name: [{ required: true, message: "角色名称不能为空", trigger: "blur" }],
  enable: [{ required: true, message: "角色状态不能为空", trigger: "blur" }],
  global: [{ required: true, message: "是否通用角色不能为空", trigger: "blur" }],
  sort: [{ required: true, message: "显示顺序不能为空", trigger: "blur" }]
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const onSubmit = () => {
  loading.value = true;
  roleDialogFormRef.value?.validate(async valid => {
    if (valid) {
      state.form.menuList = merge("menuList");
      roleApi()
        .addOrUpdate(state.form)
        .then(() => {
          ElMessage.success(`${state.form.id ? "更新" : "新增"}成功！`);
          state.dialog.show = false;
          loading.value = false;
          emits("onDataChange");
        })
        .catch(() => {
          loading.value = false;
        });
    } else {
      loading.value = false;
    }
  });
};

const checkChange = (val: SimpleTreeType, checked: boolean) => {
  if (checked) {
    if (!state.form.resIncludeSubList?.includes(val.id)) {
      state.form.resIncludeSubList?.push(val.id);
    }
  } else {
    let index = state.form.resIncludeSubList?.indexOf(val.id) ?? -1;
    if (index > -1) {
      state.form.resIncludeSubList?.splice(index, 1);
    }
  }
};

const getFlatResList = (list: SimpleTreeType[]) => {
  return list.flatMap(item => [item, ...(item.children ? getFlatResList(item.children) : [])]);
};

// ==================== 业务权限 ====================

type BizPermRow = { modulePath: string; modulePathIds: string[]; businessId: string; businessName: string };

const activeTab = ref("menu");
const bizPermLoading = ref(false);
/** 业务权限模块-业务列表（模块平铺，筛选控件与表格共用同一数据源） */
const bizPermList = ref<RoleBizPermNode[]>([]);
/** 平铺后的全部业务行 */
const bizPermRows = ref<BizPermRow[]>([]);
/** 筛选：模块 / 业务 */
const bizFilterModuleId = ref<string>();
const bizFilterBusinessId = ref<string>();

/** 按模块/业务筛选后的表格数据 */
const bizPermTable = computed(() => {
  const moduleId = bizFilterModuleId.value;
  const businessId = bizFilterBusinessId.value;
  return bizPermRows.value.filter(row => {
    if (moduleId && !row.modulePathIds.includes(moduleId)) return false;
    if (businessId && row.businessId !== businessId) return false;
    return true;
  });
});

/** 表格空态文案（区分筛选无结果与无可配置业务） */
const bizTableEmptyText = computed(() => (bizFilterModuleId.value || bizFilterBusinessId.value ? "暂无匹配的业务" : "暂无可配置的业务"));

/** 选中模块下的业务选项 */
const bizFilterBusinessOptions = computed<RoleBizPermBusiness[]>(() => {
  if (!bizFilterModuleId.value) return [];
  return bizPermList.value.find(node => String(node.id) === bizFilterModuleId.value)?.businesses ?? [];
});

/** 切换模块时清空已选业务 */
function handleBizFilterModuleChange() {
  bizFilterBusinessId.value = undefined;
}

/** 模块-业务列表平铺为表格行（模块已无层级，模块路径即模块名） */
function flattenBizPermList(list: RoleBizPermNode[]) {
  list.forEach(node => {
    (node.businesses ?? []).forEach(biz => {
      bizPermRows.value.push({
        modulePath: node.name,
        modulePathIds: [String(node.id)],
        businessId: String(biz.id),
        businessName: biz.name
      });
    });
  });
}

/** 角色是否拥有该业务的指定权限点 */
function hasBizPerm(row: BizPermRow, type: BizPermType): boolean {
  const item = state.form.bizPermList?.find(i => String(i.businessId) === String(row.businessId));
  return !!item?.perms.includes(type);
}

/** 勾选/取消勾选业务的权限点，perms 清空时移除该条目 */
function toggleBizPerm(row: BizPermRow, type: BizPermType, checked: CheckboxValueType) {
  const list = (state.form.bizPermList = state.form.bizPermList ?? []);
  let item = list.find(i => String(i.businessId) === String(row.businessId));
  if (!item) {
    if (!checked) return;
    item = { businessId: String(row.businessId), perms: [] };
    list.push(item);
  }
  if (checked) {
    if (!item.perms.includes(type)) item.perms.push(type);
  } else {
    item.perms = item.perms.filter(p => p !== type);
    if (!item.perms.length) {
      state.form.bizPermList = list.filter(i => i !== item);
    }
  }
}

onMounted(() => {
  state.menuDataLoading = true;
  menuApi()
    .getSimpleTree()
    .then(res => {
      state.menuData = res.data;
      state.menuDataLoading = false;
    })
    .catch(() => (state.menuDataLoading = false));
  state.resDataLoading = true;
  resApi()
    .getSimpleTree()
    .then(res => {
      resList.value = getFlatResList(res.data);
      state.resData = res.data;
      state.resDataLoading = false;
    })
    .catch(() => (state.resDataLoading = false));
  bizPermLoading.value = true;
  roleApi()
    .getBizPermList()
    .then(res => {
      bizPermList.value = res.data ?? [];
      bizPermRows.value = [];
      flattenBizPermList(bizPermList.value);
      bizPermLoading.value = false;
    })
    .catch(() => (bizPermLoading.value = false));
});
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped>
.menu-platform-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  margin-bottom: 8px;

  .platform-switch {
    --el-switch-off-color: var(--el-color-success);
  }
}

.menu-platform-count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.role-biz-filter {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;

  &__item {
    flex: 1;
    min-width: 0;
  }
}
</style>
