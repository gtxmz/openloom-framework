<template>
  <div class="start-panel">
    <el-form :model="formData" label-width="80px" :disabled="disabled">
      <!-- 节点名称 -->
      <el-form-item label="节点名称">
        <el-input v-model="formData.name" placeholder="请输入节点名称" @change="handleNameChange" />
      </el-form-item>

      <!-- 删除权限（发起人自助删除草稿/退回待办；修改发布不升版本即对在途实例生效） -->
      <el-form-item label="删除权限">
        <el-radio-group v-model="formData.deletePolicy" class="delete-policy-group">
          <el-radio value="always">任何情况都可以</el-radio>
          <el-radio value="draftOnly">退回后不可以</el-radio>
          <el-radio value="never">任何情况都不可以</el-radio>
        </el-radio-group>
        <el-tooltip
          :disabled="formData.deletePolicy !== 'never'"
          content="删除权限为「任何情况都不可以」时流程本身不可删除，无需配置"
          placement="top"
          popper-class="wf-start-switch-tip"
        >
          <el-switch
            v-model="formData.deleteDataOnCancel"
            class="delete-data-switch"
            active-text="同步删除业务数据"
            :disabled="disabled || formData.deletePolicy === 'never'"
          />
        </el-tooltip>
        <div class="delete-tip">
          「任何情况都可以」下删除会清空流程痕迹与未生效修改，是否同步删除业务数据由上方开关控制（关闭时业务数据保留，由业务侧自行处置）；「任何情况都不可以」时发起人只能继续提交或由管理员强制结束
        </div>
      </el-form-item>

      <!-- 发起人字段权限（未启用时全部可编辑；支持四档 + 子表行/列权限 + 条件内的角色条件） -->
      <FieldPermEditor
        v-model="fieldPerm"
        :fields="fieldPermFields"
        :metas="dataModel"
        :roles="roles"
        :disabled="disabled"
      />

      <!-- 视图配置（PC必填、移动可选；绑定保存为 {code, version}） -->
      <ViewConfigSelector
        ref="viewSelector"
        :view-list="viewList"
        :pc-view="nodePcView"
        :mobile-view="nodeMobileView"
        :mobile-required="false"
        :disabled="disabled"
        @change="handleViewChange"
      />
      <div class="view-tip">开始节点视图用于新增/流程编辑表单界面；移动视图未配置时移动端回落PC视图</div>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, computed, watch } from "vue";
import type LogicFlow from "@logicflow/core";
import type { DataModel, FlowDeletePolicy, ViewOption, WorkflowRoleOption } from "../types";
import { isSystemFieldKey } from "../types";
import FieldPermEditor from "./FieldPermEditor.vue";
import ViewConfigSelector from "./ViewConfigSelector.vue";
import type { ConditionFieldOption, FieldPermConfig } from "@/components/ConditionGroupEditor/types";
import { deepClone } from "@/utils/dataUtil";

const props = withDefaults(
  defineProps<{
    node: any;
    lf: LogicFlow | null;
    viewList?: ViewOption[];
    dataModel?: DataModel[];
    /** 可用角色列表（规则生效条件中的角色条件用） */
    roles?: WorkflowRoleOption[];
    disabled?: boolean;
  }>(),
  {
    viewList: () => [],
    dataModel: () => [],
    roles: () => [],
    disabled: false
  }
);

/**
 * 删除策略归一化：仅认 always / never，其余（含缺省、非法值）一律按退回后不可删
 *
 * @param value 节点属性中的原始值
 * @returns 归一后的删除策略
 */
const normalizeDeletePolicy = (value: unknown): FlowDeletePolicy =>
  value === "always" || value === "never" ? value : "draftOnly";

const formData = reactive({
  name: "",
  deletePolicy: "draftOnly" as FlowDeletePolicy,
  /** 删除流程时同步删除已入库的业务数据（缺省开；关闭时由业务侧按取消事件处置） */
  deleteDataOnCancel: true
});

/** 发起人字段权限（undefined=未启用，保持历史「发起人全部字段可编辑」行为） */
const fieldPerm = ref<FieldPermConfig>();

/** 视图配置子组件句柄（用户改选后取归一化视图引用落库；回显由子组件自行处理） */
const viewSelector = ref<InstanceType<typeof ViewConfigSelector>>();
/** 当前视图绑定原始值（节点直通值，兼容旧视图ID字符串；用户改选后由子组件归一化回写） */
const nodePcView = ref<unknown>();
const nodeMobileView = ref<unknown>();

/**
 * 字段权限规则的自引用判定字段：仅主表层平铺（含子表整表），系统维护字段不可配。
 * 子表列只作为权限目标（FieldPermEditor 从 metas 构造 `code$列`），不进入条件求值上下文。
 */
const fieldPermFields = computed<ConditionFieldOption[]>(() =>
  (props.dataModel || [])
    .filter(m => !isSystemFieldKey(m.fieldKey))
    .map(m => ({
      fieldKey: m.fieldKey,
      label: m.label,
      type: m.type,
      dictId: m.dictId,
      subTable: !!m.subTable
    }))
);

// 监听节点变化，更新表单
watch(
  () => props.node,
  node => {
    if (node) {
      formData.name = node.text?.value || "";
      formData.deletePolicy = normalizeDeletePolicy(node.properties?.deletePolicy);
      // 缺键按开启回显（与引擎口径一致：仅显式 false 才保留业务数据）
      formData.deleteDataOnCancel = node.properties?.deleteDataOnCancel !== false;
      fieldPerm.value = node.properties?.fieldPerm ? deepClone(node.properties.fieldPerm) : undefined;
      // 视图绑定直通给子组件回显（兼容新格式 {code, version} 与旧格式 视图ID字符串）
      nodePcView.value = node.properties?.pcView;
      nodeMobileView.value = node.properties?.mobileView;
    }
  },
  { immediate: true, deep: true }
);

/** 表单与视图配置写入节点属性 */
const syncNode = () => {
  if (props.disabled || !props.node || !props.lf) return;
  props.lf.setProperties(props.node.id, {
    deletePolicy: formData.deletePolicy,
    deleteDataOnCancel: formData.deleteDataOnCancel,
    pcView: nodePcView.value,
    mobileView: nodeMobileView.value,
    fieldPerm: fieldPerm.value ? deepClone(fieldPerm.value) : undefined
  });
};

/** 视图改选/清空后：同步绑定值并落库（取子组件归一化的 {code, version}） */
const handleViewChange = () => {
  const refs = viewSelector.value?.getViewRefs();
  nodePcView.value = refs?.pcView;
  nodeMobileView.value = refs?.mobileView;
  syncNode();
};

// 监听表单/字段权限变化，更新节点
watch([formData, fieldPerm], syncNode, { deep: true });

const handleNameChange = (value: string) => {
  if (!props.node || !props.lf) return;
  props.lf.updateText(props.node.id, value);
  // 触发自定义事件让节点 Vue 组件更新显示名称
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: props.node.id, text: value } }));
};
</script>

<style scoped lang="scss">
.start-panel {
  padding: 12px;

  .view-tip {
    margin-top: -8px;
    font-size: 12px;
    line-height: 1.4;
    color: #909399;
  }

  .delete-tip {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    color: #909399;
  }

  .delete-policy-group {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;

    :deep(.el-radio) {
      margin-right: 0;
    }
  }

  .delete-data-switch {
    margin-top: 8px;
  }
}
</style>

<style lang="scss">
.wf-start-switch-tip {
  max-width: 240px;
  white-space: normal;
  line-height: 1.4;
}
</style>
