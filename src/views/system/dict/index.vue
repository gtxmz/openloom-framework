<template>
  <div class="main-box dict-wrapper">
    <!-- 左侧字典列表 -->
    <div class="table-box">
      <ProTable
        ref="proTableRef"
        :columns="columns"
        :pagination="false"
        :request-api="dyDictApi().getList"
        :search-col="3"
        :tool-button="['refresh']"
        highlight-current-row
        title="字典列表"
        @row-click="onDictRowClick"
      >
        <!-- 表格 header 按钮 -->
        <template #tableHeader>
          <el-button circle plain type="primary" @click="openDictDialog('add')">
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </template>
        <!-- 操作列 -->
        <template #operation="scope">
          <el-button class="minBtn" icon="Edit" link type="primary" @click="openDictDialog('update', scope.row)" />
          <el-tooltip v-if="scope.row.system" :enterable="false" content="系统内置字典不允许删除" effect="dark" placement="top">
            <span class="ml12 minBtn">
              <el-button disabled icon="Delete" link type="danger" />
            </span>
          </el-tooltip>
          <el-popconfirm
            v-else
            :hide-after="0"
            :title="`确定删除字典[${scope.row.name}]？`"
            width="200"
            @confirm="deleteDict(scope.row)"
          >
            <template #reference>
              <span class="ml12 minBtn">
                <el-button :loading="deletingDictId === scope.row.id" icon="Delete" link type="danger" />
              </span>
            </template>
          </el-popconfirm>
        </template>
      </ProTable>
    </div>

    <!-- 右侧字典项管理 -->
    <div class="dict-item-panel">
      <ProTable
        ref="itemProTableRef"
        :columns="itemColumns"
        :data-callback="itemDataCallback"
        :init-param="itemInitParam"
        :pagination="false"
        :request-api="requestItemApi"
        :tool-button="['refresh']"
        :tree-props="currentDict?.tree ? { children: 'children' } : undefined"
        default-expand-all
      >
        <template #tableHeader>
          <span class="item-title">字典项{{ currentDict ? ` - ${currentDict.name}` : "" }}</span>
          <el-tooltip v-if="currentDict?.tree" :enterable="false" content="展开/折叠" effect="dark" placement="top">
            <el-button circle plain type="info" @click="toggleExpandAll()">
              <Icon icon="ep:sort" width="20" />
            </el-button>
          </el-tooltip>
          <el-button :disabled="!currentDict" circle plain type="primary" @click="openItemDialog('add')">
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </template>
        <template #empty>
          <img alt="notData" src="@/assets/images/notData.png" />
          <div>{{ currentDict ? "暂无数据" : "请选择左侧字典" }}</div>
        </template>
      </ProTable>
    </div>

    <DictDialog ref="dictDialogRef" @on-data-change="onDictChanged" />
    <DictItemDialog ref="dictItemDialogRef" @on-data-change="loadItemList" />
  </div>
</template>

<script lang="tsx" setup>
import { reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { dyDictApi } from "@/api/modules/system/dict";
import DictDialog from "./dictDialog.vue";
import DictItemDialog from "./dictItemDialog.vue";
import { Icon } from "@iconify/vue/offline";

defineOptions({ name: "Dict" });

const proTableRef = ref<ProTableInstance>();
const dictDialogRef = ref<InstanceType<typeof DictDialog>>();
const dictItemDialogRef = ref<InstanceType<typeof DictItemDialog>>();
const itemProTableRef = ref<ProTableInstance>();

// 当前选中的字典
const currentDict = ref<DictVO | null>(null);
// 字典项查询参数（变化时 ProTable 自动重新请求）
const itemInitParam = reactive<{ dictId?: string }>({});
const deletingDictId = ref("");
const deletingItemId = ref("");

// 字典列表表格配置
const columns = reactive<ColumnProps<DictVO>[]>([
  { prop: "name", label: "字典名称", search: { el: "input" }, minWidth: 120, align: "left" },
  { prop: "code", label: "字典编码", search: { el: "input" }, minWidth: 120, align: "left" },
  {
    prop: "system",
    label: "系统",
    width: 70,
    render: scope => (scope.row.system ? <el-tag type="warning">系统</el-tag> : <span>-</span>)
  },
  { prop: "sort", label: "排序", width: 70 },
  {
    prop: "tree",
    label: "树形",
    width: 70,
    render: scope => <el-tag type={scope.row.tree ? "success" : "info"}>{scope.row.tree ? "是" : "否"}</el-tag>
  },
  {
    prop: "enable",
    label: "启用",
    width: 80,
    render: scope =>
      scope.row.system ? (
        <el-tooltip enterable={false} content="系统内置字典不允许修改启用状态" effect="dark" placement="top">
          <span>
            <el-switch model-value={scope.row.enable} active-value={true} inactive-value={false} disabled />
          </span>
        </el-tooltip>
      ) : (
        <el-popconfirm
          title={`确定${scope.row.enable ? "停用" : "启用"}字典[${scope.row.name}]？`}
          onConfirm={() => changeDictEnable(scope.row)}
          width={200}
          hide-after={0}
        >
          {{
            reference: () => <el-switch model-value={scope.row.enable} active-value={true} inactive-value={false} />
          }}
        </el-popconfirm>
      )
  },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);

// 字典项表格配置（tsx render 列，scope.row 自动推导为 DictItemVO）
const itemColumns = reactive<ColumnProps<DictItemVO>[]>([
  {
    prop: "name",
    label: "字典项名称",
    minWidth: 160,
    align: "left",
    render: scope => (
      <>
        {currentDict.value?.tree && !scope.treeNode && <span class="tree-leaf-spacer" />}
        {scope.row.name}
      </>
    )
  },
  { prop: "value", label: "字典项值", minWidth: 120 },
  { prop: "sort", label: "排序", width: 80 },
  {
    prop: "enable",
    label: "启用",
    width: 80,
    render: scope => (
      <el-popconfirm
        title={`确定${scope.row.enable ? "停用" : "启用"}字典项[${scope.row.name}]？`}
        onConfirm={() => changeItemEnable(scope.row)}
        width={200}
        hide-after={0}
      >
        {{
          reference: () => <el-switch model-value={scope.row.enable} active-value={true} inactive-value={false} />
        }}
      </el-popconfirm>
    )
  },
  {
    prop: "operation",
    label: "操作",
    width: 100,
    fixed: "right",
    render: scope => (
      <>
        {currentDict.value?.tree && (
          <el-tooltip enterable={false} content="新增子项" placement="top">
            <el-button class="minBtn" icon="Plus" link type="primary" onClick={() => openItemDialog("add", scope.row)} />
          </el-tooltip>
        )}
        <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => openItemDialog("update", scope.row)} />
        {currentDict.value?.system ? (
          <el-tooltip enterable={false} content="系统内置字典的字典项不允许删除" effect="dark" placement="top">
            <span class="ml12 minBtn">
              <el-button disabled icon="Delete" link type="danger" />
            </span>
          </el-tooltip>
        ) : (
          <el-popconfirm
            title={`确定删除字典项[${scope.row.name}]？`}
            onConfirm={() => deleteItem(scope.row)}
            width={200}
            hide-after={0}
          >
            {{
              reference: () => (
                <span class="ml12 minBtn">
                  <el-button loading={deletingItemId.value === scope.row.id} icon="Delete" link type="danger" />
                </span>
              )
            }}
          </el-popconfirm>
        )}
      </>
    )
  }
]);
// 字典项请求（未选择字典时返回空数据）
const requestItemApi = (params: { dictId?: string }) => {
  if (!params.dictId) return Promise.resolve({ data: [] });
  return dyDictApi().getItemListById(params.dictId);
};

// 将平铺字典项列表构建为树形结构（仅树形字典时转换）
const buildItemTree = (list: DictItem[]): DictItem[] => {
  const map = new Map<string, DictItem>();
  list.forEach(item => map.set(item.id!, item));
  const roots: DictItem[] = [];
  list.forEach(item => {
    const parent = item.parentId ? map.get(item.parentId) : undefined;
    if (parent) {
      (parent.children ??= []).push(item);
    } else {
      roots.push(item);
    }
  });
  return roots;
};

// 字典项数据处理（树形字典时将平铺数据转为树形）
const itemDataCallback = (data: DictItemVO[]) => {
  if (!currentDict.value?.tree) return data;
  return buildItemTree(data);
};

// 展开/折叠所有行
let isExpandAll = true;
const toggleExpandAll = () => {
  isExpandAll = !isExpandAll;
  itemProTableRef.value?.tableData.forEach(expandRow);
};
const expandRow = (row: DictItem) => {
  itemProTableRef.value?.element?.toggleRowExpansion(row, isExpandAll);
  row.children?.forEach(expandRow);
};

// 点击字典行，加载右侧字典项
const onDictRowClick = (row: DictVO) => {
  currentDict.value = row;
  isExpandAll = true;
  itemInitParam.dictId = row.id;
};

// 刷新字典项列表
const loadItemList = () => {
  itemProTableRef.value?.getTableList();
};

// 切换字典启用状态
const changeDictEnable = (row: DictVO) => {
  dyDictApi()
    .addOrUpdate({ ...row, enable: !row.enable })
    .then(() => {
      row.enable = !row.enable;
      ElMessage.success("更新成功");
    });
};

// 删除字典
const deleteDict = (row: DictVO) => {
  deletingDictId.value = row.id;
  dyDictApi()
    .delete(row.id)
    .then(() => {
      deletingDictId.value = "";
      ElMessage.success("删除成功");
      if (currentDict.value?.id === row.id) {
        currentDict.value = null;
        itemInitParam.dictId = undefined;
      }
      proTableRef.value?.getTableList();
    })
    .catch(() => (deletingDictId.value = ""));
};

// 切换字典项启用状态
const changeItemEnable = (row: DictItemVO) => {
  dyDictApi()
    .addOrUpdateItem({ ...row, enable: !row.enable })
    .then(() => {
      row.enable = !row.enable;
      ElMessage.success("更新成功");
    });
};

// 删除字典项
const deleteItem = (row: DictItemVO) => {
  deletingItemId.value = row.id;
  dyDictApi()
    .deleteItem(row.id)
    .then(() => {
      deletingItemId.value = "";
      ElMessage.success("删除成功");
      loadItemList();
    })
    .catch(() => (deletingItemId.value = ""));
};

// 打开字典对话框
const openDictDialog = (mode: OpenDialogTypeWithoutView, row?: DictVO) => {
  dictDialogRef.value?.acceptParams(mode, row);
};

// 打开字典项对话框（add + row 表示新增子项）
const openItemDialog = (mode: OpenDialogTypeWithoutView, row?: DictItemVO) => {
  if (!currentDict.value) return;
  dictItemDialogRef.value?.acceptParams(mode, currentDict.value, itemProTableRef.value?.tableData ?? [], row);
};

// 字典新增/编辑完成后刷新列表
const onDictChanged = () => {
  proTableRef.value?.getTableList();
  // 刷新后重新选中当前字典行
  if (currentDict.value) {
    const id = currentDict.value.id;
    setTimeout(() => {
      const found = (proTableRef.value?.tableData as DictVO[])?.find(d => d.id === id);
      if (found) {
        currentDict.value = found;
        proTableRef.value?.element?.setCurrentRow(found);
      }
    });
  }
};
</script>

<style lang="scss" scoped>
.dict-wrapper {
  gap: var(--element-spacing);

  .table-box {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    height: 100%;
    overflow: hidden;
  }

  .dict-item-panel {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;

    // 树形表格叶子节点占位符：ProTable 插槽渲染方式不会触发 el-table 内置 placeholder，
    // 手动补齐与展开图标(.el-table__expand-icon: 23px)等宽的占位，使文字起始位置对齐
    :deep(.tree-leaf-spacer) {
      display: inline-block;
      width: 20px;
      height: 23px;
    }

    .item-title {
      display: inline-block;
      margin-right: 12px;
      font-size: 16px;
      font-weight: bold;
      line-height: 32px;
      color: var(--el-color-info-dark-2);
      letter-spacing: 0.5px;
    }
  }
}
</style>
