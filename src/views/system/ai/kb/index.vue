<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="true" :request-api="aiKbApi().getList">
      <!-- 表格 header 按钮 -->
      <template #tableHeader="scope: { selectedListIds: string[]; isSelected: boolean }">
        <el-button v-auth="PERMS.AI_KB_EDIT" circle plain type="primary" @click="openDialog('add')">
          <Icon icon="ep:plus" width="20" />
        </el-button>
        <el-popconfirm :title="`确定删除选中的${scope.selectedListIds.length}个知识库？`" width="220" @confirm="batchDelete(scope.selectedListIds)">
          <template #reference>
            <span class="ml12">
              <el-button v-auth="PERMS.AI_KB_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                <Icon icon="ep:delete" width="20" />
              </el-button>
            </span>
          </template>
        </el-popconfirm>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope: { row: AiKbVO }">
        <el-tooltip :enterable="false" content="文档管理" effect="dark" placement="top">
          <el-button
            v-auth="PERMS.AI_KB_DOC_LIST"
            class="minBtn"
            icon="Document"
            link
            type="primary"
            @click="openDocDrawer(scope.row)"
          />
        </el-tooltip>
        <el-button
          v-auth="PERMS.AI_KB_EDIT"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除知识库[${scope.row.name}]？库内文档与编码数据将一并删除`"
          width="300"
          @confirm="batchDelete([scope.row.id])"
        >
          <template #reference>
            <span class="minBtn">
              <el-button v-auth="PERMS.AI_KB_DELETE" icon="Delete" link type="danger" />
            </span>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <KbDialog ref="kbDialogRef" @on-data-change="reload" />
    <KbDocDrawer ref="kbDocDrawerRef" />
  </div>
</template>
<script lang="ts" setup>
import { aiKbApi, aiModelApi } from "@/api/modules/system/ai";
import ProTable from "@/components/ProTable/index.vue";
import { onMounted, reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/offline";
import { ElMessage } from "element-plus";
import KbDialog from "./kbDialog.vue";
import KbDocDrawer from "./kbDocDrawer.vue";

defineOptions({ name: "AiKb" });
const proTableRef = ref<ProTableInstance>();
const kbDialogRef = ref<InstanceType<typeof KbDialog>>();
const kbDocDrawerRef = ref<InstanceType<typeof KbDocDrawer>>();
//向量化模型id→名称映射（列表置空时生效前短暂展示id兜底）
const modelNameMap = ref<Record<string, string>>({});
const columns = reactive<ColumnProps<AiKbVO>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "name", label: "知识库名称", minWidth: 150, search: { el: "input" } },
  { prop: "description", label: "描述", minWidth: 200, showOverflowTooltip: true },
  {
    prop: "embeddingModelId",
    label: "向量化模型",
    minWidth: 160,
    showOverflowTooltip: true,
    render: scope => modelNameMap.value[scope.row.embeddingModelId || ""] || scope.row.embeddingModelId || ""
  },
  { prop: "dim", label: "向量维度", width: 90 },
  { prop: "operation", label: "操作", width: 130, fixed: "right" }
]);
const reload = () => {
  proTableRef.value?.getTableList();
};
const openDialog = (mode: OpenDialogTypeWithoutView, row?: AiKbVO) => {
  kbDialogRef.value?.acceptParams(mode, row);
};
const openDocDrawer = (row: AiKbVO) => {
  kbDocDrawerRef.value?.open(row);
};
const batchDelete = (ids: string[]) => {
  if (!ids.length) return;
  aiKbApi()
    .delete(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      proTableRef.value?.getTableList();
    });
};
onMounted(async () => {
  const { data } = await aiModelApi().getLabelValueList("EMBEDDING");
  const map: Record<string, string> = {};
  data.forEach(item => (map[item.value] = item.label));
  modelNameMap.value = map;
});
</script>
<style lang="scss" scoped></style>
