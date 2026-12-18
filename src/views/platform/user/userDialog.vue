<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看'"
    destroy-on-close
    draggable
    width="769px"
    @close="state.form.password = ''"
  >
    <el-form ref="userDialogFormRef" :model="state.form" :rules="rules" label-width="90px">
      <!-- 头像区域 + 用户名/昵称，使用 flex 布局 -->
      <div class="avatar-row">
        <div class="avatar-info">
          <el-form-item prop="account">
            <template #label>
              <span class="icon-container">用户名<IconHelp content="账号是工作流等配置的引用键，创建后不可修改" /></span>
            </template>
            <el-input v-model="state.form.account" :disabled="viewMode || !!state.form.id" clearable placeholder="请输入用户名" />
          </el-form-item>
          <el-form-item label="昵称" prop="name">
            <el-input v-model="state.form.name" :disabled="viewMode" clearable placeholder="请输入昵称" />
          </el-form-item>
        </div>
        <div class="avatar-col">
          <div :class="['avatar-wrapper', { 'view-mode': viewMode }]" @click="onAvatarClick">
            <el-avatar
              :size="80"
              :src="avatarUrl"
              :style="{ '--el-avatar-bg-color': avatarUrl ? 'white' : primary, 'font-size': '30px' }"
            >
              {{ avatarStr }}
            </el-avatar>
            <div v-if="!viewMode" class="avatar-overlay">
              <el-icon :size="20"><Camera /></el-icon>
              <span>点击修改</span>
              <span v-if="state.form.avatar" class="avatar-delete" @click.stop="state.form.avatar = ''">
                <el-icon :size="12"><Delete /></el-icon>
                删除头像
              </span>
            </div>
          </div>
          <input
            ref="avatarInputRef"
            accept=".jpeg,.jpg,.png,.gif,.bmp,.webp,.svg,.ico"
            hidden
            type="file"
            @change="onAvatarChange"
          />
        </div>
      </div>
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="手机" prop="phone">
            <el-input v-model="state.form.phone" :disabled="viewMode" clearable placeholder="请输入手机号" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="邮箱" prop="email">
            <el-input v-model="state.form.email" :disabled="viewMode" clearable placeholder="请输入邮箱" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="性别" prop="gender">
            <el-select v-model="state.form.gender" :disabled="viewMode" class="w100" placeholder="请选择性别">
              <el-option label="男" value="MAN" />
              <el-option label="女" value="WOMAN" />
              <el-option label="未知" value="UNKNOWN" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="人员类型" prop="personType">
            <el-select
              v-model="state.form.personType"
              :disabled="viewMode"
              class="w100"
              placeholder="请选择人员类型"
              @change="onPersonTypeChange"
            >
              <el-option
                v-for="item in personTypeList"
                :key="item.value"
                :disabled="item.enable === false"
                :label="item.name"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="密码" prop="password">
            <el-input
              v-model="state.form.password"
              :placeholder="
                state.form.aduser
                  ? '域用户不支持设置或修改密码'
                  : state.dialog.mode === 'update'
                    ? '为空则不修改密码'
                    : '请设置密码'
              "
              disabled
              readonly
            >
              <template #append>
                <el-tooltip content="生成密码并复制" placement="top">
                  <el-button :disabled="state.form.aduser || viewMode" icon="Refresh" type="warning" @click="onGeneratePwd" />
                </el-tooltip>
              </template>
            </el-input>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="过期时间" prop="overdueTime">
            <el-date-picker
              v-model="state.form.overdueTime"
              :disabled="viewMode"
              class="w100"
              placeholder="请选择过期日"
              style="width: 100%"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="身份证" prop="idCard">
            <el-input v-model="state.form.idCard" :disabled="viewMode" clearable placeholder="请输入身份证号" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="启用" prop="enable">
            <el-switch
              v-model="state.form.enable"
              :active-value="true"
              :disabled="viewMode"
              :inactive-value="false"
              active-text="是"
              inactive-text="否"
              inline-prompt
              width="60"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="管理员" prop="compAdmin">
            <el-switch
              v-model="state.form.compAdmin"
              :active-value="true"
              :disabled="viewMode"
              :inactive-value="false"
              active-text="是"
              inactive-text="否"
              inline-prompt
              width="60"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="域用户" prop="aduser">
            <el-switch
              v-model="state.form.aduser"
              :active-value="true"
              :disabled="viewMode || state.form.personType !== 'INTERNAL'"
              :inactive-value="false"
              active-text="是"
              inactive-text="否"
              inline-prompt
              width="60"
              @change="onAdUserChange"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item prop="posts">
            <template #label>
              <span class="icon-container">
                岗位
                <IconHelp> 没有岗位就没有部门以及上级，就无法参与工作流中 </IconHelp>
              </span>
            </template>
            <el-tree-select
              v-model="state.form.posts"
              :data="state.postData"
              :disabled="viewMode"
              :loading="state.postDataLoading"
              :props="{ label: 'name', children: 'children' }"
              check-strictly
              clearable
              collapse-tags
              collapse-tags-tooltip
              filterable
              multiple
              node-key="id"
              placeholder="请选择岗位"
              style="width: 100%"
              tag-type="primary"
              @change="onPostSelectChange"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item prop="mainPost">
            <template #label>
              <span class="icon-container">
                主岗位
                <IconHelp>当有多个岗位时需要指定哪个是主岗位</IconHelp>
              </span>
            </template>
            <el-select
              v-model="state.form.mainPost"
              :disabled="viewMode || state.form.posts.length < 2"
              class="w100"
              clearable
              placeholder="请选择主岗位"
            >
              <el-option v-for="item in selectedPostList" :key="item.id" :label="item.name" :value="item.id" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item prop="depts">
            <template #label>
              <span class="icon-container">
                部门
                <IconHelp>部门是根据岗位来的，不可单独选择部门，此处仅作为信息展示</IconHelp>
              </span>
            </template>
            <el-tree-select
              v-model="state.form.depts"
              :data="state.deptData"
              :loading="state.deptDataLoading"
              :props="{ label: 'name', children: 'children' }"
              check-strictly
              clearable
              collapse-tags
              collapse-tags-tooltip
              disabled
              filterable
              multiple
              node-key="id"
              placeholder="请选择部门"
              style="width: 100%"
              tag-type="primary"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item prop="parentUserId">
            <template #label>
              <span class="icon-container">
                上级
                <IconHelp
                  >工作流「上级」审批人与逐级审批按此字段取人<br />为空表示已到顶（如董事长）</IconHelp
                >
              </span>
            </template>
            <SelectUser v-model="state.form.parentUserId" :disabled="viewMode" :limit="1" placeholder="请选择上级" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item prop="approvalLevel">
            <template #label>
              <span class="icon-container">
                审批等级
                <IconHelp
                  >数值越大级别越高（0~999），逐级审批按此判断审批人是否达标<br />未维护按 0
                  处理</IconHelp
                >
              </span>
            </template>
            <el-input-number
              v-model="state.form.approvalLevel"
              :disabled="viewMode"
              :max="999"
              :min="0"
              :precision="0"
              :step="1"
              class="w100"
              controls-position="right"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item prop="roles">
            <template #label>
              <span class="icon-container">
                角色
                <IconHelp>灰色的是通用角色，所有人都具备<br />只能通过删除角色或修改为非通用角色来控制</IconHelp>
              </span>
            </template>
            <el-select
              v-model="state.form.roles"
              :disabled="viewMode"
              :loading="state.roleDataLoading"
              class="w100"
              clearable
              collapse-tags
              collapse-tags-tooltip
              filterable
              multiple
              placeholder="请选择角色"
              tag-type="primary"
            >
              <el-option
                v-for="item in state.roleData"
                :key="item.id"
                :disabled="item.global"
                :label="item.name"
                :value="item.id"
              /><!-- global的表示全局的角色，大家都有，不允许取消选择 -->
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="描述">
            <el-input
              v-model="state.form.describe"
              :disabled="viewMode"
              maxlength="150"
              placeholder="请输入用户描述"
              type="textarea"
            />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="cancel()">取 消</el-button>
        <el-button v-if="!viewMode" :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
  <AvatarCropper ref="avatarCropperRef" @confirm="onCropConfirm" />
</template>
<script lang="ts" setup>
import { getEnv } from "@/config/env";
import { computed, onMounted, reactive, ref } from "vue";
import { Camera, Delete } from "@element-plus/icons-vue";
import { ElMessage, FormInstance, FormRules, ElTreeSelect } from "element-plus";
import { userApi } from "@/api/modules/platform/user";
import { dyDictApi } from "@/api/modules/system/dict";
import AvatarCropper from "@/components/Avatar/AvatarCropper.vue";
import { generatePwd } from "@/utils/stringUtil";
import { checkIdCard, checkPhoneNumber } from "@/utils/eleValidate";
import { rsaEncrypt } from "@/utils/encrypt";
import { copy2Clipboard } from "@/utils/clipboard";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import { useGlobalStore } from "@/stores/modules/global";
import { storeToRefs } from "pinia";
import IconHelp from "@/components/IconHelp/index.vue";
import SelectUser from "@/components/SelectUser/index.vue";

const userDialogFormRef = ref<FormInstance>();
const avatarInputRef = ref<HTMLInputElement>();
const viewMode = ref(true);
const [state, reset] = useResettableReactive<UserDialogProps>({
  form: {
    id: "",
    account: "",
    name: "",
    roles: [],
    posts: [],
    postNames: [],
    depts: [],
    deptNames: [],
    phone: "",
    email: "",
    gender: "MAN",
    personType: "INTERNAL",
    password: "",
    enable: true,
    overdueTime: "",
    describe: "",
    compAdmin: false,
    aduser: true,
    idCard: "",
    avatar: "",
    parentUserId: "",
    approvalLevel: 0
  },
  dialog: {
    show: false,
    mode: "add"
  },
  postData: [],
  postDataLoading: false,
  roleData: [],
  roleDataLoading: false
});
const globalStore = useGlobalStore();
const { primary } = storeToRefs(globalStore);
const avatarStr = computed(() => {
  let name = state.form.name;
  return name?.length > 2 ? name?.slice(name.length - 2, name.length) : name || "";
});
const loading = ref(false);
//人员类型字典项
const personTypeList = ref<DictItemVO[]>([]);
//打开弹窗时该用户原始是否域用户（用于“原域用户转出内部员工必须设密码”的校验）
const originalAduser = ref(false);
const avatarCropperRef = ref<InstanceType<typeof AvatarCropper>>();
const avatarUrl = computed(() => {
  if (state.form.avatar) {
    return getEnv("VITE_API_URL") + "/user/getAvatar?userId=" + state.form.id;
  }
  return "";
});
const selectedPostList = computed(() => {
  return getFromTree(state.postData, state.form.posts);
});
const getFromTree = (data: SimpleTreeType[], ids: string[]) => {
  let result: SimpleTreeType[] = [];
  if (!data || !ids) {
    return result;
  }
  data.forEach(item => {
    if (ids.includes(item.id)) {
      result.push(item);
    }
    if (item.children) {
      result.push(...getFromTree(item.children, ids));
    }
  });
  return result;
};
//表单验证规则
const rules = reactive<FormRules<UserType>>({
  account: [{ required: true, trigger: "blur" }],
  name: [{ required: true, message: "昵称不能为空，最多30位", trigger: "blur", max: 30 }],
  enable: [{ required: true, message: "用户状态不能为空", trigger: "blur" }],
  gender: [{ required: true, message: "性别不能为空", trigger: "blur" }],
  personType: [{ required: true, message: "人员类型不能为空", trigger: "change" }],
  phone: [{ required: true, validator: checkPhoneNumber, trigger: "blur" }],
  idCard: [{ required: false, validator: checkIdCard, trigger: "blur" }],
  password: [
    {
      required: false,
      //trigger: "blur",
      validator: (_, value, callback) => {
        if (!state.form.aduser && !value && state.dialog.mode === "add") {
          return callback(new Error("密码不能为空"));
        }
        //原域用户转出内部员工后密码改走本地校验，必须设置登录密码
        if (!state.form.aduser && !value && state.dialog.mode === "update" && originalAduser.value) {
          return callback(new Error("由域用户转为非内部员工，必须设置登录密码"));
        }
        return callback();
      }
    }
  ],
  mainPost: [
    {
      required: false,
      trigger: "blur",
      validator: (_, value, callback) => {
        if (!value && state.form.posts.length > 0) {
          return callback(new Error("主岗位不能为空"));
        }
        return callback();
      }
    }
  ]
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const onAvatarClick = () => {
  if (viewMode.value) return;
  avatarInputRef.value?.click();
};
const onAvatarChange = (e: Event) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  avatarCropperRef.value?.open(file, true);
  input.value = "";
};
const onCropConfirm = (avatarId: string) => {
  state.form.avatar = avatarId;
};
const onAdUserChange = (val: boolean | string | number) => {
  if (val) {
    state.form.password = "";
  }
};
//生成随机密码并复制到剪贴板
const onGeneratePwd = () => {
  state.form.password = generatePwd(10);
  copy2Clipboard(state.form.password);
};
//人员类型切离内部员工时，域用户开关必须关闭
const onPersonTypeChange = (val: string) => {
  if (val !== "INTERNAL") {
    state.form.aduser = false;
  }
};
const onPostSelectChange = (val: string[]) => {
  if (val.length > 0) {
    if ((state.form.mainPost && !val.includes(state.form.mainPost)) || !state.form.mainPost) {
      state.form.mainPost = val[0];
    }
  } else {
    state.form.mainPost = "";
  }
};
//字典改为打开弹窗时按需补拉：页面加载早于字典入库等场景下 onMounted 会拿到空结果，不能只拉一次
const loadPersonTypeList = () => {
  dyDictApi()
    .getItemListByCode("user_person_type")
    .then(res => {
      //停用项也要保留：存量用户仍在用该值，需按中文名回显；停用项在选项上置灰不可选
      personTypeList.value = res.data || [];
    })
    .catch(e => {
      console.warn("[人员类型字典]加载失败", e);
      personTypeList.value = [];
    });
};
const acceptParams = (params: UserDialogProps) => {
  if (personTypeList.value.length === 0) {
    loadPersonTypeList();
  }
  viewMode.value = params.dialog.mode === "view";
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
    //存量数据无人员类型时按内部员工展示
    state.form.personType = state.form.personType || "INTERNAL";
    originalAduser.value = !!state.form.aduser;
    //SelectUser 单值模型不接受 null
    state.form.parentUserId = state.form.parentUserId ?? "";
    if (state.form.approvalLevel == null) {
      state.form.approvalLevel = 0;
    }
  } else {
    originalAduser.value = false;
    reset();
  }
  userDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
  state.roleData = params.roleData;
  state.postData = params.postData;
  state.roleDataLoading = params.roleDataLoading;
  state.postDataLoading = params.postDataLoading;
  state.deptData = params.deptData;
  state.deptDataLoading = params.deptDataLoading;
  if (!params.form.mainPost && state.form.posts.length > 0) {
    state.form.mainPost = state.form.posts[0];
  }
};
const cancel = () => {
  state.dialog.show = false;
};
const onSubmit = () => {
  userDialogFormRef.value?.validate(async valid => {
    if (valid) {
      let newForm = deepClone(state.form);
      if (newForm.password) {
        newForm.password = rsaEncrypt(newForm.password);
      }
      //未选择上级时不提交该字段，后端按“清空上级”处理
      newForm.parentUserId = newForm.parentUserId || undefined;
      //审批等级清空时按最低等级提交
      newForm.approvalLevel = newForm.approvalLevel ?? 0;
      loading.value = true;
      try {
        if (state.dialog.mode === "add") {
          await userApi().addUser(newForm);
          ElMessage.success("添加成功");
        } else {
          await userApi().editUser(newForm);
          ElMessage.success("修改成功");
        }
        emits("onDataChange");
        state.dialog.show = false;
        state.form.password = "";
      } catch (e) {
        /* empty */
      }
      loading.value = false;
    }
  });
};
onMounted(() => {
  loadPersonTypeList();
});
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped>
.avatar-row {
  display: flex;
  gap: 20px;
  margin-bottom: 2px;
}

.avatar-col {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.avatar-wrapper {
  position: relative;
  display: inline-block;
  cursor: pointer;
  overflow: hidden;
  border-radius: 50%;
  line-height: 0;

  :deep(.el-avatar) {
    border: 1px solid rgba(0, 0, 0, 0.1);
  }

  .avatar-overlay {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: rgb(0 0 0 / 50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    opacity: 0;
    transition: opacity 0.3s;
    color: #fff;
    font-size: 12px;
    gap: 2px;

    .avatar-delete {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      margin-top: 8px;
      color: #ff6b6b;
      cursor: pointer;
      font-size: 11px;

      &:hover {
        color: #ff4444;
      }
    }
  }

  &:hover .avatar-overlay {
    opacity: 1;
  }

  &.view-mode {
    cursor: default;
  }
}
</style>
