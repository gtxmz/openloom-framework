<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="true" :request-api="aiModelApi().getList">
      <!-- 表格 header 按钮 -->
      <template #tableHeader="scope: { selectedListIds: string[]; isSelected: boolean }">
        <el-button v-auth="PERMS.AI_MODEL_EDIT" circle plain type="primary" @click="openDialog('add')">
          <Icon icon="ep:plus" width="20" />
        </el-button>
        <el-popconfirm :title="`确定删除选中的${scope.selectedListIds.length}个模型？`" width="220" @confirm="batchDelete(scope.selectedListIds)">
          <template #reference>
            <span class="ml12">
              <el-button v-auth="PERMS.AI_MODEL_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                <Icon icon="ep:delete" width="20" />
              </el-button>
            </span>
          </template>
        </el-popconfirm>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope: { row: AiModelVO }">
        <el-tooltip :enterable="false" content="测试连通" effect="dark" placement="top">
          <el-button
            v-auth="PERMS.AI_MODEL_EDIT"
            :loading="testingId === scope.row.id"
            class="minBtn"
            icon="Connection"
            link
            type="success"
            @click="testModel(scope.row)"
          />
        </el-tooltip>
        <el-button
          v-auth="PERMS.AI_MODEL_EDIT"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除模型[${scope.row.name}]？`"
          width="200"
          @confirm="batchDelete([scope.row.id])"
        >
          <template #reference>
            <span class="minBtn">
              <el-button
                v-auth="PERMS.AI_MODEL_DELETE"
                :loading="deletingId === scope.row.id"
                icon="Delete"
                link
                type="danger"
              />
            </span>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <ModelDialog ref="modelDialogRef" @on-data-change="reload" />
  </div>
</template>
<script lang="tsx" setup>
import { aiModelApi } from "@/api/modules/system/ai";
import ProTable from "@/components/ProTable/index.vue";
import { reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/offline";
import { ElMessage } from "element-plus";
import ModelDialog from "./modelDialog.vue";

defineOptions({ name: "AiModel" });
const proTableRef = ref<ProTableInstance>();
const modelDialogRef = ref<InstanceType<typeof ModelDialog>>();
const columns = reactive<ColumnProps<AiModelVO>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "name", label: "模型名称", minWidth: 150, search: { el: "input" } },
  {
    prop: "type",
    label: "模型类型",
    width: 110,
    search: { el: "select" },
    enum: [
      { label: "对话模型", value: "DIALOG" },
      { label: "向量化模型", value: "EMBEDDING" }
    ],
    render: scope => (
      <el-tag type={scope.row.type === "DIALOG" ? "primary" : "success"}>
        {scope.row.type === "DIALOG" ? "对话模型" : "向量化模型"}
      </el-tag>
    )
  },
  { prop: "modelName", label: "模型标识", minWidth: 160, showOverflowTooltip: true },
  { prop: "baseUrl", label: "接口地址", minWidth: 220, showOverflowTooltip: true },
  { prop: "dim", label: "向量维度", width: 90 },
  {
    prop: "enabled",
    label: "启用",
    width: 90,
    search: { el: "select" },
    enum: [
      { label: "启用", value: true },
      { label: "停用", value: false }
    ],
    render: scope => (
      <el-switch
        model-value={scope.row.enabled}
        loading={statusLoadingId.value === scope.row.id}
        onChange={(val: boolean) => handleChangeStatus(scope.row, val)}
      />
    )
  },
  { prop: "operation", label: "操作", width: 130, fixed: "right" }
]);
const testingId = ref("");
const deletingId = ref("");
const statusLoadingId = ref("");
const reload = () => {
  proTableRef.value?.getTableList();
};
const openDialog = (mode: OpenDialogTypeWithoutView, row?: AiModelVO) => {
  modelDialogRef.value?.acceptParams(mode, row);
};
//测试连通（apiKey为空且id非空时后端取库内已存密钥）
const testModel = async (row: AiModelVO) => {
  testingId.value = row.id;
  try {
    await aiModelApi().test({ ...row });
    ElMessage.success(`模型[${row.name}]连接成功`);
  } catch (e) {
    /* 失败提示全局已弹 */
  }
  testingId.value = "";
};
//切换启用状态：先取详情合并（接口为全字段覆盖更新，避免误清空不在列表中的配置项）
const handleChangeStatus = async (row: AiModelVO, val: boolean) => {
  statusLoadingId.value = row.id;
  try {
    const { data } = await aiModelApi().getById(row.id);
    await aiModelApi().update({ ...data, enabled: val });
    ElMessage.success("操作成功");
    proTableRef.value?.getTableList();
  } catch (e) {
    /* 失败提示全局已弹 */
  }
  statusLoadingId.value = "";
};
const batchDelete = (ids: string[]) => {
  if (!ids.length) return;
  aiModelApi()
    .delete(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      proTableRef.value?.getTableList();
    });
};
</script>
<style lang="scss" scoped></style>
