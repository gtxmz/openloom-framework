import { computed, onBeforeUnmount, onMounted, ref } from "vue";

/**
 * 备注节点选中/悬停变暗：选中或悬停某个备注节点时，其余节点（含其它备注）半透明。
 *
 * 状态由两条画布事件驱动：宿主广播 `wf:node-select`（当前选中节点是否为备注），
 * 备注节点自身广播 `wf:note-hover`（鼠标悬停在哪个备注上）。组件挂载晚于广播时
 * （如拖入即选中）从画布实例上补齐状态。
 *
 * @param props 节点组件 props（node 为节点模型，graph 为 LogicFlow 实例）
 * @returns dimmed 当前节点是否需要半透明
 */
export const useNoteDim = (props: { node?: any; graph?: any }) => {
  /** 选中了其它备注节点 */
  const selectDimmed = ref(false);
  /** 其它备注节点正在悬停 */
  const hoverDimmed = ref(false);

  const dimmed = computed(() => selectDimmed.value || hoverDimmed.value);

  const handleSelectChange = (event?: { id?: string | null; annotation?: boolean }) => {
    selectDimmed.value = Boolean(event?.annotation && event.id && event.id !== props.node?.id);
  };

  const handleNoteHover = (event?: { id?: string; hovering?: boolean }) => {
    hoverDimmed.value = Boolean(event?.hovering && event.id !== props.node?.id);
  };

  onMounted(() => {
    const graph: any = props.graph;
    selectDimmed.value = Boolean(
      graph?.__wfSelectedAnnotation && graph?.__wfSelectedId && graph.__wfSelectedId !== props.node?.id
    );
    graph?.eventCenter?.on("wf:node-select", handleSelectChange);
    graph?.eventCenter?.on("wf:note-hover", handleNoteHover);
  });

  onBeforeUnmount(() => {
    const graph: any = props.graph;
    graph?.eventCenter?.off("wf:node-select", handleSelectChange);
    graph?.eventCenter?.off("wf:note-hover", handleNoteHover);
  });

  return { dimmed };
};
