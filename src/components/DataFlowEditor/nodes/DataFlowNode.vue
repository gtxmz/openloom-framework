<template>
  <div class="df-node" :class="[{ 'is-selected': selected, 'is-dimmed': dimmed }, `is-${display.group}`, statusClass]">
    <span class="df-node__box">
      <Icon :icon="display.icon" width="44" height="44" />
      <span class="df-node__badges">
        <span v-if="rowsBadge !== null" class="df-node__badge" :title="`输出 ${rowsBadge} 行`">{{ rowsBadge }}</span>
        <span v-if="memResident" class="df-node__mem">内存</span>
      </span>
    </span>
    <span class="df-node__name" :title="nodeName">
      <el-tooltip
        v-if="invalid"
        :content="invalidReason || '该节点配置不完整'"
        placement="top"
        popper-class="df-node-warn-tip"
      >
        <Icon class="df-node__warn" icon="ep:warning-filled" width="12" height="12" />
      </el-tooltip>
      <span class="df-node__label">{{ nodeName }}</span>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { Icon } from "@iconify/vue/offline";
import { getDataFlowNodeDisplay } from "./nodeDisplay";
import { parseDataFlowRenderType } from "../extension/register";

/**
 * 数据流节点：上部圆角正方形图标块，下方一行名称。
 *
 * 展示名称取画布节点文本，图标与分组色由渲染键对应的展示登记表决定；
 * 试运行后宿主把结果状态写入 properties._status，图标块边框据此着色。
 *
 * 节点组件拿到的 node 是 LogicFlow 模型实例（非 Vue 响应式），
 * updateText / setProperties 不会触发重渲染，因此名称与运行状态通过画布事件中心同步。
 */
const props = defineProps<{
  /** LogicFlow VueNode 注册库注入的节点数据（模型实例） */
  node?: any;
  /** LogicFlow 图模型（注册库注入） */
  graph?: any;
}>();

const renderType = computed(() => parseDataFlowRenderType(props.node?.type) ?? "");
const display = computed(() => getDataFlowNodeDisplay(renderType.value));
/** 是否内存型节点（右上角展示「内存」标签） */
const memResident = computed(() => display.value.memResident === true);

/** 节点名称（属性面板改名后经 df:node-text-change 事件刷新） */
const nodeName = ref("");
/** 试运行输出行数（undefined/null 不显示角标） */
const rowsBadge = ref<number | null>(null);
/** 试运行状态（驱动边框着色） */
const status = ref("");
/** 是否为当前选中节点（宿主经画布事件中心广播，选中框绘制在图标块外侧） */
const selected = ref(false);
/** 是否为未配置节点（必填项缺失/配置非法，宿主广播），名称前显示感叹号 */
const invalid = ref(false);
/** 未配置原因（宿主随广播下发，感叹号悬浮展示） */
const invalidReason = ref("");
/** 是否有备注节点正在悬停（其余节点半透明，突出备注） */
const hoverDimmed = ref(false);
/** 是否选中了备注节点（其余节点半透明，突出备注） */
const selectDimmed = ref(false);
const dimmed = computed(() => hoverDimmed.value || selectDimmed.value);

const refresh = () => {
  nodeName.value = props.node?.text?.value || display.value.label;
  const runStatus = props.node?.properties?._status;
  rowsBadge.value = runStatus?.rowsOut ?? null;
  status.value = runStatus?.status ?? "";
};

const statusClass = computed(() => (status.value ? `is-status-${status.value}` : ""));

/** 属性回写（含试运行状态）：仅自身节点的变化才刷新 */
const handlePropertiesChange = (event?: { id?: string }) => {
  if (event?.id && props.node?.id && event.id !== props.node.id) return;
  refresh();
};

/** 属性面板改名：画布 updateText 不会触发重渲染，由宿主广播本事件 */
const handleTextChange = (event?: { id?: string }) => {
  if (event?.id && props.node?.id && event.id !== props.node.id) return;
  refresh();
};

/** 选中变化：宿主广播当前选中节点 id 与是否装饰节点，null 表示取消选中 */
const handleSelectChange = (event?: { id?: string | null; decorative?: boolean }) => {
  selected.value = Boolean(event?.id && event.id === props.node?.id);
  selectDimmed.value = Boolean(event?.id && event.decorative && event.id !== props.node?.id);
};

/** 未配置节点清单变化：自身在清单内时显示感叹号与原因 */
const handleInvalidChange = (event?: { ids?: string[]; reasons?: Record<string, string> }) => {
  invalid.value = Boolean(props.node?.id && event?.ids?.includes(props.node.id));
  invalidReason.value = (props.node?.id && event?.reasons?.[props.node.id]) || "";
};

/** 备注节点悬停：其余节点半透明（备注组件广播，悬停自身不变暗） */
const handleNoteHover = (event?: { id?: string; hovering?: boolean }) => {
  hoverDimmed.value = Boolean(event?.hovering && event.id !== props.node?.id);
};

onMounted(() => {
  refresh();
  // 挂载时机可能晚于宿主广播（如拖入即选中），从画布当前状态补齐初始选中/未配置标记
  const graph: any = props.graph;
  const selectedIds: string[] = (graph?.getSelectElements?.()?.nodes ?? []).map((item: any) => item.id);
  selected.value = Boolean(props.node?.id && (selectedIds.includes(props.node.id) || graph?.__dfSelectedId === props.node.id));
  // 挂载晚于宿主广播（如拖入即选中备注）时，从画布模型补齐选中备注的变暗状态
  selectDimmed.value = Boolean(
    graph?.__dfSelectedDecorative && graph?.__dfSelectedId && graph.__dfSelectedId !== props.node?.id
  );
  invalid.value = Boolean(props.node?.id && graph?.__dfInvalidIds?.includes(props.node.id));
  invalidReason.value = (props.node?.id && graph?.__dfInvalidReasons?.[props.node.id]) || "";
  props.graph?.eventCenter?.on("node:properties-change", handlePropertiesChange);
  props.graph?.eventCenter?.on("df:node-text-change", handleTextChange);
  props.graph?.eventCenter?.on("df:node-select", handleSelectChange);
  props.graph?.eventCenter?.on("df:node-invalid", handleInvalidChange);
  props.graph?.eventCenter?.on("df:note-hover", handleNoteHover);
});

onBeforeUnmount(() => {
  props.graph?.eventCenter?.off("node:properties-change", handlePropertiesChange);
  props.graph?.eventCenter?.off("df:node-text-change", handleTextChange);
  props.graph?.eventCenter?.off("df:node-select", handleSelectChange);
  props.graph?.eventCenter?.off("df:node-invalid", handleInvalidChange);
  props.graph?.eventCenter?.off("df:note-hover", handleNoteHover);
});
</script>

<style scoped lang="scss">
.df-node {
  --df-group-color: #2c5ebb;
  --df-group-bg: #e8f0fd;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  height: 100%;
  padding-top: 6px;
  overflow: hidden;
  line-height: 1.25;
  box-sizing: border-box;
  transition: opacity 0.15s ease;

  &.is-dimmed {
    opacity: 0.3;
  }

  .df-node__box {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 64px;
    color: #2c5ebb;
    background: #fff;
    border: 1px solid var(--el-border-color-lighter, #e4e7ed);
    border-radius: 14px;
    box-sizing: border-box;
    box-shadow:
      0 1px 2px rgb(31 45 61 / 6%),
      0 4px 10px rgb(31 45 61 / 8%);
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease,
      box-shadow 0.15s ease;
  }

  .df-node__badges {
    position: absolute;
    top: -6px;
    right: -6px;
    display: flex;
    flex-direction: row-reverse;
    gap: 3px;
    align-items: center;
  }

  .df-node__badge {
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    overflow: hidden;
    font-size: 10px;
    line-height: 16px;
    color: #fff;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
    background: var(--el-color-primary, #2c5ebb);
    border-radius: 8px;
    box-sizing: border-box;
  }

  .df-node__mem {
    height: 16px;
    padding: 0 4px;
    font-size: 10px;
    line-height: 14px;
    color: var(--el-color-warning-dark-2, #b88230);
    white-space: nowrap;
    background: var(--el-color-warning-light-9, #fdf6ec);
    border: 1px solid var(--el-color-warning-light-7, #faecd8);
    border-radius: 8px;
    box-sizing: border-box;
  }

  .df-node__name {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2px;
    width: 100%;
    margin-top: 5px;
    overflow: hidden;
    font-size: 12px;
    color: var(--el-text-color-primary, #303133);
    line-height: 1.25;
    white-space: nowrap;
  }

  .df-node__warn {
    flex: none;
    color: var(--el-color-warning, #e6a23c);
    cursor: help;
  }

  .df-node__label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &:hover .df-node__box {
    border-color: var(--el-color-primary-light-5, #a0cfff);
    box-shadow:
      0 2px 5px rgb(31 45 61 / 8%),
      0 8px 18px rgb(44 94 187 / 16%);
  }

  &.is-read {
    --df-group-color: #2c5ebb;
    --df-group-bg: #e8f0fd;

    .df-node__box {
      color: #2c5ebb;
      background: #fff;
    }
  }

  &.is-process {
    --df-group-color: #7764ed;
    --df-group-bg: #f0ecfe;

    .df-node__box {
      color: #7764ed;
      background: #fff;
    }
  }

  &.is-script {
    --df-group-color: #475569;
    --df-group-bg: #eef1f5;

    .df-node__box {
      color: #475569;
      background: #fff;
    }
  }

  &.is-flow {
    --df-group-color: #b3457a;
    --df-group-bg: #fbeaf1;

    .df-node__box {
      color: #b3457a;
      background: #fff;
    }
  }

  &.is-write {
    --df-group-color: #529b2e;
    --df-group-bg: #edf8e9;

    .df-node__box {
      color: #529b2e;
      background: #fff;
    }
  }

  &.is-var {
    --df-group-color: #529b2e;
    --df-group-bg: #edf8e9;

    .df-node__box {
      color: #529b2e;
      background: #fff;
    }
  }

  &.is-output {
    --df-group-color: #529b2e;
    --df-group-bg: #edf8e9;

    .df-node__box {
      color: #529b2e;
      background: #fff;
    }
  }

  &.is-other {
    --df-group-color: #b8860b;
    --df-group-bg: #fdf9be;

    .df-node__box {
      color: #b8860b;
      background: #fff;
    }
  }

  /* 选中：图标块恢复所属分类浅底、分类色描边（图标本体与下方名称文字颜色均不变） */
  &.is-selected .df-node__box {
    border-color: var(--df-group-color);
    background: var(--df-group-bg);
    box-shadow:
      0 0 0 1px var(--df-group-color) inset,
      0 4px 12px rgb(31 45 61 / 14%);
  }

  &.is-status-running .df-node__box {
    border-color: var(--el-color-primary, #2c5ebb);
    box-shadow: 0 0 0 3px rgb(44 94 187 / 12%);
  }

  &.is-status-success .df-node__box {
    border-color: var(--el-color-success, #67c23a);
    box-shadow: 0 0 0 3px rgb(103 194 58 / 14%);
  }

  &.is-status-failed .df-node__box {
    border-color: var(--el-color-danger, #f56c6c);
    box-shadow: 0 0 0 3px rgb(245 108 108 / 14%);
  }

  &.is-status-skipped .df-node__box {
    border-color: var(--el-color-warning, #e6a23c);
    box-shadow: 0 0 0 3px rgb(230 162 60 / 14%);
  }
}
</style>

<style lang="scss">
.df-node-warn-tip.el-popper {
  max-width: 280px;
  line-height: 1.6;
  white-space: normal;
}
</style>
