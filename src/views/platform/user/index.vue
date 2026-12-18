<template>
  <div class="main-box">
    <TreeFilterTabs :minWidth="230" :width="300">
      <TreeFilterTab
        :data="deptTree"
        :default-value="initParam.deptId"
        :loading="deptDataLoading"
        label="name"
        title="部门"
        @change="onDeptChange"
      />
      <TreeFilterTab
        :data="postTree"
        :default-value="initParam.postId"
        :loading="postDataLoading"
        label="name"
        title="岗位"
        @change="onPostChange"
      />
      <template #rightHeader>
        <el-form-item label="包含下级" style="margin: 4px 7px 0 0">
          <el-switch v-model="initParam.includeSub" />
        </el-form-item>
      </template>
    </TreeFilterTabs>
    <div class="table-box">
      <ProTable
        ref="proTableRef"
        :columns="columns"
        :init-param="initParam"
        :request-api="userApi().getUserList"
        :request-auto="false"
        :default-sort="{ prop: 'account', order: 'ascending' }"
      >
        <!-- 表格 header 按钮 -->
        <template #tableHeader="scope">
          <el-row>
            <el-button v-auth="PERMS.USER_ADD" circle plain type="primary" @click="openDialog()">
              <Icon icon="mdi:account-plus-outline" width="20" />
            </el-button>
            <el-tooltip :enterable="false" effect="dark" placement="top">
              <template #content>批量导入</template>
              <el-button v-auth="PERMS.USER_IMPORT" circle plain type="warning" @click="batchImport">
                <Icon icon="mdi:import" width="20" />
              </el-button>
            </el-tooltip>
            <el-tooltip :enterable="false" effect="dark" placement="top">
              <template #content>批量导出（当前查询条件下的所有数据）</template>
              <el-button v-auth="PERMS.USER_EXPORT" circle plain type="info" @click="downloadFile">
                <Icon icon="mdi:export" width="20" />
              </el-button>
            </el-tooltip>
            <el-popconfirm title="确定删除选中用户？" width="200" @confirm="batchDelete(scope.selectedListIds)">
              <template #reference>
                <span class="ml12">
                  <el-button v-auth="PERMS.USER_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                    <Icon icon="ep:delete" width="20" />
                  </el-button>
                </span>
              </template>
            </el-popconfirm>
          </el-row>
        </template>
        <!--[过期时间]列的自定义表头-->
        <template #overdueTimeHeader>
          <span class="icon-container">
            过期时间<IconHelp>过期后背景颜色为红色<br />7天内过期背景颜色为橘黄色</IconHelp>
          </span>
        </template>
        <!-- 表格操作 -->
        <template #operation="scope">
          <el-button
            v-auth="PERMS.USER_LIST"
            class="minBtn"
            icon="View"
            link
            type="info"
            @click="openDialog('view', scope.row)"
          />
          <el-button
            v-auth="PERMS.USER_UPDATE"
            class="minBtn"
            icon="Edit"
            link
            type="primary"
            @click="openDialog('update', scope.row)"
          />
          <el-tooltip :enterable="false" :disabled="scope.row.aduser" effect="dark" placement="top">
            <template #content>重置密码<br />{{ scope.row.aduser ? "域用户不支持重置" : "" }}</template>
            <el-button
              v-auth="PERMS.USER_RESET_PWD"
              :disabled="scope.row.aduser"
              :loading="resettingId === scope.row.id"
              class="minBtn"
              icon="Key"
              link
              type="warning"
              @click="resetPwd(scope.row)"
            />
          </el-tooltip>
          <el-tooltip :enterable="false" content="模拟登录" effect="dark" placement="top">
            <el-button v-auth="PERMS.USER_SIMULATE_LOGIN" class="minBtn" link @click="simulateLogin(scope.row.id)">
              <Icon icon="mdi:login-variant" />
            </el-button>
          </el-tooltip>
          <el-tooltip
            v-if="(authStore.superAdmin || userStore.userInfo.compAdmin) && scope.row.totpBound"
            :enterable="false"
            content="解绑登录令牌"
            effect="dark"
            placement="top"
          >
            <el-button :loading="unbindingTotpId === scope.row.id" class="minBtn" link @click="unbindTotp(scope.row)">
              <Icon icon="mdi:link-variant-off" />
            </el-button>
          </el-tooltip>
          <el-button
            v-auth="PERMS.USER_DELETE"
            :loading="deletingId === scope.row.id"
            class="minBtn"
            icon="Delete"
            link
            type="danger"
            @click="deleteUser(scope.row)"
          />
        </template>
      </ProTable>
      <UserDialog ref="userDialogRef" @on-data-change="mittBus.emit('userChange')" />
      <ImportExcel ref="importDialogRef" />
    </div>
  </div>
</template>

<script lang="tsx" setup>
import { getEnv } from "@/config/env";
import { onMounted, reactive, ref } from "vue";
import ImportExcel from "@/components/ImportExcel/index.vue";
import ProTable from "@/components/ProTable/index.vue";
import TreeFilterTab from "@/components/TreeFilterTab/TreeFilterTab.vue";
import TreeFilterTabs from "@/components/TreeFilterTab/TreeFilterTabs.vue";
import UserDialog from "./userDialog.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { userApi } from "@/api/modules/platform/user";
import { ElMessage, ElMessageBox } from "element-plus";
import { rsaDecrypt } from "@/utils/encrypt";
import { dyDictApi } from "@/api/modules/system/dict";
import { roleApi } from "@/api/modules/platform/role";
import { postApi } from "@/api/modules/platform/post";
import { deptApi } from "@/api/modules/platform/dept";
import { copy2Clipboard } from "@/utils/clipboard";
import { hasPerms, PERMS } from "@/utils/perms";
import { SimpleRoleType } from "@/typings/platform/role";
import { Icon } from "@iconify/vue/dist/offline";
import { authApi } from "@/api/modules/platform/auth";
import { useAuthStore } from "@/stores/modules/auth";
import { useUserStore } from "@/stores/modules/user";
import dayjs from "dayjs";
import mittBus from "@/utils/mittBus";
import IconHelp from "@/components/IconHelp/index.vue";

const userDialogRef = ref<InstanceType<typeof UserDialog>>();
const importDialogRef = ref<InstanceType<typeof ImportExcel>>();
const authStore = useAuthStore();
const userStore = useUserStore();
const initParam = reactive({
  deptId: "",
  postId: "",
  includeSub: true
});
//部门筛选切换
const onDeptChange = (val: string) => {
  proTableRef.value!.pageable.pageNum = 1;
  initParam.deptId = val;
};
const onPostChange = (val: string) => {
  proTableRef.value!.pageable.pageNum = 1;
  initParam.postId = val;
};
//ProTable 实例
const proTableRef = ref<ProTableInstance>();
//角色列表数据
const roleList = ref<SimpleRoleType[]>([]);
const roleDataLoading = ref(false);
//岗位树形数据
const postTree = ref<SimpleTreeType[]>([]);
const postDataLoading = ref(false);
//部门树形数据
const deptTree = ref<SimpleTreeType[]>([]);
const deptDataLoading = ref(false);
//操作按钮正在操作的数据id，用于判断操作按钮的loading状态
const resettingId = ref("");
const deletingId = ref("");
const unbindingTotpId = ref("");
//表格配置项
const columns = reactive<ColumnProps<UserType>[]>([
  { type: "selection", fixed: "left", width: 50 },
  {
    prop: "account",
    label: "账号",
    width: 100,
    sortable: true,
    search: { el: "input" },
    changeSortable: true
  },
  { prop: "name", label: "姓名", width: 120, search: { el: "input" }, changeSortable: true },
  {
    prop: "gender",
    label: "性别",
    width: 70,
    enum: [
      { label: "男", value: "MAN" },
      { label: "女", value: "WOMAN" },
      { label: "未知", value: "UNKNOWN" }
    ],
    search: { el: "select" },
    fieldNames: { label: "label", value: "value" }
  },
  {
    prop: "personType",
    label: "人员类型",
    width: 110,
    tag: true,
    search: { el: "select" },
    fieldNames: { label: "name", value: "value" },
    enum: async () => {
      const res = await dyDictApi().getItemListByCode("user_person_type");
      //停用项保留用于单元格/筛选中文回显，编辑弹窗中停用项置灰不可选
      return { data: res.data || [] };
    }
  },
  { prop: "idCard", label: "身份证号", isShow: false, minWidth: 100 },
  { prop: "email", label: "邮箱", minWidth: 240 },
  { prop: "phone", label: "手机号", search: { el: "input" }, width: 120 },
  {
    prop: "aduser",
    label: "域用户",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    changeSortable: true,
    //fieldNames: {label: "label", value: "value"},
    render: scope => {
      const notInternal = scope.row.personType !== "INTERNAL";
      const disabled = !hasPerms(PERMS.USER_UPDATE) || notInternal;
      return (
        <el-tooltip enterable={false} disabled={!notInternal} content="仅内部员工可设置为域用户" effect="dark" placement="top">
          {{
            default: () => (
              <span>
                <el-popconfirm
                  title={`确定将用户：${scope.row.account},${scope.row.name}设置为${scope.row.aduser ? "普通用户" : "域用户"}？`}
                  onConfirm={() => changeAdUser(scope.row)}
                  width={200}
                  hide-after={0}
                  disabled={disabled}
                >
                  {{
                    //插槽内容
                    reference: () => (
                      <el-switch model-value={scope.row.aduser} active-value={true} inactive-value={false} disabled={disabled} />
                    )
                  }}
                </el-popconfirm>
              </span>
            )
          }}
        </el-tooltip>
      );
    }
  },
  {
    prop: "enable",
    label: "启用",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    changeSortable: true,
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "停用" : "启用"}用户：${scope.row.account},${scope.row.name}？`}
          onConfirm={() => changeStatus(scope.row)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(PERMS.USER_UPDATE)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.enable}
                active-value={true}
                inactive-value={false}
                disabled={!hasPerms(PERMS.USER_UPDATE)}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  {
    prop: "overdueTime",
    label: "过期时间",
    width: 180,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    },
    changeSortable: true,
    render: scope => {
      return <div class={overdueTimeClass(scope.row.overdueTime)}>{scope.row.overdueTime ? scope.row.overdueTime : "--"}</div>;
    }
  },
  {
    prop: "totpBound",
    label: "令牌",
    width: 90,
    search: { el: "select" },
    enum: [
      { label: "已绑定", value: true },
      { label: "未绑定", value: false }
    ],
    render: scope => {
      return (
        <el-tag type={scope.row.totpBound ? "success" : "info"} size="small">
          {scope.row.totpBound ? "已绑定" : "未绑定"}
        </el-tag>
      );
    }
  },
  { prop: "operation", label: "操作", width: 190, fixed: "right" }
]);
//根据过期时间返回对应的CSS样式
const overdueTimeClass = (time: string | undefined): string => {
  if (!time) {
    return "";
  }
  let t = dayjs(time);
  let now = dayjs();
  return t.isBefore(now) ? "data-error" : t.isBefore(now.add(7, "day")) ? "data-warning" : "";
};
//修改用户状态
const changeStatus = (row: UserType) => {
  if (!row) {
    return;
  }
  row.enable = !row.enable;
  userApi()
    .updateStatus({ id: row.id, enable: row.enable })
    .then(() => {
      ElMessage.success(`用户（${row.account},${row.name}）${row.enable ? "已启用" : "已停用"}`);
      mittBus.emit("userChange");
    })
    .catch(() =>
      setTimeout(() => {
        row.enable = !row.enable;
      }, 200)
    );
};
//修改是否域用户
const changeAdUser = (row: UserType) => {
  if (!row) {
    return;
  }
  row.aduser = !row.aduser;
  userApi()
    .updateAdUser({ id: row.id, adUser: row.aduser })
    .then(() => {
      ElMessage.success(`用户（${row.account},${row.name}）已修改为${row.aduser ? "域用户" : "普通用户"}`);
      mittBus.emit("userChange");
    })
    .catch(() =>
      setTimeout(() => {
        row.aduser = !row.aduser;
      }, 200)
    );
};
//打开对话框（新增用户、查看用户、编辑用户）
const openDialog = (mode: OpenDialogType = "add", row: UserType = {} as UserType) => {
  userDialogRef.value?.acceptParams({
    form: row,
    dialog: {
      show: true,
      mode: mode
    },
    postData: postTree.value,
    postDataLoading: postDataLoading.value,
    roleData: roleList.value,
    roleDataLoading: roleDataLoading.value,
    deptData: deptTree.value,
    deptDataLoading: deptDataLoading.value
  });
};
//重置密码
const resetPwd = (user: UserType) => {
  if (!user || !user.id) {
    return;
  }
  ElMessageBox.confirm(`确认重置用户[${user.account},${user.name}]的密码？`, "提示", {
    confirmButtonText: "确认",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      resettingId.value = user.id;
      userApi()
        .resetUserPassWord({ id: user.id })
        .then(res => {
          let pwd = rsaDecrypt(res.data as string);
          copy2Clipboard(pwd);
          ElMessageBox({
            title: "重置成功",
            message: () => {
              return (
                <div>
                  <p>新的密码：{pwd}</p>
                  <span>已复制到粘贴板，可再次</span>
                  <el-button size="small" onClick={() => copy2Clipboard(pwd)}>
                    复制
                  </el-button>
                </div>
              );
            }
          });
          resettingId.value = "";
        })
        .catch(() => {
          resettingId.value = "";
        });
    })
    .catch(() => {});
};
//删除用户
const deleteUser = (user: UserType) => {
  if (!user || !user.id) {
    return;
  }
  ElMessageBox.confirm(`确认删除用户[${user.account},${user.name}]？`, "提示", {
    confirmButtonText: "确认",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      deletingId.value = user.id;
      userApi()
        .deleteUser({ id: user.id })
        .then(() => {
          ElMessage.success("删除用户成功");
          deletingId.value = "";
          mittBus.emit("userChange");
        })
        .catch(() => {
          deletingId.value = "";
        });
    })
    .catch(() => {});
};
//批量删除
const batchDelete = (ids: string[]) => {
  userApi()
    .batchDeleteUser(ids)
    .then(() => {
      ElMessage.success("删除用户成功");
      mittBus.emit("userChange");
    });
};
//批量导入
const batchImport = () => {
  importDialogRef.value?.acceptParams({
    title: "批量导入用户",
    tempApi: userApi().downloadUserTemplate,
    importSseApiUrl: "/api/user/batchImport",
    onFinish: () => mittBus.emit("userChange"),
    showCover: true //显示是否覆盖的按钮
  });
};
//导出用户列表
const downloadFile = async () => {
  ElMessageBox.confirm("确认导出用户数据?", "温馨提示", { type: "warning" }).then(() => {
    //方式一：弹出新的页面下载文件，接口必须是GET，若有较大的参数要传递给接口则不太适合，毕竟URL长度有限，大多数情况下是够用的
    userApi().exportUserInfoByNewWindow({
      ...proTableRef.value?.searchParam,
      ...proTableRef.value?.pageable,
      ...initParam
    });
    //方式二：JS读取接口获取文件并缓存在内存中，下载完成后通过object转URL并创建新的a标签再模拟点击a标签
    //只适合小文件，大文件会太吃内存，接口是POST类型，若是其他类型，需要在第一个参数的API中自己使用其他的请求类型
    /*useDownload(userApi().exportUserInfo, "用户列表", {
      ...proTableRef.value?.searchParam,
      ...proTableRef.value?.pageable,
      ...initParam
    });*/
  });
};
//模拟登录
const simulateLogin = (id: string) => {
  const url = ref("加载中...");
  ElMessageBox({
    title: "模拟登录",
    customStyle: {
      "max-width": "450px"
    },
    message: () => {
      return (
        <div>
          <span>模拟登录地址</span>
          <el-alert title={url.value} type="success" closable={false} style={{ "word-break": "break-all" }} />
          <span>5分钟内有效，访问后该链接立即失效</span>
          <el-button size="small" onClick={() => copy2Clipboard(url.value)} style={{ margin: "5px" }} type="primary" plain>
            点击复制
          </el-button>
          <el-alert title="建议打开新的无痕窗口后访问该链接，避免当前用户被注销" type="warning" closable={false} />
          <el-alert
            title="模拟登录方式只能进行查看，无法修改任何数据"
            type="error"
            closable={false}
            style={{ margin: "5px 0" }}
          />
        </div>
      );
    }
  });
  authApi()
    .getSimulateLoginUrl(id)
    .then(res => {
      url.value = location.origin + getEnv("VITE_API_URL") + res.data;
    })
    .catch(() => {});
};
//解绑用户登录令牌（仅超管可操作）
const unbindTotp = (user: UserType) => {
  if (!user || !user.id) {
    return;
  }
  ElMessageBox.confirm(`确认解绑用户[${user.account},${user.name}]的登录令牌？解绑后该用户登录将不再校验动态验证码。`, "提示", {
    confirmButtonText: "确认",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      unbindingTotpId.value = user.id;
      userApi()
        .unbindUserTotp(user.id)
        .then(() => {
          ElMessage.success("解绑登录令牌成功");
          unbindingTotpId.value = "";
          mittBus.emit("userChange");
        })
        .catch(() => {
          unbindingTotpId.value = "";
        });
    })
    .catch(() => {});
};

const loadRoleData = () => {
  roleDataLoading.value = true;
  roleApi()
    .getSimpleRoleList()
    .then(res => {
      roleList.value = res.data;
      roleDataLoading.value = false;
    })
    .catch(() => (roleDataLoading.value = false));
};
const loadPostData = () => {
  postDataLoading.value = true;
  postApi()
    .getSimpleTree()
    .then(res => {
      postTree.value = res.data;
      postDataLoading.value = false;
    })
    .catch(() => (postDataLoading.value = false));
};
const loadDeptData = () => {
  deptDataLoading.value = true;
  deptApi()
    .getSimpleTree()
    .then(res => {
      deptTree.value = res.data;
      deptDataLoading.value = false;
    })
    .catch(() => (deptDataLoading.value = false));
};
//页面挂载后
onMounted(() => {
  proTableRef.value!.searchParam.enable = true;
  proTableRef.value!.getTableList();
  loadRoleData();
  loadPostData();
  loadDeptData();
  mittBus.on("roleChange", () => loadRoleData());
  mittBus.on("postChange", () => loadPostData());
  mittBus.on("deptChange", () => loadDeptData());
  mittBus.on("userChange", () => proTableRef.value?.getTableList());
});
</script>
<style lang="scss" scoped>
:deep(.cell) {
  padding: 0 5px;
}
</style>
