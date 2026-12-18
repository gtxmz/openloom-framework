<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :request-api="noticeApi().getManagePageList">
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-tooltip :enterable="false" content="新增通知" placement="top">
          <el-button v-auth="PERMS.NOTICE_EDIT" circle plain type="primary" icon="Plus" @click="openDialog()" />
        </el-tooltip>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button
          v-auth="PERMS.NOTICE_LIST"
          class="minBtn"
          icon="View"
          link
          type="info"
          @click="openDialog('view', scope.row)"
        />
        <el-button v-auth="PERMS.NOTICE_LIST" class="minBtn" icon="User" link type="info" @click="openRecipient(scope.row)" />
        <el-button
          v-auth="PERMS.NOTICE_EDIT"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除通知[${scope.row.title}]？`"
          width="200"
          @confirm="handleDelete(scope.row)"
        >
          <template #reference>
            <span class="minBtn">
              <el-button v-auth="PERMS.NOTICE_DELETE" icon="Delete" link type="danger" />
            </span>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <NoticeDialog ref="noticeDialogRef" @onDataChange="proTableRef?.getTableList()" />
    <RecipientDrawer ref="recipientDrawerRef" />
  </div>
</template>
<!--通知管理-->
<script lang="tsx" setup>
import ProTable from "@/components/ProTable/index.vue";
import { reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { noticeApi } from "@/api/modules/platform/notice";
import { noticeType, scopeType } from "@/utils/dict";
import { hasPerms, PERMS } from "@/utils/perms";
import { ElMessage } from "element-plus";
import NoticeDialog from "@/views/platform/notice/noticeDialog.vue";
import RecipientDrawer from "@/views/platform/notice/recipientDrawer.vue";

defineOptions({ name: "Notice" });

const proTableRef = ref<ProTableInstance>();
const noticeDialogRef = ref<InstanceType<typeof NoticeDialog>>();
const recipientDrawerRef = ref<InstanceType<typeof RecipientDrawer>>();
const columns = reactive<ColumnProps<NoticeVO>[]>([
  {
    prop: "title",
    label: "标题",
    minWidth: 220,
    search: { el: "input" }
  },
  {
    prop: "type",
    label: "类型",
    width: 90,
    tag: true,
    enum: [...noticeType],
    search: { el: "select" }
  },
  {
    prop: "scopeType",
    label: "范围",
    width: 110,
    tag: true,
    enum: [...scopeType]
  },
  {
    prop: "urgent",
    label: "紧急",
    width: 90,
    render: scope => {
      const { urgent, urgentExp } = scope.row;
      // urgentExp 存在且已过期 → 降级为普通样式（不显示紧急标签）
      const isExpired = !!urgentExp && new Date(urgentExp).getTime() < Date.now();
      return urgent && !isExpired ? <el-tag type="danger">紧急</el-tag> : <span>--</span>;
    }
  },
  {
    prop: "top",
    label: "置顶",
    width: 90,
    render: scope => (scope.row.top ? <el-tag type="warning">置顶</el-tag> : <span>--</span>)
  },
  {
    prop: "topSort",
    label: "置顶排序",
    width: 120,
    sortable: true
  },
  {
    prop: "enable",
    label: "启用",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "启用", value: true },
      { label: "停用", value: false }
    ],
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "停用" : "启用"}通知[${scope.row.title}]？`}
          onConfirm={() => changeStatus(scope.row)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(PERMS.NOTICE_EDIT)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.enable}
                active-value={true}
                inactive-value={false}
                disabled={!hasPerms(PERMS.NOTICE_EDIT)}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  {
    prop: "time",
    label: "创建时间",
    minWidth: 170
  },
  { prop: "operation", label: "操作", width: 150, fixed: "right" }
]);
//打开对话框（新增、查看、编辑）
const openDialog = (mode: OpenDialogType = "add", row: NoticeVO = {} as NoticeVO) => {
  noticeDialogRef.value?.acceptParams({ mode, row });
};
//打开接收人抽屉（停用状态的通知也可查看接收人）
const openRecipient = (row: NoticeVO) => {
  recipientDrawerRef.value?.acceptParams({ row });
};
//启用/停用（先翻转，调接口失败后回滚）
const changeStatus = (row: NoticeVO) => {
  row.enable = !row.enable;
  noticeApi()
    .changeStatus(row.id, row.enable)
    .then(() => {
      ElMessage.success("操作成功！");
      proTableRef.value?.getTableList();
    })
    .catch(() => setTimeout(() => (row.enable = !row.enable), 200));
};
//删除通知
const handleDelete = (row: NoticeVO) => {
  noticeApi()
    .delete(row.id)
    .then(() => {
      ElMessage.success("删除成功！");
      // 删除的是当前页最后一条数据且不在第一页时，先回退一页再刷新，避免停留在超出总页数的空页
      const proTable = proTableRef.value;
      if (proTable && proTable.tableData.length === 1 && proTable.pageable.pageNum > 1) {
        proTable.pageable.pageNum -= 1;
      }
      proTableRef.value?.getTableList();
    });
};
</script>
<style lang="scss" scoped></style>
