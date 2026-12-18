<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="false"
      :request-api="companyApi().getList"
      :default-sort="{ prop: 'sort', order: 'ascending' }"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-button v-auth="'*'" circle plain type="primary" @click="openDialog()">
          <Icon icon="mdi:web-plus" width="20" />
        </el-button>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button class="minBtn" icon="View" link type="info" @click="openDialog('view', scope.row)" />
        <el-button v-auth="'*'" class="minBtn" icon="Edit" link type="primary" @click="openDialog('update', scope.row)" />
      </template>
    </ProTable>
    <CompDialog ref="compDialogRef" @onDataChange="proTableRef?.getTableList()" />
  </div>
</template>
<!--公司/租户管理-->
<script lang="tsx" setup>
import ProTable from "@/components/ProTable/index.vue";
import { reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { companyApi } from "@/api/modules/system/company";
import { Icon } from "@iconify/vue/offline";
import CompDialog from "@/views/system/comp/compDialog.vue";
import { hasPerms } from "@/utils/perms";
import { ElMessage } from "element-plus";

const proTableRef = ref<ProTableInstance>();
const compDialogRef = ref<InstanceType<typeof CompDialog>>();
const columns = reactive<ColumnProps<Company>[]>([
  {
    prop: "code",
    label: "编码",
    search: { el: "input" }
  },
  {
    prop: "name",
    label: "名称",
    search: { el: "input" }
  },
  {
    prop: "domainServer",
    label: "域控地址"
  },
  {
    prop: "domainServerPort",
    label: "域控端口"
  },
  {
    prop: "domainName",
    label: "域账号前缀"
  },
  {
    prop: "enable",
    label: "状态",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "启用", value: true },
      { label: "停用", value: false }
    ],
    changeSortable: true,
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "停用" : "启用"}公司/租户[${scope.row.name}]？`}
          onConfirm={() => changeStatus(scope.row)}
          width={200}
          hide-after={0}
          disabled={!hasPerms("*")}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch model-value={scope.row.enable} active-value={true} inactive-value={false} disabled={!hasPerms("*")} />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  {
    prop: "sort",
    label: "排序",
    sortable: true,
    width: 80
  },
  { prop: "operation", label: "操作", width: 140, fixed: "right" }
]);
//打开对话框（新增、查看、编辑）
const openDialog = (mode: OpenDialogType = "add", row: Company = {} as Company) => {
  compDialogRef.value?.acceptParams({
    dialog: {
      mode,
      show: true
    },
    form: row
  });
};
const changeStatus = (row: Company) => {
  row.enable = !row.enable;
  companyApi()
    .changeStatus(row.id!, row.enable)
    .then(() => {
      ElMessage.success("操作成功！");
      proTableRef.value?.getTableList();
    })
    .catch(() => setTimeout(() => (row.enable = !row.enable), 200));
};
</script>
<style lang="scss" scoped></style>
