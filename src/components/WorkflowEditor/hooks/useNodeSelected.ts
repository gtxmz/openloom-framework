import { onBeforeUnmount, onMounted, ref } from "vue";

/**
 * 节点选中态：供节点组件渲染选中样式。
 *
 * 状态来自节点模型广播的 `wf:node-selected`（模型 setSelected 时发出，覆盖点击、框选、
 * 程序选中与取消全部路径）；组件挂载晚于广播时从模型补齐。
 *
 * @param props 节点组件 props（node 为节点模型，graph 为 LogicFlow 实例）
 * @returns selected 当前节点是否被选中
 */
export const useNodeSelected = (props: { node?: any; graph?: any }) => {
  const selected = ref(false);

  const handleSelected = (event?: { id?: string; selected?: boolean }) => {
    if (event?.id && props.node?.id && event.id !== props.node.id) return;
    selected.value = Boolean(event?.selected);
  };

  onMounted(() => {
    selected.value = Boolean(props.node?.isSelected);
    props.graph?.eventCenter?.on("wf:node-selected", handleSelected);
  });

  onBeforeUnmount(() => {
    props.graph?.eventCenter?.off("wf:node-selected", handleSelected);
  });

  return { selected };
};
