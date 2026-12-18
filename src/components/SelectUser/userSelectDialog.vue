<template>
  <el-dialog
    v-model="show"
    align-center
    append-to-body
    destroyOnClose
    draggable
    title="选择用户"
    width="1200px"
    @opened="onOpened()"
  >
    <div class="main-box" style="height: 600px">
      <TreeFilterTabs :width="230" v-if="deptIds.length === 0 && postIds.length === 0">
        <TreeFilterTab
          :data="deptTreeToShow"
          :default-value="initParam.deptId"
          :loading="deptLoading"
          label="name"
          title="部门"
          @change="onDeptChange"
        />
        <TreeFilterTab
          :data="postTreeToShow"
          :default-value="initParam.postId"
          :loading="postLoading"
          label="name"
          title="岗位"
          @change="onPostChange"
        />
      </TreeFilterTabs>
      <div class="table-box">
        <ProTable
          ref="proTableRef"
          :columns="columns"
          :init-param="initParam"
          :request-api="userApi().getSimpleUserPageList"
          :requestAuto="false"
          :tool-button="false"
          :default-sort="{ prop: 'account', order: 'ascending' }"
          :search-col="{ xs: 2, sm: 3, md: 4, lg: 4, xl: 4 }"
        />
      </div>
      <div class="selected-list">
        <ProTable
          ref="proTableRef2"
          :columns="columns2"
          :data="proTableRef?.selectedList"
          :pagination="false"
          :tool-button="false"
        >
          <!-- 表格 header 按钮 -->
          <template #tableHeader="scope">
            <el-button :disabled="!scope.isSelected" icon="Delete" plain type="danger" @click="clearSelection"
              >清空选中
            </el-button>
          </template>
          <!-- 表格操作 -->
          <template #operation="scope">
            <el-button icon="Delete" link type="danger" @click="removeSelection(scope.row)" />
          </template>
        </ProTable>
      </div>
    </div>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="show = false">取 消</el-button>
        <el-tooltip v-if="disabledSubmit" effect="dark" :content="disabledSubmitTooltip" placement="top" :enterable="false">
          <el-button :disabled="disabledSubmit" type="primary" @click="onSubmit">确 认{{ "(" + selectedCounts + ")" }}</el-button>
        </el-tooltip>
        <el-button v-else type="primary" @click="onSubmit">确 认{{ "(" + selectedCounts + ")" }}</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="tsx" setup>
// Element Plus 内部添加的 wheel/touch 事件监听器缺少 passive 标记，会触发 Chrome 的性能警告。
// 此处修补 addEventListener，使 wheel/touchstart/touchmove 事件默认使用 { passive: true }，
// 由于这些监听器中不会调用 preventDefault()，因此修补是安全的。
(() => {
  const originalAddEventListener = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions
  ) {
    if (["wheel", "mousewheel", "touchstart", "touchmove"].includes(type)) {
      if (typeof options === "boolean") {
        options = { capture: options, passive: true } as AddEventListenerOptions;
      } else if (options && typeof options === "object") {
        if (!("passive" in options)) {
          (options as AddEventListenerOptions).passive = true;
        }
      } else {
        options = { passive: true } as AddEventListenerOptions;
      }
    }
    return originalAddEventListener.call(this, type, listener, options);
  };
  return true;
})();

import { userApi } from "@/api/modules/platform/user";
import TreeFilterTabs from "@/components/TreeFilterTab/TreeFilterTabs.vue";
import TreeFilterTab from "@/components/TreeFilterTab/TreeFilterTab.vue";
import ProTable from "@/components/ProTable/index.vue";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { postApi } from "@/api/modules/platform/post";
import { deptApi } from "@/api/modules/platform/dept";

//ProTable 实例
const proTableRef = ref<ProTableInstance>();
const proTableRef2 = ref<ProTableInstance>();
const [initParam, reset] = useResettableReactive<{
  deptId: string;
  postId: string;
  allowDisabledUser: boolean;
  compId: string;
  apiUrl: string;
  deptIds: string[];
  postIds: string[];
  roleIds: string[];
  includeSub: boolean;
}>({
  deptId: "",
  postId: "",
  allowDisabledUser: false,
  compId: "",
  apiUrl: "",
  deptIds: [],
  postIds: [],
  roleIds: [],
  includeSub: true
});
const deptLoading = ref(false);
const postLoading = ref(false);
//岗位树形数据
const postTreeToShow = ref<SimpleTreeType[]>([]);
//部门树形数据
const deptTreeToShow = ref<SimpleTreeType[]>([]);
const show = ref(false);
const disabledSubmit = computed(() => {
  return selectedCounts.value === 0 || selectedCounts.value > limitNum.value;
});
const disabledSubmitTooltip = computed(() => {
  return selectedCounts.value === 0 ? "请选择用户" : "选择的用户数超过上限(" + limitNum.value + ")";
});
const {
  limit = 1,
  allowDisabledUser = false,
  compId = "",
  apiUrl = "",
  deptIds = [],
  postIds = [],
  roleIds = [],
  includeSub = undefined
} = defineProps<{
  limit?: number | string;
  allowDisabledUser?: boolean;
  compId?: string;
  apiUrl?: string;
  deptIds?: string[];
  postIds?: string[];
  roleIds?: string[];
  includeSub?: boolean;
}>();
const limitNum = computed(() => (typeof limit === "number" ? limit : parseInt(limit)));
const emits = defineEmits<{
  onSelected: [list: SimpleUserType[]];
}>();
//部门筛选切换
const onDeptChange = (val: string) => {
  proTableRef.value!.pageable.pageNum = 1;
  initParam.deptId = val;
};
const onPostChange = (val: string) => {
  proTableRef.value!.pageable.pageNum = 1;
  initParam.postId = val;
};
const preSelectedCounts = ref(0);
const selectedCounts = computed(() => proTableRef2.value?.selectedListIds.length ?? 0);
const defaultSelectedList = ref<SimpleUserType[]>([]);
//表格配置项
const columns = reactive<ColumnProps<UserType>[]>([
  {
    type: "selection",
    fixed: "left",
    width: 50,
    selectable: (row: any) => {
      return limitNum.value > preSelectedCounts.value || (proTableRef.value?.selectedListIds?.includes(row.id) as boolean);
    }
  },
  { prop: "account", label: "账号", sortable: true, search: { el: "input" }, changeSortable: true, width: 100 },
  { prop: "name", label: "姓名", search: { el: "input" }, width: 120 },
  {
    prop: "gender",
    label: "性别",
    width: 80,
    enum: [
      { label: "男", value: "MAN" },
      { label: "女", value: "WOMAN" },
      { label: "未知", value: "UNKNOWN" }
    ],
    fieldNames: { label: "label", value: "value" }
  },
  { prop: "deptNames", label: "部门" }
]);
const columns2 = reactive<ColumnProps<UserType>[]>([
  {
    type: "selection",
    fixed: "left",
    width: 50,
    selectable: (row: any) => {
      return limitNum.value > preSelectedCounts.value || proTableRef.value?.selectedListIds?.indexOf(row.id)! > -1;
    }
  },
  {
    prop: "name",
    label: "姓名",
    render: scope => {
      return <div>{scope.row.account + "," + scope.row.name}</div>;
    }
  },
  { prop: "operation", label: "操作", width: 60, fixed: "right" }
]);
const onSubmit = () => {
  reset();
  proTableRef.value?.reset();
  show.value = false;
  proTableRef.value?.clearSelection();
  emits("onSelected", proTableRef2.value!.selectedList as SimpleUserType[]);
};
const removeSelection = (row: UserType) => {
  proTableRef.value?.element?.toggleRowSelection(row, false);
  proTableRef2.value?.element?.toggleRowSelection(row, false);
  const index = proTableRef.value?.selectedList.findIndex(i => i.id === row.id) ?? -1;
  if (index > -1) {
    proTableRef.value?.selectedList.splice(index, 1);
    proTableRef.value?.selectedListIds.splice(index, 1);
  }
};
const clearSelection = () => {
  proTableRef2.value?.selectedList.forEach(row => {
    removeSelection(row as UserType);
  });
};
//监控选中的ID列表
watch(
  () => proTableRef.value?.selectedListIds,
  (newVal, oldVal) => {
    if (newVal?.length! > limitNum.value) {
      //如果选中的个数超出限制（如点了全选按钮）则将多出的取消选中
      for (let i = 0; i < newVal?.length!; i++) {
        const obj = proTableRef.value?.tableData.find(item => item.id === newVal![i]);
        if (obj) {
          if (i >= limitNum.value) {
            proTableRef.value?.element?.toggleRowSelection(obj, false);
          } else {
            proTableRef2.value?.element?.toggleRowSelection(obj, true);
          }
        }
      }
    } else {
      newVal?.forEach(item => {
        if (!oldVal?.includes(item)) {
          const obj = proTableRef.value?.tableData.find(i => i.id === item);
          if (obj) {
            proTableRef2.value?.element?.toggleRowSelection(obj, true);
          }
        }
      });
      oldVal?.forEach(item => {
        if (!newVal?.includes(item)) {
          const obj = proTableRef.value?.tableData.find(i => i.id === item);
          if (obj) {
            proTableRef2.value?.element?.toggleRowSelection(obj, false);
          }
        }
      });
    }
    preSelectedCounts.value = newVal?.length ?? 0;
  }
);
const onOpened = () => {
  setTimeout(() => {
    if (proTableRef.value?.searchParam) {
      proTableRef.value.searchParam.includeSub = includeSub;
    }
    reset();
    initParam.allowDisabledUser = allowDisabledUser;
    initParam.compId = compId;
    initParam.apiUrl = apiUrl;
    initParam.deptIds = deptIds;
    initParam.postIds = postIds;
    initParam.roleIds = roleIds;
    initParam.includeSub = includeSub || true;
    // reset 内部已调用 getTableList，searchParam 现在已同步正确的 includeSub
    postApi()
      .getSimpleTree(compId)
      .then(res => {
        postTreeToShow.value = res.data;
        postLoading.value = false;
      })
      .catch(() => (postLoading.value = false));
    deptApi()
      .getSimpleTree(compId)
      .then(res => {
        deptTreeToShow.value = res.data;
        deptLoading.value = false;
      })
      .catch(() => (deptLoading.value = false));
    if (proTableRef.value!.radio) {
      proTableRef.value!.radio = "";
    }
  }, 0);
};
onMounted(() => {
  if (includeSub) {
    columns.splice(3, 0, {
      prop: "includeSub",
      label: "包含下级",
      isShow: false,
      search: {
        el: "switch",
        props: {
          onChange: () => {
            proTableRef.value?.getTableList();
          }
        },
        defaultValue: includeSub
      }
    });
  }
});
const acceptParams = (selectedUsers?: SimpleUserType[]) => {
  show.value = true;
  deptTreeToShow.value = [];
  postTreeToShow.value = [];
  deptLoading.value = true;
  postLoading.value = true;
  if (selectedUsers && selectedUsers.length > 0) {
    defaultSelectedList.value = selectedUsers;
    setTimeout(() => {
      selectedUsers.forEach(item => {
        proTableRef.value?.element?.toggleRowSelection(item, true);
        proTableRef2.value?.element?.toggleRowSelection(item, true);
      });
    }, 10);
  }
};
defineExpose({ acceptParams });
</script>
<style lang="scss" scoped>
.selected-list {
  width: 250px;
}

:deep(.selected-list .card) {
  padding: 0;
  margin-left: var(--element-spacing);
  border: none;
}

:deep(.selected-list .card .table-header .header-button-lf .el-button) {
  margin: 1px 1px 7px 1px;
}
</style>
