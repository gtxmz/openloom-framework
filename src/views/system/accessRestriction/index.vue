<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="false"
      :request-api="accessRestrictionApi().getList"
      :row-class-name="tableRowClassName"
      :tool-button="['refresh']"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-button circle plain type="primary" @click="openDialog()">
          <Icon icon="ep:plus" width="20" />
        </el-button>
        <el-tooltip :enterable="false" effect="dark" placement="top">
          <template #content>刷新缓存</template>
          <el-button v-auth="PERMS.AR_LIST" :disabled="refreshCaching" circle plain type="warning" @click="reloadCache()">
            <Icon v-show="refreshCaching" class="loading" icon="ep:loading" width="20" />
            <Icon v-show="!refreshCaching" icon="ep:refresh" width="20" />
          </el-button>
        </el-tooltip>
        <el-tooltip :enterable="false" effect="dark" placement="top">
          <template #content>查看缓存</template>
          <el-button v-auth="PERMS.AR_LIST" :disabled="refreshCaching" circle plain type="success" @click="viewCache()">
            <Icon icon="carbon:view" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <!-- 表格 操作 -->
      <template #operation="scope">
        <el-button class="minBtn" icon="View" link type="info" @click="openDialog('view', scope.row)" />
        <el-button
          :disabled="scope.row.buildIn"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm :hide-after="0" :title="`确定删除该策略？`" width="200" @confirm="deleteAR(scope.row.id)">
          <template #reference>
            <el-button
              :disabled="scope.row.buildIn"
              :loading="deletingId === scope.row.id"
              class="minBtn"
              icon="Delete"
              link
              type="danger"
            />
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <ArDialog ref="arDialogRef" @on-data-change="reload" />
  </div>
</template>
<!--访问限制管理界面-->
<script lang="tsx" setup>
import { onMounted, reactive, ref } from "vue";
import { accessRestrictionApi } from "@/api/modules/system/accessRestriction";
import ProTable from "@/components/ProTable/index.vue";
import ArDialog from "./arDialog.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { hasPerms, PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/offline";
import { deepClone } from "@/utils/dataUtil";
import dayjs from "dayjs";
import { ElMessage, ElMessageBox } from "element-plus";
import VueJsonPretty from "vue-json-pretty";
import "vue-json-pretty/lib/styles.css";

//ProTable 实例
const proTableRef = ref<ProTableInstance>();
const arDialogRef = ref<InstanceType<typeof ArDialog>>();
const columns = reactive<ColumnProps<AccessRestriction>[]>([
  { type: "index", label: "序号", width: 80 },
  { prop: "startIp", label: "起始IP", width: 140 },
  { prop: "endIp", label: "终止IP", width: 140 },
  {
    prop: "enable",
    label: "启用",
    width: 80,
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "停用" : "启用"}该策略？`}
          onConfirm={() => changeEnable(scope.row)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(PERMS.AR_EDIT)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.enable}
                active-value={true}
                inactive-value={false}
                disabled={!hasPerms(PERMS.AR_EDIT)}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  { prop: "startTime", label: "有效期起", width: 160 },
  { prop: "endTime", label: "有效期止", width: 160 },
  {
    prop: "type",
    label: "类型",
    width: 80,
    render: scope => {
      return (
        <el-tag type={scope.row.type === "ACCEPT" ? "success" : "danger"}>{scope.row.type === "ACCEPT" ? "允许" : "拒绝"}</el-tag>
      );
    }
  },
  { prop: "remark", label: "备注", minWidth: 180 },
  { prop: "sort", label: "排序", width: 80 },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);
const deletingId = ref<string>("");
const refreshCaching = ref(false);
const changingEnableId = ref<string>("");
const reloadCache = () => {
  refreshCaching.value = true;
  accessRestrictionApi()
    .refresh()
    .then(() => {
      ElMessage.success("刷新成功");
      refreshCaching.value = false;
    })
    .catch(() => (refreshCaching.value = false));
};
const viewCache = () => {
  accessRestrictionApi()
    .viewCache()
    .then(res => {
      ElMessageBox({
        title: "缓存内容",
        message: () => (
          <el-scrollbar max-height="500" style={{ width: "400px" }}>
            <VueJsonPretty data={res.data} />
          </el-scrollbar>
        )
      });
    });
};
const deleteAR = (id?: string) => {
  if (id) {
    deletingId.value = id;
    accessRestrictionApi()
      .delete([id])
      .then(() => {
        ElMessage.success("删除成功");
        deletingId.value = "";
        proTableRef.value?.getTableList();
      })
      .catch(() => (deletingId.value = ""));
  }
};
const changeEnable = (row: AccessRestriction) => {
  if (row && row.id) {
    changingEnableId.value = row.id!;
    let data = deepClone(row);
    data.enable = !row.enable;
    accessRestrictionApi()
      .addOrUpdate(data)
      .then(() => {
        ElMessage.success("修改成功");
        changingEnableId.value = "";
        proTableRef.value?.getTableList();
      })
      .catch(() => (changingEnableId.value = ""));
  }
};
const reload = () => {
  proTableRef.value?.getTableList();
};
const openDialog = (mode: OpenDialogType = "add", row: AccessRestriction = {} as AccessRestriction) => {
  arDialogRef.value?.acceptParams(mode, row);
};
const tableRowClassName = ({ row }: { row: AccessRestriction; rowIndex: number }) => {
  if (!row.enable) {
    return "table-row-disabled";
  }
  if (row.startTime) {
    let startTime = dayjs(row.startTime);
    if (dayjs().isBefore(startTime)) {
      return "table-row-disabled";
    }
  }
  if (row.endTime) {
    let endTime = dayjs(row.endTime);
    if (dayjs().isAfter(endTime)) {
      return "table-row-disabled";
    }
  }
  return "";
};
onMounted(() => {});
</script>
<style lang="scss" scoped></style>
