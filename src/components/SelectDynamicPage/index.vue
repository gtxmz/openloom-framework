<template>
  <el-tree-select
    ref="treeSelectRef"
    v-model="modelValue"
    v-loading="loading"
    :data="filteredTreeData"
    :default-expanded-keys="expandedKeys"
    :multiple="multiple"
    :filterable="true"
    :clearable="true"
    :check-strictly="true"
    :collapse-tags="true"
    :collapse-tags-tooltip="true"
    :max-collapse-tags="maxCollapseTags"
    :disabled="disabled"
    :placeholder="placeholder"
    :multiple-limit="multipleLimit"
    :render-after-expand="true"
    popper-class="dp-tree-select-popper"
    @visible-change="onVisibleChange"
    node-key="id"
    :props="{
      label: 'name',
      children: 'children',
      disabled: (data: TreeNodeData, node: Node) =>
        !(data.enable && (dir ? data.isDir : !data.isDir && platform.includes(data.platform)))
    }"
  >
    <template #default="{ data }">
      <span class="dp-tree-label">
        <span class="dp-tree-label__name">{{ data.name }}</span>
        <el-tag
          v-if="!data.isDir && data.platform"
          :type="platformTagType(data.platform)"
          size="small"
          class="dp-tree-label__tag"
        >
          {{ platformLabel(data.platform) }}
        </el-tag>
        <el-icon v-if="isSelected(data.id)" class="dp-tree-label__check">
          <Check />
        </el-icon>
      </span>
    </template>
  </el-tree-select>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { dyPageApi } from "@/api/modules/system/dyPage";
import Node from "element-plus/es/components/tree/src/model/node";
import { TreeNodeData } from "element-plus/es/components/tree/src/tree.type";
import { ElTree } from "element-plus";
import { Check } from "@element-plus/icons-vue";
import { type DesignerPlatform } from "@/components/designer/types";

const modelValue = defineModel<string | string[]>({ default: "" });
const {
  multiple = false,
  multipleLimit = 0,
  placeholder = "请选择动态页面",
  disabled = false,
  maxCollapseTags = 1,
  dir = false,
  excludeId = "",
  platform = ["pc", "mobile", "all"]
} = defineProps<{
  /** 是否多选 */
  multiple?: boolean;
  /** 多选时最大可选数量，0表示不限制 */
  multipleLimit?: number;
  /** 占位提示 */
  placeholder?: string;
  /** 是否禁用 */
  disabled?: boolean;
  /** 最大折叠标签数 */
  maxCollapseTags?: number;
  /** 是否只选择文件夹 */
  dir?: boolean;
  /** 需要排除的节点ID（编辑时排除自身及其子节点） */
  excludeId?: string;
  platform?: DesignerPlatform[];
}>();
const loading = ref(false);
const treeData = ref<DynamicPage[]>([]);
const treeSelectRef = ref();
/** 受控的展开节点 key 集合（绑定 default-expanded-keys，仅在下拉展开时追加，不回收已有展开状态） */
const expandedKeys = ref<string[]>([]);

/** 递归过滤排除指定节点及其所有子节点 */
function filterExcludeId(nodes: DynamicPage[], id: string): DynamicPage[] {
  if (!id) return nodes;
  return nodes
    .filter(node => node.id !== id)
    .map(node => ({
      ...node,
      children: node.children ? filterExcludeId(node.children, id) : undefined
    }));
}

/** 平台 → el-tag 颜色映射 */
function platformTagType(platform: DesignerPlatform): "primary" | "success" | "warning" {
  if (platform === "pc") return "primary";
  if (platform === "mobile") return "success";
  return "warning"; // all
}

/** 平台 → 展示文案映射 */
const platformLabels: Record<DesignerPlatform, string> = {
  pc: "PC端",
  mobile: "移动端",
  all: "双平台"
};

function platformLabel(platform: DesignerPlatform): string {
  return platformLabels[platform];
}

const filteredTreeData = computed(() => filterExcludeId(treeData.value, excludeId));

/** 判断节点 key 是否属于当前选中值（兼容单选字符串与多选数组） */
function isSelected(id: string): boolean {
  if (!modelValue.value || !id) return false;
  return Array.isArray(modelValue.value) ? modelValue.value.includes(id) : modelValue.value === id;
}

/** 加载动态页面树数据 */
async function fetchDyPageTree() {
  loading.value = true;
  try {
    const res = await dyPageApi().getTree({});
    treeData.value = res.data ?? [];
  } catch {
    treeData.value = [];
  } finally {
    loading.value = false;
  }
}

/**
 * 下拉展开时，若已有选中值，自动展开其所有父级节点并定位到该节点
 * 无选中值时不做任何处理，保持原有行为
 */
async function onVisibleChange(visible: boolean) {
  if (!visible) return;
  const keys = Array.isArray(modelValue.value) ? modelValue.value.filter(Boolean) : modelValue.value ? [modelValue.value] : [];
  if (!keys.length) return;
  const tree = treeSelectRef.value?.treeRef as InstanceType<typeof ElTree> | undefined;
  if (!tree) return;
  // 收集已选值节点的所有祖先节点 key，逐级展开
  for (const key of keys) {
    let node = tree.getNode(key);
    while (node?.parent && node.parent.level > 0) {
      const parentKey = node.parent.data?.id as string | undefined;
      if (parentKey && !expandedKeys.value.includes(parentKey)) expandedKeys.value.push(parentKey);
      node = node.parent;
    }
  }
  // 等待展开节点渲染完成后设置当前节点并滚动到可视区域
  await nextTick();
  const firstKey = keys[0];
  if (tree.getNode(firstKey)) {
    tree.setCurrentKey(firstKey);
    const container = document.querySelector(".dp-tree-select-popper .el-scrollbar__wrap");
    const currentEl = document.querySelector(".dp-tree-select-popper .el-tree-node.is-current");
    currentEl?.scrollIntoView({ block: "nearest" });
    if (!currentEl) container?.scrollTo({ top: 0 });
  }
}

onMounted(() => {
  fetchDyPageTree();
});
</script>
<style lang="scss" scoped>
.dp-tree-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;

  &__tag {
    flex-shrink: 0;
  }

  &__check {
    flex-shrink: 0;
    margin-left: auto;
    font-size: 14px;
    color: var(--el-color-primary);
  }
}
</style>
