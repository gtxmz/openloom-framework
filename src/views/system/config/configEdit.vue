<template>
  <el-form v-loading="loading" label-width="200">
    <el-row>
      <template v-for="item in list" :key="item.id">
        <el-col :lg="8" :md="12" :sm="24" :xl="8" :xs="24">
          <el-form-item :key="item.id" :label="item.name">
            <template #label>
              <span class="icon-container">
                {{ item.name }}
                <IconHelp v-if="item.remark">
                  <div v-for="(msg, index) in item.remark?.split('\n')" :key="index">
                    {{ msg }}
                    <br v-if="index < item.remark?.split('\n').length - 1" />
                  </div>
                </IconHelp>
              </span>
            </template>
            <el-input v-if="item.controlType === 'INPUT'" v-model="item.value" clearable />
            <el-input-number
              v-else-if="item.controlType === 'NUMBER'"
              v-model="item.value"
              :max="item.numberMax"
              :min="item.numberMin"
              :precision="item.numberPrecision"
              :step="item.numberStep"
              style="width: 100%"
            />
            <el-switch v-else-if="item.controlType === 'SWITCHER'" v-model="item.value" />
            <IpAddressInput v-else-if="item.controlType === 'IP'" v-model="item.value" clearable />
            <el-select
              v-else
              v-model="item.value"
              :multiple="item.controlType === 'MULTIPLE_SELECT'"
              clearable
              collapse-tags
              collapse-tags-tooltip
            >
              <el-option v-for="option in item.selectOptions" :key="option.value" :label="option.label" :value="option.value" />
            </el-select>
          </el-form-item>
        </el-col>
      </template>
    </el-row>
    <el-row>
      <el-button
        v-auth="PERMS.CONFIG_REFRESH_CACHE"
        :loading="refreshCaching"
        plain
        style="margin-left: auto"
        type="warning"
        @click="reloadCache()"
      >
        <Icon icon="ep:refresh" style="margin-right: 2px" />
        刷新缓存
      </el-button>
      <el-button @click="emits('onRefreshData')"
        ><Icon v-loading="loading" icon="mdi:refresh" style="margin-right: 2px" />刷新页面</el-button
      >
      <el-button :disabled="list.length === 0" type="primary" @click="saveData()"
        ><Icon icon="carbon:save" style="margin-right: 2px" />保存</el-button
      >
    </el-row>
  </el-form>
</template>
<script lang="ts" setup>
import { PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/offline";
import { ref } from "vue";
import { configApi } from "@/api/modules/system/config";
import { ElMessage } from "element-plus";
import IpAddressInput from "@/components/IpAddressInput/index.vue";
import IconHelp from "@/components/IconHelp/index.vue";

const { loading = false } = defineProps<{ loading?: boolean }>();
const list = defineModel<Config[]>({ default: () => [] });
const refreshCaching = ref(false);
const emits = defineEmits<{
  (e: "onRefreshData"): void;
}>();
//编辑模式下，刷新缓存按钮
const reloadCache = () => {
  refreshCaching.value = true;
  configApi()
    .reloadCache()
    .then(() => {
      refreshCaching.value = false;
      ElMessage.success("刷新缓存成功");
    })
    .catch(() => (refreshCaching.value = false));
};
//保存数据
const saveData = () => {
  configApi()
    .batchUpdate(
      list.value.map(item => {
        return { id: item.id!, value: item.value };
      })
    )
    .then(() => {
      ElMessage.success("保存成功");
    })
    .catch(() => {});
};
</script>
<style lang="scss" scoped>
// 长参数名会换行：收紧行高并放大表单项间距，使同一项的两行文字明显近于相邻项的标签，避免看岔
:deep(.el-form-item) {
  margin-bottom: 24px;
}

:deep(.el-form-item__label) {
  align-items: center;
  height: auto;
  min-height: 32px;
  line-height: 1.4;
}
</style>
