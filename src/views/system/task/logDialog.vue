<template>
  <el-dialog v-model="show" :close-on-click-modal="false" destroy-on-close draggable title="定时任务日志" width="860px">
    <el-form ref="taskLogDialogFormRef" :model="log" label-width="100px">
      <el-row :gutter="20" style="margin: 0">
        <el-col :span="12">
          <el-form-item label="任务ID" prop="taskId">
            <el-input v-model="log.taskId" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="任务名" prop="name">
            <el-input v-model="log.name" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="执行结果" prop="success">
            <el-tag :type="log.success === void 0 ? 'info' : log.success ? 'success' : 'danger'">
              {{ log.success === void 0 ? "执行中" : log.success ? "成功" : "失败" }}
            </el-tag>
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="节点ID" prop="nodeId">
            <el-input v-model="log.nodeId" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="执行时间" prop="time">
            <el-input v-model="log.time" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="执行耗时(ms)" prop="cost">
            <el-input v-model="log.cost" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="用户" prop="user">
            <el-input v-model="log.user" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="执行方法" prop="method">
            <el-input v-model="log.method" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="异常信息" prop="stackTrace">
            <el-input v-model="log.stackTrace" :rows="15" disabled type="textarea" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button type="primary" @click="show = false">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { ref } from "vue";
import { deepClone } from "@/utils/dataUtil";

const show = ref(false);
const log = ref<TaskLog>({
  id: "",
  name: "",
  success: false,
  stackTrace: "",
  time: "",
  cost: 0,
  user: "",
  method: "",
  machineIp: ""
});
const open = (params: TaskLog) => {
  log.value = deepClone(params);
  if (log.value.cost) {
    log.value.cost = log.value.cost.toString();
  }
  show.value = true;
};
defineExpose({
  open
});
</script>
<style lang="scss" scoped></style>
