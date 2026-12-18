<template>
  <el-row style="height: 100%">
    <div class="table-box">
      <ProTable
        ref="userBizTableRef"
        :columns="userBizColumns"
        :init-param="userBizInitParam"
        :request-api="permApi().getBizPermByUser"
        title="业务数据权限"
      >
        <!-- 表格 header 按钮 -->
        <template #tableHeader>
          <div style="display: flex">
            <el-form-item label="选择用户" style="margin-right: 10px">
              <SelectUser @on-selected="onUserSelected" style="width: 240px" />
            </el-form-item>
          </div>
        </template>
      </ProTable>
    </div>
  </el-row>
</template>
<script lang="tsx" setup>
import SelectUser from "@/components/SelectUser/index.vue";
import { reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { permApi } from "@/api/modules/platform/perm";

const userBizTableRef = ref<ProTableInstance>();
// 未选用户时传 "0"，后端查不到数据，避免无参请求报错
const userBizInitParam = ref({ userId: "0" });

const PERM_TAG: Record<string, { label: string; type: string }> = {
  page: { label: "列表查询", type: "primary" },
  get: { label: "表单详情", type: "success" },
  start: { label: "发起流程", type: "warning" },
  edit: { label: "直接编辑", type: "danger" },
  flowEdit: { label: "流程编辑", type: "info" }
};

const userBizColumns = reactive<ColumnProps<BizPermRow>[]>([
  { prop: "account", label: "账号", width: 130 },
  { prop: "name", label: "姓名", width: 130 },
  { prop: "roleName", label: "角色", minWidth: 160, showOverflowTooltip: true },
  { prop: "businessName", label: "业务", minWidth: 160, showOverflowTooltip: true },
  {
    prop: "perms",
    label: "权限",
    width: 190,
    render: scope => {
      const perms = (scope.row.perms ?? "").split(",").filter(Boolean);
      return (
        <>
          {perms.map(p => {
            const tag = PERM_TAG[p];
            return <el-tag type={tag?.type ?? "info"} style="margin-right: 5px">{tag?.label ?? p}</el-tag>;
          })}
        </>
      );
    }
  },
  { prop: "sourceName", label: "权限来源", minWidth: 240, showOverflowTooltip: true }
]);

const onUserSelected = (list: SimpleUserType[]) => {
  userBizTableRef.value!.pageable.pageNum = 1;
  userBizInitParam.value.userId = list.length > 0 ? list[0].id : "0";
  userBizTableRef.value?.search();
};
</script>
<style lang="scss" scoped>
:deep(.success-row) {
  --el-table-tr-bg-color: var(--el-color-success-light-9);
}

:deep(.card) {
  border: none;
  padding: 0;
}
</style>
