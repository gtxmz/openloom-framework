<template>
  <el-dialog
    v-model="state.dialog.show"
    :title="state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看'"
    draggable
    width="769px"
  >
    <el-form ref="postDialogFormRef" :model="state.form" :rules="rules" label-width="100px">
      <el-row :gutter="20">
        <el-col :span="8">
          <el-form-item prop="code">
            <template #label>
              <span class="icon-container">岗位编号<IconHelp content="岗位编号是工作流等配置的引用键，创建后不可修改" /></span>
            </template>
            <el-input v-model="state.form.code" :disabled="viewMode || !!state.form.id" />
          </el-form-item>
        </el-col>
        <el-col :span="16">
          <el-form-item label="岗位名称" prop="name">
            <el-input v-model="state.form.name" :disabled="viewMode" :formatter="postNameFormater">
              <template v-if="!!state.form.code" #prepend>{{ !!state.form.code ? state.form.code + "," : "" }}</template>
            </el-input>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="岗位类型">
            <el-select
              v-model="state.form.type"
              :disabled="viewMode"
              collapse-tags
              collapse-tags-tooltip
              filterable
              tag-type="primary"
            >
              <el-option key="INTERNAL" label="内部岗位" value="INTERNAL" />
              <el-option key="EXTERNAL" label="外部岗位" value="EXTERNAL" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="上级岗位" prop="parentId">
            <el-tree-select
              v-model="state.form.parentId"
              :data="baseData.postData"
              :disabled="viewMode"
              :props="{ label: 'name' }"
              check-on-click-node
              check-strictly
              clearable
              filterable
              node-key="id"
              tag-type="primary"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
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
        <el-col :span="12">
          <el-form-item label="显示顺序" prop="sort">
            <el-input-number v-model="state.form.sort" :disabled="viewMode" :max="9999990" :min="0" :step="10" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="资源" prop="res">
            <template #label>
              <span class="icon-container">
                资源<IconHelp>拥有了上级资源则默认具备其所有下级的权限<br />可在[包含下级]字段去做调整</IconHelp>
              </span>
            </template>
            <el-tree-select
              v-model="state.form.resList"
              :check-strictly="!resLinkage"
              :data="baseData.resData"
              :disabled="viewMode"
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
        <el-col :span="12">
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
        <el-col :span="12">
          <el-form-item label="部门" prop="dept">
            <template #label>
              <span class="icon-container">
                部门<IconHelp>岗位对应的部门<br />只能选择一个</IconHelp>
              </span>
            </template>
            <el-tree-select
              v-model="state.form.dept"
              :data="baseData.deptData"
              :disabled="viewMode"
              :props="{ label: 'name' }"
              check-on-click-node
              check-strictly
              clearable
              filterable
              node-key="id"
              tag-type="primary"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="角色" prop="roleList">
            <template #label>
              <span class="icon-container">
                角色<IconHelp>灰色的是通用角色，所有人都具备<br />只能通过删除角色或修改为非通用角色来控制</IconHelp>
              </span>
            </template>
            <el-select
              v-model="state.form.roleList"
              :disabled="viewMode"
              clearable
              collapse-tags
              collapse-tags-tooltip
              filterable
              multiple
              placeholder="请选择角色"
              tag-type="primary"
            >
              <el-option
                v-for="item in baseData.roleData"
                :key="item.id"
                :disabled="item.global"
                :label="item.name"
                :value="item.id"
              /><!-- global的表示全局的角色，大家都有，不允许取消选择 -->
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="启用">
            <el-switch v-model="state.form.enable" :disabled="viewMode" />
          </el-form-item>
        </el-col>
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
import { reactive, ref } from "vue";
import { ElMessage, ElTreeSelect, FormInstance, FormRules } from "element-plus";
import { SimpleRoleType } from "@/typings/platform/role";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { usePlatformMenuSelection } from "@/hooks/usePlatformMenuSelection";
import { PostDialogProps, PostType } from "@/typings/platform/post";
import { postApi } from "@/api/modules/platform/post";
import { deepClone } from "@/utils/dataUtil";
import IconHelp from "@/components/IconHelp/index.vue";

const postDialogFormRef = ref<FormInstance>();
const [state, reset] = useResettableReactive<PostDialogProps>({
  form: {
    id: "",
    code: "",
    name: "",
    type: "INTERNAL",
    sort: 10,
    dept: "",
    enable: true,
    menuList: [],
    resList: [],
    resIncludeSubList: [],
    roleList: []
  },
  dialog: {
    show: false,
    mode: "add"
  }
});
const baseData = reactive({
  menuData: [] as SimpleMenu[],
  resData: [] as SimpleTreeType[],
  deptData: [] as SimpleTreeType[],
  roleData: [] as SimpleRoleType[],
  postData: [] as SimpleTreeType[]
});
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
} = usePlatformMenuSelection(() => baseData.menuData);
const selectedMenuList = current("menuList");
// 开关只切换本地展示平台，不发请求
const onMenuPlatformUpdate = (val: boolean | string | number) => {
  menuPlatform.value = val ? "PC" : "MOBILE";
};
const viewMode = ref(true);
const acceptParams = (params: PostDialogProps, baseDataParam?: typeof baseData) => {
  viewMode.value = params.dialog.mode === "view";
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
  } else {
    reset();
    Object.keys(params.form).forEach(key => {
      if (params.form[key]) {
        state.form[key] = params.form[key];
      }
    });
  }
  //state.menuData = params.menuData;
  postDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
  if (baseDataParam) {
    Object.keys(baseData).forEach((key: string) => {
      baseData[key] = baseDataParam[key];
    });
    resList.value = getFlatResList(baseDataParam.resData);
  }
  loadMenuSelection("menuList", state.form.menuList);
};
//表单验证规则
const rules = reactive<FormRules<Omit<PostType, "children">>>({
  code: [{ required: true, message: "岗位编码不能为空", trigger: "blur" }],
  name: [{ required: true, message: "岗位名称不能为空", trigger: "blur" }],
  type: [{ required: true, message: "岗位类型不能为空", trigger: "blur" }],
  dept: [{ required: true, message: "部门不能为空", trigger: "blur" }],
  sort: [{ required: true, message: "显示顺序不能为空", trigger: "blur" }]
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const onSubmit = () => {
  loading.value = true;
  postDialogFormRef.value?.validate(async valid => {
    if (valid) {
      state.form.menuList = merge("menuList");
      if (!state.form.name?.startsWith(state.form.code!)) {
        state.form.name = state.form.code + "," + state.form.name;
      }
      postApi()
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

const postNameFormater = (value: string) => {
  if (!!state.form.code && value.startsWith(state.form.code + ",")) {
    return value.slice(state.form.code.length + 1, value.length);
  }
  return value;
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
  if (!list) {
    return [];
  }
  return list.flatMap(item => [item, ...(item.children ? getFlatResList(item.children) : [])]);
};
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
</style>
