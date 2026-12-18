<template>
  <el-drawer
    v-model="visible"
    class="mcp-key-drawer"
    destroy-on-close
    size="78%"
    title="MCP 密钥管理"
    :close-on-click-modal="false"
    @closed="onClosed"
  >
    <div class="key-panel">
      <ProTable ref="proTableRef" :columns="columns" :request-api="loadKeys" :tool-button="['refresh']">
        <template #tableHeader>
          <el-button circle plain type="primary" @click="openDialog()">
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </template>
        <template #empty>暂无密钥</template>
        <template #operation="scope">
          <el-button class="minBtn" icon="Edit" link type="primary" @click="openDialog(scope.row)" />
          <el-popconfirm
            :hide-after="0"
            :title="`确定删除密钥[${scope.row.name}]？删除后使用该密钥的客户端立即无法访问`"
            width="300"
            @confirm="deleteKey(scope.row)"
          >
            <template #reference>
              <el-button :loading="deletingId === scope.row.id" class="minBtn" icon="Delete" link type="danger" />
            </template>
          </el-popconfirm>
        </template>
      </ProTable>
    </div>

    <!-- 新增 / 编辑密钥 -->
    <el-dialog
      v-model="dialogVisible"
      :title="form.id ? '编辑密钥' : '新增密钥'"
      width="760px"
      append-to-body
      destroy-on-close
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="名称" prop="name">
          <el-input v-model="form.name" maxlength="100" placeholder="如 Cursor-张三" />
        </el-form-item>
        <el-form-item label="归属账号" prop="userId">
          <SelectUser v-model="form.userId" :limit="1" placeholder="输入账号或姓名搜索" style="width: 100%" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="过期时间">
              <el-date-picker
                v-model="form.overdueTime"
                placeholder="留空=长期有效"
                style="width: 100%"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="启用">
              <el-switch v-model="form.enable" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="允许IP">
          <div class="ip-tags">
            <el-tag v-for="(ip, index) in form.allowedIpList" :key="uid(ip, index)" closable @close="removeIp(index)">
              {{ ip }}
            </el-tag>
            <IpAddressInput v-if="ipInputVisible" v-model="ipInputValue" clearable style="width: 180px; height: 32px" @blur="addIp()" />
            <el-button v-else @click="ipInputVisible = true">+ 添加IP</el-button>
          </div>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" :rows="2" maxlength="255" placeholder="如：张三的 Cursor 客户端" type="textarea" />
        </el-form-item>
        <el-form-item label="授权工具" prop="toolIds">
          <div class="grant-box">
            <el-tree
              v-if="treeNodes.length"
              ref="treeRef"
              :data="treeNodes"
              :props="treeProps"
              default-expand-all
              node-key="key"
              show-checkbox
              @check="refreshSummary"
            />
            <div v-else class="grant-empty">尚未创建 MCP 服务或工具，请先在服务列表中挂载工具</div>
            <div class="grant-summary">
              <span>已选 {{ summary.servers }} 个服务 / {{ summary.tools }} 个工具</span>
              <span class="sub-text">未发布的接口不可授权；勾选服务即选中其全部工具</span>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="onSave()">确定</el-button>
      </template>
    </el-dialog>

    <!-- 密钥明文（仅展示一次） -->
    <el-dialog v-model="plainVisible" append-to-body title="密钥创建成功" width="560px" :close-on-click-modal="false">
      <el-alert :closable="false" show-icon style="margin-bottom: 10px" type="warning">
        密钥明文仅在此处展示一次，关闭后无法再次获取，请立即复制并妥善保存
      </el-alert>
      <div class="plain-key">
        <span class="plain-key-text">{{ plainKey }}</span>
        <el-button icon="CopyDocument" type="primary" @click="copyText(plainKey)">复制</el-button>
      </div>
      <template #footer>
        <el-button type="primary" @click="plainVisible = false">我已保存</el-button>
      </template>
    </el-dialog>
  </el-drawer>
</template>

<script lang="tsx" setup>
import { nextTick, reactive, ref } from "vue";
import { ElMessage, ElTree, FormInstance, FormRules } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import SelectUser from "@/components/SelectUser/index.vue";
import IpAddressInput from "@/components/IpAddressInput/index.vue";
import { mcpKeyApi } from "@/api/modules/system/mcpKey";
import {Icon} from "@iconify/vue/offline";

const visible = ref(false);
const proTableRef = ref<ProTableInstance>();
const togglingId = ref<string>();
const deletingId = ref<string>();

const loadKeys = (params: McpKeyQueryParams) => mcpKeyApi().getList(params);

const renderScope = (row: McpKey) => {
  const count = `${row.serverCount ?? 0} 个服务 · ${row.toolCount ?? 0} 个工具`;
  const grants = row.grants || [];
  if (!grants.length) {
    return <span>{count}</span>;
  }
  return (
    <el-tooltip content={grants.join("\n")} effect="dark" placement="top" popper-class="mcp-key-grant-tip">
      <span style={{ cursor: "help", borderBottom: "1px dashed var(--el-border-color)" }}>{count}</span>
    </el-tooltip>
  );
};

const subTextStyle = { fontSize: "12px", color: "var(--el-text-color-secondary)" };

const columns = reactive<ColumnProps<McpKey>[]>([
  {
    prop: "name",
    label: "密钥名称",
    minWidth: 140,
    search: { el: "input" }
  },
  {
    prop: "maskedKey",
    label: "密钥",
    minWidth: 170,
    render: scope => (
      <span style={{ fontFamily: "Consolas, Monaco, monospace", fontSize: "12px" }}>{scope.row.maskedKey || "****"}</span>
    )
  },
  {
    prop: "user",
    label: "归属账号",
    minWidth: 150,
    search: { el: "input" }
  },
  {
    prop: "toolCount",
    label: "授权范围",
    minWidth: 160,
    render: scope => renderScope(scope.row)
  },
  {
    prop: "enable",
    label: "状态",
    width: 90,
    enum: [
      { label: "启用", value: true },
      { label: "禁用", value: false }
    ],
    search: { el: "select" },
    render: scope => (
      <el-switch
        model-value={scope.row.enable !== false}
        loading={togglingId.value === scope.row.id}
        onChange={(val: boolean) => toggleKey(scope.row, val)}
      />
    )
  },
  {
    prop: "overdueTime",
    label: "过期时间",
    width: 170,
    render: scope => (scope.row.overdueTime ? <span>{scope.row.overdueTime}</span> : <span style={subTextStyle}>长期有效</span>)
  },
  {
    prop: "lastCallTime",
    label: "最近调用",
    width: 170,
    render: scope => (scope.row.lastCallTime ? <span>{scope.row.lastCallTime}</span> : <span style={subTextStyle}>--</span>)
  },
  {
    prop: "operation",
    label: "操作",
    width: 100,
    fixed: "right"
  }
]);

const emit = defineEmits<{
  changed: [];
}>();

// ==================== 抽屉 ====================
const open = () => {
  visible.value = true;
};

const onClosed = () => {
  // 密钥增删改会影响服务列表的密钥数，通知外层刷新
  emit("changed");
};

const toggleKey = async (row: McpKey, enable: boolean) => {
  togglingId.value = row.id;
  try {
    const detail = (await mcpKeyApi().getById(row.id!)).data;
    if (!detail) {
      return;
    }
    await mcpKeyApi().save({ ...toSaveParams(detail), enable });
    ElMessage.success(enable ? "已启用" : "已禁用");
    proTableRef.value?.getTableList();
  } finally {
    togglingId.value = undefined;
  }
};

const deleteKey = async (row: McpKey) => {
  deletingId.value = row.id;
  try {
    await mcpKeyApi().delete([row.id!]);
    ElMessage.success("删除成功");
    proTableRef.value?.getTableList();
  } finally {
    deletingId.value = undefined;
  }
};

// ==================== 新增 / 编辑 ====================
interface McpKeyGrantTreeNode {
  key: string;
  label: string;
  isTool: boolean;
  serverId: string;
  id?: string;
  disabled?: boolean;
  children?: McpKeyGrantTreeNode[];
}

const dialogVisible = ref(false);
const saving = ref(false);
const formRef = ref<FormInstance>();
const treeRef = ref<InstanceType<typeof ElTree>>();
const treeNodes = ref<McpKeyGrantTreeNode[]>([]);
const treeProps = { label: "label", children: "children", disabled: "disabled" };
const summary = reactive({ servers: 0, tools: 0 });

const emptyForm = (): McpKeySaveParams => ({
  name: "",
  userId: "",
  allowedIpList: [],
  overdueTime: undefined,
  enable: true,
  remark: "",
  toolIds: []
});
const form = ref<McpKeySaveParams>(emptyForm());

const rules: FormRules<McpKeySaveParams> = {
  name: [{ required: true, message: "请输入密钥名称", trigger: "blur" }],
  userId: [{ required: true, message: "请选择归属账号", trigger: "change" }],
  toolIds: [{ required: true, message: "请至少授权一个工具", trigger: "change" }]
};

/** 新建时不预填归属账号：控件本身选不到超级管理员，由用户显式选择 */
const loadGrantTree = async () => {
  const servers = (await mcpKeyApi().grantTree()).data || [];
  treeNodes.value = servers.map(server => ({
    key: `s:${server.serverId}`,
    label: `${server.name}（${server.serverKey}）`,
    isTool: false,
    serverId: server.serverId,
    disabled: !server.tools?.length,
    children: (server.tools || []).map(tool => ({
      key: tool.id,
      label: tool.published ? tool.externalName || tool.toolName : `${tool.externalName || tool.toolName}（未发布）`,
      isTool: true,
      serverId: server.serverId,
      id: tool.id,
      disabled: !tool.published
    }))
  }));
};

const openDialog = async (row?: McpKey) => {
  form.value = emptyForm();
  ipInputVisible.value = false;
  ipInputValue.value = "";
  summary.servers = 0;
  summary.tools = 0;
  await loadGrantTree();
  if (row?.id) {
    const detail = (await mcpKeyApi().getById(row.id)).data;
    if (detail) {
      form.value = {
        ...toSaveParams(detail),
        overdueTime: detail.overdueTime || undefined,
        remark: detail.remark || ""
      };
    }
  }
  dialogVisible.value = true;
  await nextTick();
  treeRef.value?.setCheckedKeys(form.value.toolIds);
  refreshSummary();
};

/** 转化为保存参数（列表行与详情共用） */
const toSaveParams = (key: McpKey): McpKeySaveParams => ({
  id: key.id,
  name: key.name,
  userId: key.userId || "",
  allowedIpList: key.allowedIpList ? [...key.allowedIpList] : [],
  overdueTime: key.overdueTime || undefined,
  enable: key.enable !== false,
  remark: key.remark || "",
  toolIds: key.toolIds ? [...key.toolIds] : []
});

const checkedToolNodes = () => ((treeRef.value?.getCheckedNodes(true) || []) as McpKeyGrantTreeNode[]).filter(node => node.isTool);

const refreshSummary = () => {
  const nodes = checkedToolNodes();
  summary.tools = nodes.length;
  summary.servers = new Set(nodes.map(node => node.serverId)).size;
  // 与表单校验共用同一份已选清单
  form.value.toolIds = nodes.map(node => node.id!).filter(Boolean);
};

const onSave = async () => {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) {
    return;
  }
  const toolIds = checkedToolNodes()
    .map(node => node.id!)
    .filter(Boolean);
  if (!toolIds.length) {
    ElMessage.error("请至少授权一个工具");
    return;
  }
  saving.value = true;
  try {
    const res = await mcpKeyApi().save({
      ...form.value,
      name: form.value.name.trim(),
      overdueTime: form.value.overdueTime || undefined,
      toolIds
    });
    dialogVisible.value = false;
    plainKey.value = res.data?.accessKey || "";
    plainVisible.value = plainKey.value !== "";
    ElMessage.success("保存成功");
    proTableRef.value?.getTableList();
  } finally {
    saving.value = false;
  }
};

// ==================== IP 白名单 ====================
const ipInputVisible = ref(false);
const ipInputValue = ref("");

const uid = (ip: string, index: number) => `${ip}-${index}`;

const isValidIp = (ip: string): boolean => {
  const parts = ip.split(".");
  return parts.length === 4 && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255);
};

const addIp = () => {
  const ip = ipInputValue.value.trim();
  if (!ip) {
    ipInputVisible.value = false;
    return;
  }
  if (!isValidIp(ip)) {
    ElMessage.error("IP 地址格式不正确");
    return;
  }
  const list = form.value.allowedIpList || (form.value.allowedIpList = []);
  if (list.includes(ip)) {
    ipInputVisible.value = false;
    ipInputValue.value = "";
    return;
  }
  if (list.length >= 10) {
    ElMessage.warning("最多添加 10 个允许 IP");
    return;
  }
  list.push(ip);
  ipInputVisible.value = false;
  ipInputValue.value = "";
};

const removeIp = (index: number) => {
  form.value.allowedIpList?.splice(index, 1);
};

// ==================== 明文 ====================
const plainVisible = ref(false);
const plainKey = ref("");

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success("已复制");
  } catch (_) {
    ElMessage.warning("复制失败，请手动选择复制");
  }
};

defineExpose({ open });
</script>

<style lang="scss" scoped>
.key-panel {
  height: 100%;
  display: flex;
  flex-direction: column;

  :deep(.el-table) {
    .el-table__empty-block {
      position: static;
    }
  }
}

.mono-text {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
}

.sub-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.grant-count {
  cursor: help;
  border-bottom: 1px dashed var(--el-border-color);
}

.ip-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.grant-box {
  width: 100%;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  padding: 6px 8px;
  max-height: 300px;
  overflow: auto;

  :deep(.el-tree) {
    background: transparent;
  }
}

.grant-empty {
  padding: 12px 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.grant-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--el-border-color-lighter);
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.plain-key {
  display: flex;
  align-items: center;
  gap: 10px;

  .plain-key-text {
    flex: 1;
    padding: 8px 10px;
    border: 1px dashed var(--el-color-warning);
    border-radius: 5px;
    background: var(--el-color-warning-light-9);
    font-family: Consolas, Monaco, monospace;
    font-size: 13px;
    word-break: break-all;
  }
}
</style>

<style lang="scss">
.mcp-key-grant-tip {
  white-space: pre-line;
  max-width: 340px;
  line-height: 20px;
}
</style>