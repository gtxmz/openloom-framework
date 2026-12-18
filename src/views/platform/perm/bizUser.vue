<template>
  <div class="main-box">
    <TreeFilterResize :data="bizTreeData" :default-value="defaultBizId" :width="300" label="name" @change="onBizChange">
      <template #default="{ row }">
        <span :class="{ 'biz-disabled': row.data.type === 'business' && !row.data.enable }" class="bizTreeNode">
          <el-icon v-if="row.data.type === 'module'" class="bizTreeIcon icon-module"><Folder /></el-icon>
          <el-icon v-else-if="row.data.type === 'business'" class="bizTreeIcon icon-business"><Files /></el-icon>
          <el-icon v-else-if="row.data.type === 'perm'" class="bizTreeIcon icon-perm"><Key /></el-icon>
          {{ row.node.label }}
          <el-tag v-if="row.data.type === 'module'" type="primary" size="small">模块</el-tag>
          <el-tag v-else-if="row.data.type === 'business'" type="success" size="small">业务</el-tag>
          <el-tag v-else-if="row.data.type === 'perm'" type="info" size="small">权限</el-tag>
          <el-tag v-if="row.data.type === 'module' && row.data.system" type="warning" size="small">系统</el-tag>
        </span>
      </template>
    </TreeFilterResize>
    <div class="table-box">
      <ProTable
        v-if="loaded"
        ref="bizUserTableRef"
        :columns="bizUserColumns"
        :init-param="bizUserInitParam"
        :request-api="permApi().getUsersByBizPerm"
        title="用户列表"
      >
        <!-- 操作 -->
        <template #operation="scope">
          <el-tooltip :enterable="false" content="权限来源" effect="dark" placement="top">
            <el-button class="minBtn" icon="Link" link type="info" @click="showPermSource(scope.row)" />
          </el-tooltip>
        </template>
      </ProTable>
    </div>
  </div>
</template>
<script lang="tsx" setup>
import TreeFilterResize from "@/components/TreeFilter/TreeFilterResize.vue";
import { onMounted, reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { ElMessageBox } from "element-plus";
import { Folder, Files, Key } from "@element-plus/icons-vue";
import { permApi } from "@/api/modules/platform/perm";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import { BIZ_PERM_LABELS, BIZ_PERM_TYPES } from "@/utils/perms";

// 树节点扩展字段：模块/业务/权限点维度标识 + 停用状态（SimpleTreeType 之外的前端自用字段）
type BizTreeNode = SimpleTreeType & {
  type: "module" | "business" | "perm";
  system?: boolean;
  enable?: boolean;
  children?: BizTreeNode[];
};

const bizUserTableRef = ref<ProTableInstance>();
// 业务权限主体只有角色，无业务可查时先不渲染表格，防止无参请求报错
const loaded = ref(false);
// 全部/模块/业务三口径互斥传参：默认空=查全部业务（ProTable initParam 是 any，内部合并 pageable 后传给 request-api）
// 必须原地改字段而非整体替换对象：useTable 闭包捕获 setup 时的 initParam 引用，替换对象会导致查询参数丢失
const bizUserInitParam = reactive<Record<string, any>>({});
const bizTreeData = ref<BizTreeNode[]>([]);
// 默认高亮「全部」根节点（TreeFilter data 路径自动插入的 id="" 根）
const defaultBizId = ref("");
// 业务/模块节点 id 集合：区分节点类型决定查询口径
const businessIds = ref(new Set<string>());
const moduleIds = ref(new Set<string>());

const bizUserColumns = reactive<ColumnProps<BizPermUserRow>[]>([
  { prop: "account", label: "账号", search: { el: "input" } },
  { prop: "name", label: "姓名", search: { el: "input" } },
  { prop: "permLabels", label: "命中权限", width: 180 },
  { prop: "operation", label: "操作", width: 120, fixed: "right" }
]);

// 前端拼装「模块 + 模块下业务」两层结构：模块平铺为一级（后端已按排序号/名称升序），业务作为子节点按排序号升序
const buildTree = async () => {
  const [moduleRes, bizRes] = await Promise.all([bizModuleApi().getModuleList(), bizModuleApi().getBusinessList({})]);
  const modules = moduleRes.data ?? [];
  const bizList = bizRes.data ?? [];
  const bizByModule = new Map<string, Business[]>();
  bizList.forEach(b => {
    businessIds.value.add(b.id);
    const list = bizByModule.get(b.moduleId) ?? [];
    list.push(b);
    bizByModule.set(b.moduleId, list);
  });
  bizByModule.forEach(list => list.sort((a, b) => a.sort - b.sort));
  bizTreeData.value = modules.map(m => {
    moduleIds.value.add(m.id);
    return {
      id: m.id,
      name: m.name,
      type: "module",
      system: m.system,
      children: (bizByModule.get(m.id) ?? []).map(b => ({
        id: b.id,
        name: b.name,
        type: "business" as const,
        enable: b.enable,
        // 第三层权限点节点：id 用业务ID::权限点复合值，避免与模块/业务 id 冲突；点选即按权限点精确反查人员
        children: BIZ_PERM_TYPES.map(perm => ({
          id: `${b.id}::${perm}`,
          name: BIZ_PERM_LABELS[perm],
          type: "perm" as const
        }))
      }))
    };
  });
};

// 「全部」根查全部业务；模块节点查该模块业务；权限点节点按 业务ID+权限点 反查；业务节点查单业务（口径互斥，原地改字段触发 ProTable deep watch）
const onBizChange = (val: string) => {
  bizUserTableRef.value!.pageable.pageNum = 1;
  delete bizUserInitParam.moduleId;
  delete bizUserInitParam.businessId;
  delete bizUserInitParam.permType;
  if (val !== "") {
    if (moduleIds.value.has(val)) {
      bizUserInitParam.moduleId = val;
    } else if (val.includes("::")) {
      const [businessId, permType] = val.split("::");
      bizUserInitParam.businessId = businessId;
      bizUserInitParam.permType = permType;
    } else {
      bizUserInitParam.businessId = val;
    }
  }
};

const showPermSource = (row: BizPermUserRow) => {
  ElMessageBox({
    title: "权限来源",
    message: () => {
      return (
        <>
          {row.allSource.length > 0
            ? row.allSource.map(item => {
                return (
                  <>
                    {formatPermSource(item)}
                    <el-divider style={{ "margin-top": "5px", "margin-bottom": "5px" }} />
                  </>
                );
              })
            : "无权限"}
        </>
      );
    }
  }).catch(() => {});
};
// 链路方向为 业务⇒角色⇒[岗位]⇒用户，按段前缀上色（与菜单→用户口径一致）
const formatPermSource = (msg: string) => {
  let list = msg.split(" ⇒ ");
  let result: any[] = [];
  for (let i = 0; i < list.length; i++) {
    let item = list[i];
    let type = "info";
    if (item.startsWith("业务")) {
      type = "danger";
    } else if (item.startsWith("部门")) {
      type = "success";
    } else if (item.startsWith("角色") || item.startsWith("通用角色")) {
      type = "warning";
    } else if (item.startsWith("岗位") || item.startsWith("主岗位")) {
      type = "primary";
    } else if (item.startsWith("用户")) {
      type = "danger";
    }
    result.push(
      <el-tag
        type={type}
        style={{
          "margin-bottom": "5px",
          "text-wrap-mode": "wrap",
          height: "auto",
          padding: "5px 9px 5px 9px"
        }}
      >
        {item}
      </el-tag>
    );
    if (i !== list.length - 1) {
      result.push(<> ⇒ </>);
    }
  }
  return result;
};

onMounted(async () => {
  await buildTree();
  loaded.value = true;
});
</script>
<style lang="scss" scoped>
.bizTreeNode {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  &.biz-disabled {
    color: var(--el-text-color-disabled);
    .bizTreeIcon {
      color: var(--el-text-color-disabled);
    }
  }
}
.bizTreeIcon {
  flex-shrink: 0;
  font-size: 14px;
  // 模块蓝色/业务绿色，颜色维度强化区分；停用业务在 .biz-disabled 中统一置灰
  &.icon-module {
    color: var(--el-color-primary);
  }
  &.icon-business {
    color: var(--el-color-success);
  }
  &.icon-perm {
    color: var(--el-color-warning);
  }
}
// 选中节点背景为主色，图标跟随选中态改白色（同 label），否则蓝底上蓝/绿/橙图标看不清
:deep(.el-tree-node.is-current > .el-tree-node__content) {
  .bizTreeIcon.icon-module,
  .bizTreeIcon.icon-business,
  .bizTreeIcon.icon-perm {
    color: white;
  }
}
</style>
