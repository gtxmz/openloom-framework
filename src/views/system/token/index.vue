<template>
  <div class="table-box">
    <ProTable generic="Token" ref="proTableRef" :columns="columns" :request-api="tokenApi().getList">
      <!-- 表格头部工具栏 -->
      <template #tableHeader>
        <el-button type="primary" circle plain @click="openDialog('add')">
          <Icon icon="mdi:key-plus" width="20"/>
        </el-button>
        <el-tooltip effect="dark" placement="top">
          <template #content>刷新Token缓存<br/>若调整了权限，请点击对应行的刷新权限按钮</template>
          <el-button type="warning" circle plain @click="handleRefreshCache">
            <Icon icon="mdi:refresh" width="20"/>
          </el-button>
        </el-tooltip>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button class="minBtn" icon="Edit" link type="primary" @click="openDialog('edit', scope.row)"/>
        <el-tooltip effect="dark" placement="top">
          <template #content>刷新Token权限</template>
          <el-button class="minBtn" link type="warning" @click="handleRefreshPerms(scope.row)">
            <Icon icon="mdi:shield-refresh-outline"/>
          </el-button>
        </el-tooltip>
        <el-button class="minBtn" icon="Delete" link type="danger" @click="handleDelete(scope.row)"/>
      </template>
    </ProTable>

    <!-- 新增/编辑弹窗 -->
    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="400px" draggable destroy-on-close>
      <el-form ref="formRef" :model="formData" :rules="formRules" label-width="80px">
        <el-form-item prop="token">
          <template #label>
            <span class="icon-container"> Token<IconHelp>后端生成，前端不可修改</IconHelp> </span>
          </template>
          <el-input v-model="formData.token" :disabled="true"/>
        </el-form-item>
        <el-form-item prop="userId">
          <template #label>
            <span class="icon-container">
              用户<IconHelp>token的权限来自该用户<br/>调整了用户的权限后需要在令牌管理中刷新权限</IconHelp>
            </span>
          </template>
          <SelectUser v-model="formData.userId" style="width: 240px" placeholder="请输入账号或姓名搜索"/>
        </el-form-item>
        <el-form-item prop="allowedIpList">
          <template #label>
            <span class="icon-container"> 允许IP<IconHelp>为空则不限制IP，最多10个</IconHelp> </span>
          </template>
          <div class="ip-tags">
            <el-tag
                v-for="(ip, index) in formData.allowedIpList"
                :key="index"
                closable
                @close="removeIp(index)"
                style="margin-right: 8px; margin-bottom: 4px"
            >
              {{ ip }}
            </el-tag>
            <IpAddressInput
                v-if="ipInputVisible"
                v-model="ipInputValue"
                clearable
                style="width: 200px; height: 30px"
                @blur="addIp"
            />
            <el-button v-else size="small" @click="showIpInput">+ 添加IP</el-button>
          </div>
        </el-form-item>
        <el-form-item label="过期时间" prop="overdueTime">
          <el-date-picker
              v-model="formData.overdueTime"
              type="datetime"
              placeholder="请选择过期时间"
              value-format="YYYY-MM-DD HH:mm:ss"
              style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="状态" prop="enable">
          <el-switch v-model="formData.enable"/>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
              v-model="formData.remark"
              placeholder="请输入备注"
              type="textarea"
              :rows="4"
              maxlength="255"
              show-word-limit
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="tsx" setup>
import ProTable from "@/components/ProTable/index.vue";
import {reactive, ref} from "vue";
import {ColumnProps, ProTableInstance} from "@/components/ProTable/interface";
import {tokenApi} from "@/api/modules/system/token";
import {ElMessage, ElMessageBox, FormInstance, FormRules} from "element-plus";
import {Icon} from "@iconify/vue/dist/offline";
import IpAddressInput from "@/components/IpAddressInput/index.vue";
import SelectUser from "@/components/SelectUser/index.vue";
import dayjs from "dayjs";
import {deepClone} from "@/utils/dataUtil";
import IconHelp from "@/components/IconHelp/index.vue";

const proTableRef = ref<ProTableInstance>();
const columns = reactive<ColumnProps<Token>[]>([
  {
    prop: "token",
    label: "Token",
    minWidth: 300,
    search: {el: "input"}
  },
  {
    prop: "user",
    label: "用户",
    minWidth: 150,
    search: {el: "input"}
  },
  {
    prop: "allowedIpList",
    label: "允许IP列表",
    minWidth: 130,
    render: scope => {
      return (
          <>
            {scope.row.allowedIpList && scope.row.allowedIpList.length > 0
                ? scope.row.allowedIpList?.map((ip: string) => <div>{ip}</div>)
                : "--"}
          </>
      );
    }
  },
  {
    prop: "overdueTime",
    label: "过期时间",
    minWidth: 180,
    search: {
      el: "date-picker",
      span: 2,
      props: {type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss"}
    },
    render: scope => {
      return <div
          class={overdueTimeClass(scope.row.overdueTime)}>{scope.row.overdueTime ? scope.row.overdueTime : "--"}</div>;
    }
  },
  {
    prop: "enable",
    label: "状态",
    minWidth: 100,
    search: {
      el: "select",
      props: {
        placeholder: "请选择状态"
      }
    },
    enum: [
      {label: "启用", value: true},
      {label: "禁用", value: false}
    ],
    render: scope => {
      return <el-switch model-value={scope.row.enable}
                        onChange={(val: boolean) => handleChangeStatus(scope.row.id!, val)}/>;
    }
  },
  {prop: "operation", label: "操作", minWidth: 100, fixed: "right"}
]);
const mode = ref<"add" | "edit">("add");

//根据过期时间返回对应的CSS样式
const overdueTimeClass = (time: string | undefined): string => {
  if (!time) {
    return "";
  }
  let t = dayjs(time);
  let now = dayjs();
  return t.isBefore(now) ? "data-error" : t.isBefore(now.add(7, "day")) ? "data-warning" : "";
};

// 切换状态
const handleChangeStatus = (id: string, enable: boolean) => {
  tokenApi()
      .changeStatus(id, enable)
      .then(() => {
        ElMessage.success("状态修改成功！");
        proTableRef.value?.getTableList();
      });
};

// 删除
const handleDelete = (row: Token) => {
  ElMessageBox.confirm(`确定删除该Token?`, "警告", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  }).then(() => {
    tokenApi()
        .delete(row.id!)
        .then(() => {
          ElMessage.success("删除成功！");
          proTableRef.value?.getTableList();
        });
  });
};

// 刷新权限
const handleRefreshPerms = (row: Token) => {
  ElMessageBox.confirm(`确定刷新用户[${row.user}]的Token权限?`, "提示", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  }).then(() => {
    tokenApi()
        .refreshPerms(row.userId)
        .then(() => {
          ElMessage.success("刷新权限成功！");
        });
  });
};

// 刷新缓存
const handleRefreshCache = () => {
  ElMessageBox.confirm("确定刷新Token缓存?", "提示", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  }).then(() => {
    tokenApi()
        .refreshCache()
        .then(() => {
          ElMessage.success("刷新缓存成功！");
        });
  });
};

// 弹窗相关
const dialogVisible = ref(false);
const dialogTitle = ref("");
const formRef = ref<FormInstance>();
const formData = reactive<Token>({
  token: "",
  userId: "",
  user: "",
  allowedIpList: [],
  overdueTime: "",
  enable: true
});
const formRules = reactive<FormRules<Token>>({
  userId: [{required: true, message: "请选择用户", trigger: "blur"}],
  allowedIpList: [
    {
      required: false,
      validator: (_, _value, callback) => {
        if (formData.allowedIpList.length > 10) {
          return callback(new Error("IP列表最多添加10个！"));
        }
        return callback();
      }
    }
  ]
});

const openDialog = (type: "add" | "edit", row?: Token) => {
  dialogTitle.value = type === "add" ? "新增" : "编辑";
  mode.value = type;
  dialogVisible.value = true;
  if (row) {
    Object.assign(formData, deepClone(row));
  } else {
    Object.assign(formData, {
      id: undefined,
      token: "",
      userId: "",
      user: "",
      allowedIpList: [],
      overdueTime: "",
      enable: true
    });
  }
};

const submitForm = () => {
  formRef.value?.validate(valid => {
    if (!valid) return;
    tokenApi()
        .addOrUpdate({...formData})
        .then(() => {
          ElMessage.success(`${dialogTitle.value}成功！`);
          dialogVisible.value = false;
          proTableRef.value?.getTableList();
        });
  });
};

// IP标签输入
const ipInputVisible = ref(false);
const ipInputValue = ref("");
const showIpInput = () => {
  ipInputVisible.value = true;
};

const isValidIp = (ip: string): boolean => {
  const parts = ip.split(".");
  if (parts.length !== 4) return false;
  return parts.every(part => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = parseInt(part, 10);
    return num >= 0 && num <= 255;
  });
};

const addIp = () => {
  if (formData.allowedIpList.length >= 10) {
    ElMessage.warning("最多添加10个IP！");
  }
  const ip = ipInputValue.value.trim();
  if (!ip) {
    ipInputVisible.value = false;
    return;
  }
  if (!isValidIp(ip)) {
    return;
  }
  formData.allowedIpList.push(ip);
  ipInputVisible.value = false;
  ipInputValue.value = "";
};

const removeIp = (index: number) => {
  formData.allowedIpList.splice(index, 1);
};
</script>

<style lang="scss" scoped>
.ip-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}

el-tag + el-tag {
  margin-left: 2px;
}
</style>
