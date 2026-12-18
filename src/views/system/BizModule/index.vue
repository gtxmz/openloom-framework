<template>
  <div class="main-box biz-module-wrapper">
    <!-- 左侧模块列表（平铺） -->
    <div class="module-panel card">
      <div class="panel-header">
        <span class="title">模块列表</span>
        <el-tooltip :enterable="false" content="新增模块" placement="top">
          <el-button link type="primary" @click="openModuleDialog('add')">
            <el-icon :size="18"><Plus /></el-icon>
          </el-button>
        </el-tooltip>
      </div>
      <el-input v-model="moduleKeyword" class="module-search" clearable placeholder="输入关键字进行过滤" />
      <el-scrollbar v-loading="moduleLoading" class="module-scroll">
        <div
          v-for="module in displayModuleList"
          :key="module.id"
          class="module-item"
          :class="{ active: module.id === initParam.moduleId }"
          @click="onModuleClick(module)"
        >
          <span class="module-name">{{ module.name }}</span>
          <el-tag v-if="module.system" type="warning" size="small" class="module-system-tag">系统</el-tag>
          <span v-if="!module.system" class="module-actions">
            <el-tooltip :enterable="false" content="编辑模块" placement="top">
              <el-icon @click.stop="openModuleDialog('update', module)"><Edit /></el-icon>
            </el-tooltip>
            <el-tooltip :enterable="false" content="删除模块" placement="top">
              <el-icon class="danger" @click.stop="removeModule(module)"><Delete /></el-icon>
            </el-tooltip>
          </span>
        </div>
        <div v-if="!displayModuleList.length" class="module-empty">{{ moduleKeyword ? "无匹配模块" : "暂无模块" }}</div>
      </el-scrollbar>
    </div>

    <!-- 右侧业务表格 -->
    <div class="table-box">
      <ProTable
        ref="proTableRef"
        :columns="columns"
        :init-param="initParam"
        :request-api="getBusinessListRequest"
        :pagination="false"
        :show-search="false"
        :tool-button="['refresh']"
      >
        <!-- 表格 header 按钮 -->
        <template #tableHeader>
          <el-button
            :disabled="!initParam.moduleId || currentModuleSystem"
            type="primary"
            circle
            plain
            @click="openBusinessDialog('add')"
          >
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </template>
        <!-- 表格操作列 -->
        <template #operation="scope">
          <el-button v-if="!currentModuleSystem" class="minBtn" icon="Edit" link type="primary" @click="openBusinessDialog('update', scope.row)" />
          <el-button class="minBtn" icon="MagicStick" link type="warning" @click="handleDesign(scope.row)" />
          <el-tooltip v-if="!currentModuleSystem" :enterable="false" content="删除业务" placement="top">
            <el-button
              :loading="deletingBusinessId === scope.row.id"
              class="minBtn"
              icon="Delete"
              link
              type="danger"
              @click="removeBusiness(scope.row)"
            />
          </el-tooltip>
        </template>
      </ProTable>
    </div>

    <ModuleDialog ref="moduleDialogRef" @on-data-change="loadModuleList" />
    <BusinessDialog ref="businessDialogRef" @on-data-change="proTableRef?.getTableList()" />
  </div>
</template>

<script lang="tsx" setup>
import { computed, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { Delete, Edit, Plus } from "@element-plus/icons-vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import { billNoRuleToString } from "./helper";
import ModuleDialog from "./moduleDialog.vue";
import BusinessDialog from "./businessDialog.vue";
import { Icon } from "@iconify/vue/offline";

defineOptions({ name: "BizModule" });

const router = useRouter();

// ProTable 实例
const proTableRef = ref<ProTableInstance>();
const moduleDialogRef = ref<InstanceType<typeof ModuleDialog>>();
const businessDialogRef = ref<InstanceType<typeof BusinessDialog>>();

// 模块列表数据（平铺）与关键字过滤
const moduleList = ref<BizModule[]>([]);
const moduleLoading = ref(false);
const moduleKeyword = ref("");
const displayModuleList = computed(() => {
  const keyword = moduleKeyword.value.trim().toLowerCase();
  if (!keyword) {
    return moduleList.value;
  }
  return moduleList.value.filter(module => (module.name ?? "").toLowerCase().includes(keyword));
});
// 表格查询参数（当前选中模块ID）
const initParam = reactive({ moduleId: "" });
// 当前选中模块是否系统模块（系统模块下业务只读，新增/编辑按钮禁用或隐藏）
const currentModuleSystem = ref(false);

// 表格请求：未选中模块时不请求后端（后端 moduleId 为 Long，空字符串会绑定报错）
const getBusinessListRequest = (params: any) => {
  if (!initParam.moduleId) {
    return Promise.resolve({ code: 200, msg: "success", title: undefined, data: [] });
  }
  return bizModuleApi().getBusinessList(params);
};

// 表格配置项（id 列不显示）
const columns = reactive<ColumnProps<Business>[]>([
  { prop: "name", label: "业务名称", minWidth: 150 },
  {
    prop: "billNoRule",
    label: "单据号规则",
    minWidth: 220,
    render: scope => <span>{billNoRuleToString(scope.row.billNoRule)}</span>
  },
  { prop: "sort", label: "排序", width: 80 },
  {
    prop: "crossCompany",
    label: "租户/公司隔离",
    width: 140,
    render: scope => <el-tag type={scope.row.crossCompany ? "success" : "info"}>{scope.row.crossCompany ? "是" : "否"}</el-tag>
  },
  {
    prop: "enable",
    label: "状态",
    width: 90,
    render: scope => <el-tag type={scope.row.enable ? "success" : "danger"}>{scope.row.enable ? "启用" : "禁用"}</el-tag>
  },
  { prop: "operation", label: "操作", width: 130, fixed: "right" }
]);

// 加载模块列表
const loadModuleList = () => {
  moduleLoading.value = true;
  bizModuleApi()
    .getModuleList()
    .then(res => {
      moduleList.value = res.data ?? [];
      moduleLoading.value = false;
    })
    .catch(() => (moduleLoading.value = false));
};

// 点击模块，按模块过滤右侧表格
const onModuleClick = (data: BizModule) => {
  initParam.moduleId = data.id;
  currentModuleSystem.value = data.system === true;
};

// 打开模块对话框（新增 / 编辑）
const openModuleDialog = (mode: OpenDialogTypeWithoutView, data: Partial<BizModule> = {}) => {
  const form: BizModule = mode === "add" ? { id: "", name: "", sort: 10, system: false } : (data as BizModule);
  moduleDialogRef.value?.acceptParams({
    form,
    dialog: { show: true, mode }
  });
};

// 删除模块
const removeModule = (data: BizModule) => {
  ElMessageBox.confirm(`确定删除模块【${data.name}】？`, "删除模块", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      bizModuleApi()
        .deleteModule(data.id)
        .then(() => {
          ElMessage.success("删除成功！");
          // 若删除的是当前选中模块，清空表格查询条件
          if (initParam.moduleId === data.id) {
            initParam.moduleId = "";
            currentModuleSystem.value = false;
          }
          loadModuleList();
        });
    })
    .catch(() => {});
};

// 删除业务（业务下配置未清空、存在在途流程或被动态页面引用时后端拒绝并提示原因）
const deletingBusinessId = ref("");
const removeBusiness = (row: Business) => {
  ElMessageBox.confirm(`确定删除业务【${row.name}】？`, "删除业务", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      deletingBusinessId.value = row.id;
      bizModuleApi()
        .deleteBusiness(row.id)
        .then(() => {
          ElMessage.success("删除成功！");
          proTableRef.value?.getTableList();
        })
        .finally(() => (deletingBusinessId.value = ""));
    })
    .catch(() => {});
};

// 打开业务对话框（新增 / 编辑）
const openBusinessDialog = (mode: OpenDialogTypeWithoutView, row: Partial<Business> = {}) => {
  const form: Business =
    mode === "add"
      ? { id: "", moduleId: initParam.moduleId, name: "", sort: 0, billNoRule: [], crossCompany: true, flowCommitOnApprove: false, enable: true }
      : (row as Business);
  businessDialogRef.value?.acceptParams({
    form,
    dialog: { show: true, mode }
  });
};

// 设计按钮：跳转到业务设计页面
const handleDesign = (row: Business) => {
  router.push(`/bizModel/design/${row.id}`);
};

onMounted(() => {
  loadModuleList();
});
</script>

<style lang="scss" scoped>
.biz-module-wrapper {
  gap: var(--element-spacing);

  .module-panel {
    display: flex;
    flex: none;
    flex-direction: column;
    width: 260px;

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: var(--element-spacing);

      .title {
        font-size: 18px;
        font-weight: bold;
        color: var(--el-color-info-dark-2);
        letter-spacing: 0.5px;
      }
    }

    .module-search {
      margin-bottom: var(--element-spacing);
    }

    .module-scroll {
      flex: 1;
      min-height: 0;
    }

    .module-item {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 6px;
      padding: 8px 12px;
      font-size: 14px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 4px;
      cursor: pointer;
      transition: all 0.2s;

      .module-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .module-system-tag {
        flex-shrink: 0;
      }

      .module-actions {
        display: none;
        flex-shrink: 0;
        align-items: center;
        gap: 8px;

        .el-icon {
          cursor: pointer;
          color: var(--el-color-primary);

          &.danger {
            color: var(--el-color-danger);
          }
        }
      }

      &:hover {
        border-color: var(--el-color-primary);

        .module-actions {
          display: inline-flex;
        }
      }

      &.active {
        border-color: var(--el-color-primary);
        color: var(--el-color-primary);
        background: var(--el-color-primary-light-9);
      }
    }

    .module-empty {
      padding: 20px 0;
      font-size: 13px;
      color: var(--el-text-color-placeholder);
      text-align: center;
    }
  }
}
</style>
