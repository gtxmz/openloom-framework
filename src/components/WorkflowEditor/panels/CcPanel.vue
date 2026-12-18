<template>
  <div class="cc-panel">
    <el-form :model="formData" label-width="80px" :disabled="disabled">
      <!-- 节点名称 -->
      <el-form-item label="节点名称">
        <el-input v-model="formData.name" placeholder="请输入节点名称" @change="handleNameChange" />
      </el-form-item>

      <!-- 抄送人（角色/岗位/部门/人员四类来源并集展开） -->
      <el-form-item label="角色">
        <SelectRole v-model="formData.customRecipients.roleCodes" value-field="code" :limit="99" :disabled="disabled" placeholder="请选择角色" />
      </el-form-item>
      <el-form-item label="岗位">
        <SelectPost v-model="formData.customRecipients.postCodes" value-field="code" :multiple="true" :disabled="disabled" placeholder="请选择岗位" />
      </el-form-item>
      <el-form-item label="部门">
        <SelectDept v-model="formData.customRecipients.deptCodes" value-field="code" :multiple="true" :disabled="disabled" placeholder="请选择部门" />
      </el-form-item>
      <el-form-item label="人员">
        <SelectUser v-model="formData.customRecipients.accounts" value-field="account" :limit="99" :disabled="disabled" placeholder="请选择人员" />
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type LogicFlow from "@logicflow/core";
import SelectRole from "@/components/SelectRole/index.vue";
import SelectPost from "@/components/SelectPost/index.vue";
import SelectDept from "@/components/SelectDept/index.vue";
import SelectUser from "@/components/SelectUser/index.vue";

const props = withDefaults(
  defineProps<{
    node: any;
    lf: LogicFlow | null;
    disabled?: boolean;
  }>(),
  {
    disabled: false
  }
);

const formData = reactive({
  name: "",
  customRecipients: {
    roleCodes: [] as string[],
    postCodes: [] as string[],
    deptCodes: [] as string[],
    accounts: [] as string[]
  }
});

// 监听节点变化，更新表单
watch(
  () => props.node,
  node => {
    if (node) {
      formData.name = node.text?.value || "";
      const cr = node.properties?.customRecipients || {};
      formData.customRecipients.roleCodes = cr.roleCodes || [];
      formData.customRecipients.postCodes = cr.postCodes || [];
      formData.customRecipients.deptCodes = cr.deptCodes || [];
      formData.customRecipients.accounts = cr.accounts || [];
    }
  },
  { immediate: true, deep: true }
);

// 监听表单变化，更新节点
watch(
  formData,
  data => {
    if (props.disabled || !props.node || !props.lf) return;
    props.lf.setProperties(props.node.id, {
      customRecipients: {
        roleCodes: data.customRecipients.roleCodes,
        postCodes: data.customRecipients.postCodes,
        deptCodes: data.customRecipients.deptCodes,
        accounts: data.customRecipients.accounts
      }
    });
  },
  { deep: true }
);

const handleNameChange = (value: string) => {
  if (!props.node || !props.lf) return;
  props.lf.updateText(props.node.id, value);
  // 触发自定义事件让节点 Vue 组件更新显示名称
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: props.node.id, text: value } }));
};
</script>

<style scoped lang="scss">
.cc-panel {
  padding: 12px 0;
}
</style>
