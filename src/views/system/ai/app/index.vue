<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="true" :request-api="aiAppApi().getList">
      <!-- 表格 header 按钮 -->
      <template #tableHeader="scope: { selectedListIds: string[]; isSelected: boolean }">
        <el-button v-auth="PERMS.AI_APP_EDIT" circle plain type="primary" @click="openDialog('add')">
          <Icon icon="ep:plus" width="20" />
        </el-button>
        <el-popconfirm :title="`确定删除选中的${scope.selectedListIds.length}个应用？`" width="220" @confirm="batchDelete(scope.selectedListIds)">
          <template #reference>
            <span class="ml12">
              <el-button v-auth="PERMS.AI_APP_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                <Icon icon="ep:delete" width="20" />
              </el-button>
            </span>
          </template>
        </el-popconfirm>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope: { row: AiAppVO }">
        <el-tooltip :enterable="false" content="聊天记录" effect="dark" placement="top">
          <el-button
            v-auth="PERMS.AI_CHAT_LIST"
            class="minBtn"
            icon="ChatDotRound"
            link
            type="info"
            @click="openChatHistory(scope.row)"
          />
        </el-tooltip>
        <el-tooltip :enterable="false" content="试聊" effect="dark" placement="top">
          <el-button
            v-auth="PERMS.AI_APP_EDIT"
            class="minBtn"
            icon="ChatLineRound"
            link
            type="warning"
            @click="openTestChat(scope.row)"
          />
        </el-tooltip>
        <el-tooltip v-if="scope.row.status === 'DRAFT'" :enterable="false" content="发布" effect="dark" placement="top">
          <el-button
            v-auth="PERMS.AI_APP_PUBLISH"
            :loading="publishingId === scope.row.id"
            class="minBtn"
            icon="Promotion"
            link
            type="success"
            @click="publish(scope.row)"
          />
        </el-tooltip>
        <el-popconfirm
          v-if="scope.row.status === 'PUBLISHED'"
          :hide-after="0"
          :title="`确定取消发布应用[${scope.row.name}]？取消后该应用将不可在页面中选用`"
          width="300"
          @confirm="unpublish(scope.row)"
        >
          <template #reference>
            <span class="minBtn">
              <el-tooltip :enterable="false" content="取消发布" effect="dark" placement="top">
                <el-button v-auth="PERMS.AI_APP_PUBLISH" icon="RefreshLeft" link type="info" />
              </el-tooltip>
            </span>
          </template>
        </el-popconfirm>
        <el-button
          v-auth="PERMS.AI_APP_EDIT"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除应用[${scope.row.name}]？历史会话将保留`"
          width="260"
          @confirm="batchDelete([scope.row.id])"
        >
          <template #reference>
            <span class="minBtn">
              <el-button v-auth="PERMS.AI_APP_DELETE" icon="Delete" link type="danger" />
            </span>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <AppDialog ref="appDialogRef" @on-data-change="reload" />
    <TestChatDrawer ref="testChatDrawerRef" />
    <ChatHistoryDrawer ref="chatHistoryDrawerRef" />
  </div>
</template>
<script lang="tsx" setup>
import { aiAppApi, aiModelApi } from "@/api/modules/system/ai";
import ProTable from "@/components/ProTable/index.vue";
import { onMounted, reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/offline";
import { ElMessage } from "element-plus";
import AppDialog from "./appDialog.vue";
import TestChatDrawer from "./testChatDrawer.vue";
import ChatHistoryDrawer from "./chatHistoryDrawer.vue";

defineOptions({ name: "AiApp" });
const proTableRef = ref<ProTableInstance>();
const appDialogRef = ref<InstanceType<typeof AppDialog>>();
const testChatDrawerRef = ref<InstanceType<typeof TestChatDrawer>>();
const chatHistoryDrawerRef = ref<InstanceType<typeof ChatHistoryDrawer>>();
//对话模型id→名称映射（列表置空时生效前短暂展示id兜底）
const modelNameMap = ref<Record<string, string>>({});
const columns = reactive<ColumnProps<AiAppVO>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "name", label: "应用名称", minWidth: 150, search: { el: "input" } },
  { prop: "description", label: "描述", minWidth: 200, showOverflowTooltip: true },
  {
    prop: "modelId",
    label: "对话模型",
    minWidth: 160,
    showOverflowTooltip: true,
    render: scope => modelNameMap.value[scope.row.modelId || ""] || scope.row.modelId || ""
  },
  {
    prop: "status",
    label: "状态",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "草稿", value: "DRAFT" },
      { label: "已发布", value: "PUBLISHED" }
    ],
    render: scope => (
      <el-tag type={scope.row.status === "PUBLISHED" ? "success" : "info"}>
        {scope.row.status === "PUBLISHED" ? "已发布" : "草稿"}
      </el-tag>
    )
  },
  { prop: "operation", label: "操作", width: 200, fixed: "right" }
]);
const publishingId = ref("");
const reload = () => {
  proTableRef.value?.getTableList();
};
const openDialog = (mode: OpenDialogTypeWithoutView, row?: AiAppVO) => {
  appDialogRef.value?.acceptParams(mode, row);
};
const openTestChat = (row: AiAppVO) => {
  testChatDrawerRef.value?.open(row);
};
const openChatHistory = (row: AiAppVO) => {
  chatHistoryDrawerRef.value?.open(row);
};
//发布应用（发布后可在动态页面的AI助手组件中选用）
const publish = (row: AiAppVO) => {
  publishingId.value = row.id;
  aiAppApi()
    .publish(row.id)
    .then(() => {
      ElMessage.success(`应用[${row.name}]已发布`);
      proTableRef.value?.getTableList();
    })
    .finally(() => (publishingId.value = ""));
};
//取消发布（回到草稿；已配置该应用的页面对话将不可用）
const unpublish = (row: AiAppVO) => {
  aiAppApi()
    .unpublish(row.id)
    .then(() => {
      ElMessage.success(`应用[${row.name}]已取消发布`);
      proTableRef.value?.getTableList();
    });
};
const batchDelete = (ids: string[]) => {
  if (!ids.length) return;
  aiAppApi()
    .delete(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      proTableRef.value?.getTableList();
    });
};
onMounted(async () => {
  const { data } = await aiModelApi().getLabelValueList("DIALOG");
  const map: Record<string, string> = {};
  data.forEach(item => (map[item.value] = item.label));
  modelNameMap.value = map;
});
</script>
<style lang="scss" scoped></style>
