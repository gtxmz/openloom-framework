<template>
  <Teleport to="body">
    <div v-if="visible" class="td-mask" @click.self="onClose">
      <div class="td-card">
        <div class="td-header">
          <span class="td-title">登录令牌验证</span>
          <button type="button" class="td-icon-btn" title="关闭" @click="onClose">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
              <path d="M18 6 6 18M6 6l12 12" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <p class="td-desc">该账号已绑定登录令牌，请输入验证器上显示的 6 位动态码完成登录</p>

        <input
          ref="inputRef"
          v-model="code"
          class="td-input"
          type="text"
          inputmode="numeric"
          maxlength="6"
          placeholder="6 位动态码"
          autocomplete="one-time-code"
          @input="onInput"
          @keyup.enter="onSubmit"
        />
        <div class="td-error" :class="{ visible: !!errorText }">{{ errorText }}</div>

        <div class="td-actions">
          <button type="button" class="td-btn" @click="onClose">取消</button>
          <button
            type="button"
            class="td-btn td-btn-primary"
            :disabled="!!submitting || code.length !== 6"
            @click="onSubmit"
          >
            {{ submitting ? "验证中…" : "确认" }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
import { nextTick, ref, watch } from "vue";

/**
 * 登录令牌（TOTP）动态码输入框——自封装协议组件，零第三方依赖，PC / 移动一套复用。
 * 超管绑定令牌后，密码校验通过（603）时由登录页弹出；校验失败（604）时由登录页调用
 * showError 在框内展示失败提示并清空输入。提交由父组件发起（需组合账号密码与随机串等
 * 上下文后调用登录接口），本组件仅负责采集 6 位纯数字动态码。
 */
const visible = defineModel<boolean>({ default: false });
const props = defineProps<{
  /** 提交中（父组件登录请求进行中，禁用重复提交） */
  submitting?: boolean;
}>();
const emits = defineEmits<{
  submit: [totpCode: string];
  close: [];
}>();

const code = ref("");
const errorText = ref("");
const inputRef = ref<HTMLInputElement>();

/** 仅保留数字、最多6位；满6位自动提交（重复触发由 onSubmit 的 submitting 防护拦截） */
const onInput = () => {
  code.value = code.value.replace(/\D/g, "").slice(0, 6);
  if (code.value.length === 6) onSubmit();
};

const onSubmit = () => {
  if (props.submitting || code.value.length !== 6) return;
  errorText.value = "";
  emits("submit", code.value);
};

const onClose = () => {
  visible.value = false;
  emits("close");
};

/**
 * 展示失败提示（登录页收到 604 时调用）：未打开时一并打开，清空输入并聚焦便于重输
 * @param msg 失败提示文案
 */
const showError = (msg: string) => {
  visible.value = true;
  errorText.value = msg;
  code.value = "";
  nextTick(() => inputRef.value?.focus());
};
defineExpose({ showError });

watch(visible, val => {
  if (val) {
    code.value = "";
    nextTick(() => inputRef.value?.focus());
  } else {
    code.value = "";
    errorText.value = "";
  }
});
</script>

<style lang="scss" scoped>
.td-mask {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgb(0 0 0 / 45%);
}

.td-card {
  width: 100%;
  max-width: 340px;
  padding: 16px;
  background: var(--el-bg-color, #fff);
  border-radius: 12px;
  box-shadow: 0 12px 40px rgb(0 0 0 / 25%);
}

.td-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.td-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary, #303133);
}

.td-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  color: var(--el-text-color-secondary, #909399);
  cursor: pointer;
  background: none;
  border: none;
  border-radius: 6px;
  transition: background 0.2s;

  &:hover {
    background: var(--el-fill-color-light, #f5f7fa);
  }
}

.td-desc {
  margin: 0 0 14px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary, #909399);
}

.td-input {
  box-sizing: border-box;
  display: block;
  width: 100%;
  height: 52px;
  font-size: 26px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary, #303133);
  text-align: center;
  letter-spacing: 12px;
  /* letter-spacing 会在末位字符后多占一格，左侧等量偏移使数字视觉居中 */
  text-indent: 12px;
  background: var(--el-fill-color-light, #f5f7fa);
  border: 1px solid var(--el-border-color-light, #e4e7ed);
  border-radius: 8px;
  outline: none;
  caret-color: var(--el-color-primary, #409eff);
  transition:
    border-color 0.2s,
    box-shadow 0.2s;

  &:focus {
    border-color: var(--el-color-primary, #409eff);
    box-shadow: 0 0 0 3px var(--el-color-primary-light-8, #d9ecff);
  }

  &::placeholder {
    font-size: 14px;
    font-weight: 400;
    letter-spacing: normal;
    text-indent: 0;
    color: var(--el-text-color-placeholder, #a8abb2);
  }
}

.td-error {
  height: 18px;
  margin-top: 8px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-color-danger, #f56c6c);
  text-align: center;
  visibility: hidden;

  &.visible {
    visibility: visible;
  }
}

.td-actions {
  display: flex;
  gap: 12px;
  margin-top: 10px;
}

.td-btn {
  flex: 1;
  height: 40px;
  font-size: 14px;
  color: var(--el-text-color-regular, #606266);
  cursor: pointer;
  background: var(--el-fill-color-light, #f5f7fa);
  border: 1px solid var(--el-border-color-light, #e4e7ed);
  border-radius: 8px;
  transition: all 0.2s;

  &:hover {
    color: var(--el-color-primary, #409eff);
    border-color: var(--el-color-primary, #409eff);
  }
}

.td-btn-primary {
  color: #fff;
  background: var(--el-color-primary, #409eff);
  border-color: var(--el-color-primary, #409eff);

  &:hover:not(:disabled) {
    color: #fff;
    opacity: 0.88;
  }

  &:disabled {
    cursor: default;
    opacity: 0.6;
  }
}
</style>
