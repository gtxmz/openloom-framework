<template>
  <el-drawer
    v-model="visible"
    direction="ltr"
    size="760px"
    :modal="false"
    :with-header="false"
    class="online-meta-drawer"
  >
    <div class="meta-drawer">
      <header class="meta-drawer__head">
        <div class="head-title">
          <Icon icon="ep:setting" width="16" />
          <span>组件元数据</span>
          <el-tag size="small" type="info">{{ metaObject.propConfigs?.length || 0 }} 个属性</el-tag>
          <el-tag size="small" type="info">{{ metaObject.eventConfigs?.length || 0 }} 个事件</el-tag>
          <el-tag size="small" type="info">{{ metaObject.methods?.length || 0 }} 个方法</el-tag>
        </div>
        <div class="head-actions">
          <el-dropdown trigger="click" @command="applyPreset">
            <el-button size="small" plain>
              <Icon icon="ep:magic-stick" width="14" />
              <span class="btn-text">插入常用字段</span>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="preset in META_PRESETS" :key="preset.key" :command="preset.key">
                  <div class="preset-item">
                    <span class="preset-name">{{ preset.label }}</span>
                    <span class="preset-desc">{{ preset.description }}</span>
                  </div>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-tooltip :enterable="false" content="关闭" placement="bottom">
            <el-button size="small" @click="visible = false">
              <Icon icon="ep:close" width="14" />
            </el-button>
          </el-tooltip>
        </div>
      </header>

      <el-tabs v-model="activeTab" class="meta-drawer__tabs">
        <el-tab-pane label="可视化配置" name="visual">
          <div class="visual-pane" :class="{ 'is-disabled': !!textError }">
            <el-alert v-if="textError" type="error" :closable="false" show-icon class="json-error">
              <template #title>高级 JSON 当前不合法，可视化面板已临时锁定（不会用非法内容覆盖已有配置）</template>
              <template #default>{{ textError }}</template>
            </el-alert>

            <section class="meta-card">
              <div class="meta-card__head">
                <span class="meta-card__title">平台与容器</span>
                <span class="meta-card__desc">决定物料出现在哪些平台、是否可拖入子组件、是否响应字段权限</span>
              </div>
              <el-form label-width="96px" label-position="left" size="small">
                <div class="grid2">
                  <el-form-item label="适用平台">
                    <div class="platform-readonly">
                      <el-tag size="small" type="info">{{ platformText }}</el-tag>
                      <span class="switch-hint">在编辑页顶部「适用平台」修改</span>
                    </div>
                  </el-form-item>
                  <el-form-item label="状态响应">
                    <el-select
                      :model-value="metaObject.respondsTo || []"
                      multiple
                      placeholder="不声明"
                      style="width: 100%"
                      @update:model-value="value => applyMeta(patchMeta(metaObject, 'respondsTo', value?.length ? value : undefined))"
                    >
                      <el-option v-for="value in RESPONDS_TO_VALUES" :key="value" :label="value" :value="value" />
                    </el-select>
                  </el-form-item>
                  <el-form-item label="容器组件">
                    <div class="switch-line">
                      <el-switch
                        :model-value="metaObject.isContainer === true"
                        @update:model-value="value => applyMeta(patchMeta(metaObject, 'isContainer', value || undefined))"
                      />
                      <span class="switch-hint">声明插槽后自动视为容器</span>
                    </div>
                  </el-form-item>
                  <el-form-item label="明细容器">
                    <div class="switch-line">
                      <el-switch
                        :model-value="metaObject.ownedTable === true"
                        @update:model-value="value => applyMeta(patchMeta(metaObject, 'ownedTable', value || undefined))"
                      />
                      <span class="switch-hint">字段归父组件所有，下发 __rowPerm / __columnPerms</span>
                    </div>
                  </el-form-item>
                </div>
              </el-form>
            </section>

            <section class="meta-card">
              <div class="meta-card__head">
                <span class="meta-card__title">插槽</span>
                <span class="meta-card__desc">画布拖放区与运行时 v-slot 一一对应</span>
              </div>
              <MetaSlotsEditor
                :list="metaObject.slots || []"
                @update:list="value => applyMeta(patchMeta(metaObject, 'slots', value.length ? value : undefined))"
              />
            </section>

            <section class="meta-card">
              <div class="meta-card__head">
                <span class="meta-card__title">默认 Schema</span>
                <span class="meta-card__desc">拖入画布时的初始属性与样式</span>
              </div>
              <MetaSchemaEditor
                :code="code"
                :schema="metaObject.defaultSchema || {}"
                :owned-table="metaObject.ownedTable === true"
                @update:schema="value => applyMeta(patchMeta(metaObject, 'defaultSchema', value))"
              />
            </section>

            <section class="meta-card meta-card--tall">
              <div class="meta-card__head">
                <span class="meta-card__title">属性配置</span>
                <span class="meta-card__desc">决定设计器「属性」页签的控件与提示</span>
              </div>
              <div class="tall-body">
                <MetaPropConfigs
                  :list="metaObject.propConfigs || []"
                  @update:list="value => applyMeta(patchMeta(metaObject, 'propConfigs', value.length ? value : undefined))"
                />
              </div>
            </section>

            <section class="meta-card">
              <div class="meta-card__head">
                <span class="meta-card__title">事件配置</span>
                <span class="meta-card__desc">决定「事件」页签可选的事件与回调参数</span>
              </div>
              <MetaEventsEditor
                :list="metaObject.eventConfigs || []"
                @update:list="value => applyMeta(patchMeta(metaObject, 'eventConfigs', value.length ? value : undefined))"
              />
            </section>

            <section class="meta-card">
              <div class="meta-card__head">
                <span class="meta-card__title">暴露方法</span>
                <span class="meta-card__desc">供页面事件动作通过 api.callMethod 调用</span>
              </div>
              <MetaMethodsEditor
                :list="metaObject.methods || []"
                @update:list="value => applyMeta(patchMeta(metaObject, 'methods', value.length ? value : undefined))"
              />
            </section>

            <section class="meta-card meta-card--tall">
              <div class="meta-card__head">
                <span class="meta-card__title">样式配置（styleConfigs）</span>
                <span class="meta-card__desc">
                  决定设计器「样式」页签的「组件自定义样式」；name 填 CSS 属性名（camelCase），值写入 schema.style
                </span>
              </div>
              <div class="tall-body">
                <MetaPropConfigs
                  mode="style"
                  :list="metaObject.styleConfigs || []"
                  @update:list="value => applyMeta(patchMeta(metaObject, 'styleConfigs', value.length ? value : undefined))"
                />
              </div>
            </section>
          </div>
        </el-tab-pane>

        <el-tab-pane label="高级 JSON" name="json">
          <div class="json-pane">
            <div class="json-status" :class="{ error: !!textError }">
              {{ textError || "JSON 格式正确，修改即时生效；未识别的键会原样保留" }}
            </div>
            <div class="json-editor">
              <MonacoEditor :model-value="textValue" language="json" height="100%" @update:model-value="onTextInput" />
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/dist/offline";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import { RESPONDS_TO_VALUES } from "@/components/designer/online/metaSchema";
import { META_PRESETS, createDefaultMeta, parseMetaText, patchMeta, stringifyMeta, type MetaObject } from "./meta/metaModel";
import MetaSlotsEditor from "./meta/MetaSlotsEditor.vue";
import MetaSchemaEditor from "./meta/MetaSchemaEditor.vue";
import MetaPropConfigs from "./meta/MetaPropConfigs.vue";
import MetaEventsEditor from "./meta/MetaEventsEditor.vue";
import MetaMethodsEditor from "./meta/MetaMethodsEditor.vue";

defineOptions({ name: "OnlineMetaEditor" });

const props = withDefaults(
  defineProps<{
    /** 元数据 JSON 文本（与保存载荷同一份） */
    modelValue: string;
    /** 组件编码（展示 x-online-{code}） */
    code?: string;
  }>(),
  { code: "" }
);

const emit = defineEmits<{ "update:modelValue": [value: string] }>();

const visible = ref(false);
const activeTab = ref<"visual" | "json">("visual");
const metaObject = ref<MetaObject>(createDefaultMeta());
const textValue = ref(stringifyMeta(createDefaultMeta()));
const textError = ref("");

/** 平台只读镜像：真源在编辑页顶部，这里避免两处编辑冲突 */
const platformText = computed(() => {
  const list = metaObject.value.platform || [];
  const hasPc = list.includes("pc");
  const hasMobile = list.includes("mobile");
  if (hasPc && hasMobile) return "双端";
  if (hasPc) return "仅 PC";
  if (hasMobile) return "仅移动端";
  return "未声明（按源码推断）";
});

/** 外部值变化（切换组件、插入示例）时同步两侧；自己发出的值不再回灌 */
watch(
  () => props.modelValue,
  text => {
    if (text === textValue.value) return;
    const parsed = parseMetaText(text);
    if (parsed.ok) {
      metaObject.value = parsed.value;
      textValue.value = stringifyMeta(parsed.value);
      textError.value = "";
      return;
    }
    // 外部传入非法文本：保留当前对象，只把文本与错误暴露出来
    textValue.value = text;
    textError.value = parsed.message;
  },
  { immediate: true }
);

/** 可视化改动：对象先行，文本随之重新序列化 */
function applyMeta(next: MetaObject) {
  metaObject.value = next;
  const text = stringifyMeta(next);
  textValue.value = text;
  textError.value = "";
  emit("update:modelValue", text);
}

/** 高级 JSON 输入：合法才替换对象，非法保留上次合法值 */
function onTextInput(text: string) {
  textValue.value = text;
  const parsed = parseMetaText(text);
  if (!parsed.ok) {
    textError.value = parsed.message;
    return;
  }
  textError.value = "";
  metaObject.value = parsed.value;
  emit("update:modelValue", text);
}

function applyPreset(key: string) {
  if (textError.value) {
    ElMessage.warning("请先修正高级 JSON 中的格式错误");
    return;
  }
  const preset = META_PRESETS.find(item => item.key === key);
  if (!preset) return;
  applyMeta(preset.apply(metaObject.value));
  ElMessage.success(`已插入「${preset.label}」`);
}

function open() {
  visible.value = true;
  activeTab.value = "visual";
  const parsed = parseMetaText(props.modelValue);
  if (parsed.ok) {
    metaObject.value = parsed.value;
    textValue.value = stringifyMeta(parsed.value);
    textError.value = "";
  } else if (!props.modelValue?.trim()) {
    const fallback = createDefaultMeta();
    applyMeta(fallback);
  }
}

defineExpose({ open });
</script>

<style scoped lang="scss">
.meta-drawer {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.meta-drawer__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 0 10px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.head-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.btn-text {
  margin-left: 4px;
}

.preset-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: 320px;
  padding: 2px 0;
}

.preset-name {
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.preset-desc {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  white-space: normal;
}

.meta-drawer__tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
  }

  :deep(.el-tab-pane) {
    height: 100%;
  }
}

.visual-pane {
  height: 100%;
  overflow-y: auto;
  padding-right: 4px;
  padding-bottom: 12px;

  &.is-disabled {
    opacity: 0.55;
    pointer-events: none;
  }
}

.json-error {
  margin-bottom: 10px;
}

.meta-card {
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);

  &__head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 8px;
    padding-bottom: 6px;
    border-bottom: 1px dashed var(--el-border-color-lighter);
  }

  &__title {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    flex-shrink: 0;
  }

  &__desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &--tall .tall-body {
    height: 460px;
  }
}

.grid2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 12px;
}

.switch-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.switch-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.platform-readonly {
  display: flex;
  align-items: center;
  gap: 8px;
}

.json-pane {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.json-status {
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--el-color-success);

  &.error {
    color: var(--el-color-danger);
  }
}

.json-editor {
  flex: 1;
  min-height: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  overflow: hidden;
}
</style>

<style lang="scss">
.online-meta-drawer {
  .el-drawer__body {
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
}
</style>
