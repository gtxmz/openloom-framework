<template>
  <div class="payload-bar">
    <span class="payload-label">正文文件</span>
    <template v-if="stat">
      <span class="payload-item">占用 {{ stat.size }}</span>
      <span class="payload-item">共 {{ stat.files }} 个</span>
      <span class="payload-item">{{ keepDaysText }}</span>
      <span v-if="oldestText" class="payload-item">最早 {{ oldestText }}</span>
    </template>
    <span v-else class="payload-item">{{ loading ? "统计中…" : "统计失败" }}</span>
    <!-- tooltip 包在 span 上：popconfirm 的触发节点必须是原生元素，直接包组件会导致点击不响应 -->
    <el-tooltip v-if="variant === 'icon'" :content="iconTip" placement="top">
      <span class="payload-clean-wrap">
        <el-popconfirm :title="cleanTitle" width="260" @confirm="clean">
          <template #reference>
            <el-button v-auth="clearPerms" :disabled="!cleanable" :loading="cleaning" circle plain type="danger">
              <Icon icon="ep:delete" width="20" />
            </el-button>
          </template>
        </el-popconfirm>
      </span>
    </el-tooltip>
    <el-popconfirm v-else :title="cleanTitle" width="260" @confirm="clean">
      <template #reference>
        <el-button
          v-auth="clearPerms"
          :disabled="!cleanable"
          :loading="cleaning"
          class="payload-clean"
          link
          type="primary"
        >
          清理过期正文
        </el-button>
      </template>
    </el-popconfirm>
  </div>
</template>
<script lang="ts" setup>
import { computed, onMounted, ref } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import { logApi } from "@/api/modules/platform/log";
import { PERMS } from "@/utils/perms";

type PayloadLogType = "access" | "op" | "req";

const props = withDefaults(defineProps<{ type: PayloadLogType; variant?: "text" | "icon" }>(), {
  variant: "text"
});

const api = logApi();
const config = {
  access: {
    storage: api.getAccessLogPayloadStorage,
    clean: api.cleanAccessLogPayload,
    perm: PERMS.LOG_ACCESS_CLEAR
  },
  op: {
    storage: api.getOpLogPayloadStorage,
    clean: api.cleanOpLogPayload,
    perm: PERMS.LOG_OP_CLEAR
  },
  req: {
    storage: api.getReqLogPayloadStorage,
    clean: api.cleanReqLogPayload,
    perm: PERMS.LOG_REQ_CLEAR
  }
}[props.type];

const clearPerms = config.perm;
const stat = ref<LogPayloadStorageProps>();
const loading = ref(true);
const cleaning = ref(false);

const keepDays = computed(() => stat.value?.keepDays ?? 0);
const keepDaysText = computed(() => (keepDays.value > 0 ? `保留 ${keepDays.value} 天` : "不自动清理"));
const oldestText = computed(() => stat.value?.oldest?.slice(0, 10) ?? "");
const cleanable = computed(() => !!stat.value && (stat.value.files ?? 0) > 0 && keepDays.value > 0);
const iconTip = computed(() => {
  if (loading.value) return "清理过期正文";
  if (!stat.value) return "存储统计失败，暂不可清理";
  if ((stat.value.files ?? 0) === 0) return "暂无可清理的正文文件";
  if (keepDays.value <= 0) return "未配置正文保留天数，无法清理";
  return "清理过期正文";
});
const cleanTitle = computed(() => {
  return keepDays.value > 0
    ? `确定清理超过 ${keepDays.value} 天的正文文件？当天文件不会删除`
    : "未配置保留天数，没有可自动清理的正文文件";
});

const refresh = () => {
  loading.value = true;
  config
    .storage()
    .then(res => {
      stat.value = res.data;
    })
    .catch(() => {
      stat.value = undefined;
    })
    .finally(() => {
      loading.value = false;
    });
};

const clean = () => {
  cleaning.value = true;
  config
    .clean()
    .then(res => {
      const data = res.data;
      if (data?.files) {
        ElMessage.success(`已清理 ${data.files} 个正文文件，释放 ${data.size}`);
      } else {
        ElMessage.success("没有需要清理的正文文件");
      }
    })
    .finally(() => {
      cleaning.value = false;
      refresh();
    });
};

onMounted(refresh);

defineExpose({
  refresh
});
</script>
<style lang="scss" scoped>
.payload-bar {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-right: 16px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 32px;
  white-space: nowrap;
}

.payload-label {
  color: var(--el-text-color-regular);
}

.payload-item + .payload-item::before {
  content: "·";
  margin-right: 8px;
}

.payload-clean {
  font-size: 13px;
}

.payload-clean-wrap {
  display: inline-flex;
  align-items: center;
}
</style>
