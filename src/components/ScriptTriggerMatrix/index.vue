<template>
  <div class="script-trigger-matrix">
    <table>
      <thead>
        <tr>
          <th class="col-scene">场景</th>
          <th>
            <div>提交前</div>
            <div class="evt">beforeSubmit</div>
          </th>
          <th>
            <div>任务节点</div>
            <div class="evt">taskNode</div>
          </th>
          <th>
            <div>保存后</div>
            <div class="evt">afterSave</div>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.scene">
          <td class="col-scene">{{ row.scene }}</td>
          <td>
            <div class="mark" :class="row.before ? 'yes' : 'no'">{{ row.before ? "✓ 触发" : "✗ 不触发" }}</div>
            <div v-if="row.beforeTip" class="cell-tip">{{ row.beforeTip }}</div>
          </td>
          <td>
            <div class="mark" :class="taskMark(row).cls">{{ taskMark(row).text }}</div>
            <div v-if="row.taskTip" class="cell-tip">{{ row.taskTip }}</div>
          </td>
          <td>
            <div class="mark" :class="row.after ? 'yes' : 'no'">{{ row.after ? "✓ 触发" : "✗ 不触发" }}</div>
            <div v-if="row.afterTip" class="cell-tip">{{ row.afterTip }}</div>
          </td>
        </tr>
      </tbody>
    </table>
    <div class="matrix-note">任务节点的数据回存是引擎内部写入，不触发 beforeSubmit/afterSave（防脚本写库 → 钩子 → 再写循环）；taskNode 仅在流程推进至任务节点时触发。</div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: "ScriptTriggerMatrix" });

type MarkState = boolean | "via";

interface MatrixRow {
  scene: string;
  before: boolean;
  beforeTip?: string;
  task: MarkState;
  taskTip?: string;
  after: boolean;
  afterTip?: string;
}

const rows: MatrixRow[] = [
  {
    scene: "发起新增提交",
    before: true,
    beforeTip: "insert 前触发，data 可补全随新增落库",
    task: "via",
    taskTip: "流程推进途经任务节点时触发",
    after: true,
    afterTip: "新增落库后触发；发起流程时携带实例ID"
  },
  {
    scene: "退回重提交",
    before: true,
    beforeTip: "表单回存前触发，补全值经节点白名单过滤（白名单外的键被丢弃）",
    task: "via",
    taskTip: "流程推进途经任务节点时触发",
    after: true,
    afterTip: "实际写库后触发"
  },
  {
    scene: "办理批准",
    before: false,
    beforeTip: "",
    task: "via",
    taskTip: "批准后流程推进途经任务节点时触发",
    after: true,
    afterTip: "实际写库后触发"
  },
  {
    scene: "保存",
    before: false,
    beforeTip: "",
    task: false,
    taskTip: "保存不推进流程",
    after: true,
    afterTip: "实际写库后触发"
  },
  {
    scene: "流程推进至任务节点",
    before: false,
    beforeTip: "",
    task: true,
    taskTip: "执行节点上勾选的本事件脚本；data 可写随回存生效",
    after: false,
    afterTip: "引擎内部写库不触发"
  }
];

/** 任务节点列的格内标记：true=触发 / false=不触发 / via=该场景推进途经任务节点即触发 */
const taskMark = (row: MatrixRow): { cls: string; text: string } => {
  if (row.task === "via") {
    return { cls: "via", text: "途经即触发" };
  }
  return row.task ? { cls: "yes", text: "✓ 触发" } : { cls: "no", text: "✗ 不触发" };
};
</script>

<style scoped lang="scss">
.script-trigger-matrix {
  font-size: 12px;
  line-height: 1.5;
  text-align: left;

  table {
    width: 100%;
    border-collapse: collapse;

    th,
    td {
      padding: 4px 6px;
      border: 1px solid var(--el-border-color-lighter);
      vertical-align: top;
    }

    th {
      font-weight: 600;
      text-align: center;
      background: var(--el-fill-color-light);
      white-space: nowrap;

      .evt {
        font-weight: 400;
        font-family: Consolas, Monaco, "Courier New", monospace;
        font-size: 11px;
        color: var(--el-text-color-secondary);
      }
    }

    .col-scene {
      white-space: nowrap;
      font-weight: 500;
    }
  }

  .mark {
    white-space: nowrap;

    &.yes {
      color: var(--el-color-success);
    }

    &.via {
      color: var(--el-color-primary);
    }

    &.no {
      color: var(--el-text-color-placeholder);
    }
  }

  .cell-tip {
    margin-top: 2px;
    color: var(--el-text-color-secondary);
    min-width: 110px;
  }

  .matrix-note {
    margin-top: 6px;
    color: var(--el-text-color-secondary);
  }
}
</style>
