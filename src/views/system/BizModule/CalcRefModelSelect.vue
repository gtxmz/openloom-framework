<template>
  <div class="calc-ref-model-select">
    <el-tree-select
      :key="treeKey"
      :model-value="modelValue || undefined"
      :data="data"
      :loading="loading"
      :disabled="disabled"
      :cache-data="cacheData"
      :props="treeProps"
      node-key="value"
      filterable
      clearable
      :filter-node-method="filterNode"
      :default-expanded-keys="expandedKeys"
      placeholder="请选择引用数据模型"
      style="width: 100%"
      @update:model-value="onUpdateValue"
      @change="onChange"
    >
      <template #default="{ data }">
        <span class="calc-ref-node">
          <span class="calc-ref-node__label">{{ data.label }}</span>
          <el-tag class="calc-ref-node__tag" size="small" effect="plain" :type="nodeTagType(data.nodeType)">
            {{ nodeTagText(data.nodeType) }}
          </el-tag>
        </span>
      </template>
      <template #empty>
        <div class="calc-ref-model-empty">{{ loading ? "数据模型加载中…" : "暂无可用数据模型" }}</div>
      </template>
    </el-tree-select>
    <div v-if="originalMissing" class="calc-ref-model-missing">原引用模型已不存在，请重新选择</div>
  </div>
</template>

<script lang="ts">
/** 引用模型树节点：模块/业务为不可选分组，模型为可选叶子 */
export interface CalcRefModelNode {
  /** 节点值：模块 m:{id} / 业务 b:{id} / 模型为模型ID */
  value: string;
  /** 节点类型：module 模块 / business 业务 / model 模型（仅用于节点标签区分） */
  nodeType: "module" | "business" | "model";
  /** 展示名：模块/业务为名称；模型为「模型名称（业务名称）」 */
  label: string;
  /** 分组节点不可选（可展开） */
  disabled?: boolean;
  /** 关键字检索文本（模块名/业务名/模型名/模型编码，小写拼接） */
  searchText: string;
  /** 子节点 */
  children?: CalcRefModelNode[];
}
</script>

<script lang="ts" setup>
import { computed, ref, watch } from "vue";

defineOptions({name: "CalcRefModelSelect"});

const props = defineProps<{
  /** 树数据：模块 → 业务 → 模型 */
  data: CalcRefModelNode[];
  /** 选中的模型ID */
  modelValue?: string;
  /** 数据加载中 */
  loading?: boolean;
  /** 是否禁用 */
  disabled?: boolean;
}>();

const emits = defineEmits<{
  (e: "update:modelValue", value: string): void;
  (e: "change", value: string): void;
}>();

const treeProps = { label: "label", children: "children", disabled: "disabled" };

/**
 * 内层树只在挂载时读取 default-expanded-keys，而树数据是异步拉取的：
 * 数据就绪后重建一次，让编辑回显的祖先节点展开生效。
 */
const treeKey = ref(0);
watch(
    () => props.data,
    () => treeKey.value++
);

/** 在树里按模型ID找节点（模块/业务分组节点不参与） */
const findModelNode = (value: string): CalcRefModelNode | undefined => {
  for (const moduleNode of props.data) {
    for (const businessNode of moduleNode.children ?? []) {
      const hit = (businessNode.children ?? []).find(node => node.value === value);
      if (hit) return hit;
    }
  }
  return undefined;
};

/** 原值不在树中（模型已删除）：保留原值并提示重选（树为空多为拉取失败，此时不误报） */
const originalMissing = computed(
    () => !!props.modelValue && !props.loading && props.data.length > 0 && !findModelNode(props.modelValue)
);

/** 原值不在树中时补一个展示项，避免输入框直接显示模型ID */
const cacheData = computed(() =>
    originalMissing.value
        ? [{ value: props.modelValue ?? "", currentLabel: "原引用模型（已不存在）", isDisabled: true }]
        : []
);

/** 展开选中模型的祖先（模块 + 业务） */
const expandedKeys = computed(() => {
  const keys: string[] = [];
  if (!props.modelValue) return keys;
  for (const moduleNode of props.data) {
    for (const businessNode of moduleNode.children ?? []) {
      if ((businessNode.children ?? []).some(node => node.value === props.modelValue)) {
        keys.push(moduleNode.value, businessNode.value);
        return keys;
      }
    }
  }
  return keys;
});

/** 节点类型标签配色：模块灰、业务橙、模型主色 */
const nodeTagType = (nodeType?: string) => {
  if (nodeType === "module") return "info" as const;
  if (nodeType === "business") return "warning" as const;
  return "primary" as const;
};

/** 节点类型标签文案 */
const nodeTagText = (nodeType?: string) =>
    nodeType === "module" ? "模块" : nodeType === "business" ? "业务" : "模型";

/** 关键字过滤：命中 searchText 的模型节点及其祖先保持可见（由树自动展开可见分支） */
const filterNode = (value: string, nodeData: {searchText?: string}) => {
  const keyword = value.trim().toLowerCase();
  return !keyword || (nodeData.searchText ?? "").includes(keyword);
};

const onUpdateValue = (value: unknown) => emits("update:modelValue", typeof value === "string" ? value : "");
const onChange = (value: unknown) => emits("change", typeof value === "string" ? value : "");
</script>

<style scoped lang="scss">
.calc-ref-model-select {
  width: 100%;
}

/**
 * 结果框对选中内容是 inline-block + overflow: hidden：若这里用 inline-flex，节点会按基线对齐，
 * 标签底部下沉 1~2px 被裁掉下边框。改为块级 flex，并把行高锁到 small 标签同高（20px）保持居中对齐。
 */
.calc-ref-node {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
  line-height: 20px;
}

.calc-ref-node__tag {
  flex: none;
}

.calc-ref-node__label {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.calc-ref-model-empty {
  padding: 6px 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.calc-ref-model-missing {
  margin-top: 4px;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.4;
}
</style>
