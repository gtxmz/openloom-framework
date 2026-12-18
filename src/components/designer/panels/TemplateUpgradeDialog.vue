<template>
  <el-dialog :model-value="visible" title="升级模板" width="520px" draggable :close-on-click-modal="false" @close="emit('close')">
    <template v-if="outdatedInfo && latestTemplate">
      <!-- 版本信息 -->
      <div class="upgrade-info">
        <el-icon class="upgrade-info-icon"><Upload /></el-icon>
        <span>
          模板「{{ outdatedInfo.templateName }}」有新版本： <b>v{{ outdatedInfo.currentVersion }}</b> →
          <b class="new-version">v{{ outdatedInfo.latestVersion }}</b>
        </span>
      </div>

      <!-- 升级模式选择 -->
      <el-radio-group v-model="upgradeMode" class="upgrade-mode">
        <el-radio value="overwrite">覆盖全部</el-radio>
        <el-radio value="selective">仅更新指定属性</el-radio>
      </el-radio-group>

      <div v-if="upgradeMode === 'overwrite'" class="upgrade-hint">
        将用模板最新配置整体替换该组件（保留组件 ID、字段名和标签区内容），本地修改将被覆盖。
      </div>

      <!-- 变更列表 -->
      <template v-else>
        <div v-if="changedProps.length" class="changed-props">
          <el-checkbox-group v-model="selectedKeys">
            <div v-for="item in changedProps" :key="item.key" class="changed-prop-item">
              <el-checkbox :value="item.key">
                <span v-if="item.nodeLabel" class="node-path">{{ item.nodeLabel }}</span>
                <template v-if="item.kind === 'child-added'">
                  <span class="kind-tag kind-added">新增</span>{{ item.propLabel }}
                </template>
                <template v-else-if="item.kind === 'child-removed'">
                  <span class="kind-tag kind-removed">移除</span>{{ item.propLabel }}
                </template>
                <template v-else>{{ item.propLabel }}</template>
              </el-checkbox>
              <div v-if="item.kind === 'props' || item.kind === 'events' || item.kind === 'lifecycle'" class="prop-diff">
                <el-tooltip placement="top" :show-after="300" popper-class="diff-value-popper">
                  <template #content>
                    <pre class="diff-tooltip-pre">{{ formatValueFull(item.oldValue) }}</pre>
                  </template>
                  <span class="diff-old">{{ formatValue(item.oldValue) }}</span>
                </el-tooltip>
                <span class="diff-arrow">→</span>
                <el-tooltip placement="top" :show-after="300" popper-class="diff-value-popper">
                  <template #content>
                    <pre class="diff-tooltip-pre">{{ formatValueFull(item.newValue) }}</pre>
                  </template>
                  <span class="diff-new">{{ formatValue(item.newValue) }}</span>
                </el-tooltip>
              </div>
            </div>
          </el-checkbox-group>
        </div>
        <el-empty v-else description="未检测到变更" :image-size="60" />
      </template>
    </template>

    <template #footer>
      <el-button @click="emit('close')">取消</el-button>
      <el-button type="primary" :disabled="upgradeMode === 'selective' && !selectedKeys.length" @click="handleUpgrade">
        确认升级
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { Upload } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import { deepClone } from "@/utils/dataUtil";
import {
  useComponentTemplates,
  diffSchemaProps,
  applyDiffEntries,
  getTemplateVersionSchema,
  type DiffEntry
} from "../hooks/useComponentTemplates";
import { useDesigner } from "../hooks/useDesigner";
import type { ComponentSchema } from "../types";

const props = defineProps<{
  visible: boolean;
  component: ComponentSchema | null;
}>();

const emit = defineEmits<{
  close: [];
  upgraded: [];
}>();

const { findTemplate, getOutdatedInfo } = useComponentTemplates();
const designerStore = useDesigner();

const upgradeMode = ref<"overwrite" | "selective">("overwrite");
const selectedKeys = ref<string[]>([]);

const outdatedInfo = computed(() => (props.component ? getOutdatedInfo(props.component) : null));
const latestTemplate = computed(() => (outdatedInfo.value ? findTemplate(outdatedInfo.value.templateId) : undefined));
const sourceRef = computed(() => (props.component as any)?._templateSource);

/**
 * 通过版本历史查询接口获取组件引用版本的 schema，与最新模板递归对比
 * 兼容旧数据：查不到历史时回退到旧的 baseline 字段
 */
const changedProps = computed<DiffEntry[]>(() => {
  const source = sourceRef.value;
  if (!latestTemplate.value?.schema) return [];
  const oldSchema = (source?.templateId && getTemplateVersionSchema(source.templateId, source.version)) || source?.baseline;
  return diffSchemaProps(oldSchema, latestTemplate.value.schema);
});

// 对话框打开时重置状态，默认全选变更属性
watch(
  () => props.visible,
  val => {
    if (val) {
      upgradeMode.value = "overwrite";
      selectedKeys.value = changedProps.value.map(p => p.key);
    }
  }
);

/** 行内紧凑显示（对象截断，CSS 省略号） */
function formatValue(val: any): string {
  if (val === undefined) return "(未配置)";
  if (typeof val === "string") return val === "" ? "(空)" : `"${val}"`;
  if (typeof val === "object") {
    const s = JSON.stringify(val);
    return s.length > 60 ? s.substring(0, 60) + "..." : s;
  }
  return String(val);
}

/** tooltip 完整显示（对象格式化缩进，便于阅读） */
function formatValueFull(val: any): string {
  if (val === undefined) return "(未配置)";
  if (typeof val === "string") return val === "" ? "(空)" : val;
  if (typeof val === "object") return JSON.stringify(val, null, 2);
  return String(val);
}

function handleUpgrade() {
  const comp = props.component;
  const tpl = latestTemplate.value;
  if (!comp || !tpl || !outdatedInfo.value) return;

  if (upgradeMode.value === "overwrite") {
    // 覆盖全部：保留 id、field、labelChildren（本地可能编辑过标签区），其余用新模板替换
    const preservedId = comp.id;
    const preservedField = comp.field;
    const preservedLabelChildren = (comp as any).labelChildren;
    const newSchema = deepClone(tpl.schema) as any;
    // 清理新 schema 中可能残留的来源字段
    delete newSchema._templateSource;
    delete newSchema._sourceTemplateId;
    // 清空当前组件所有 key，再写入新内容（保持响应式引用不变）
    Object.keys(comp).forEach(k => delete (comp as any)[k]);
    Object.assign(comp, newSchema, {
      id: preservedId,
      field: preservedField || newSchema.field
    });
    // 组件原本有标签区子组件时保留本地的，否则用模板的
    if (preservedLabelChildren) {
      (comp as any).labelChildren = preservedLabelChildren;
    }
  } else {
    // 仅更新勾选的属性（支持嵌套子组件）
    applyDiffEntries(comp, changedProps.value, selectedKeys.value);
  }

  // 更新来源引用为最新版本（仅 ID + 版本号）
  (comp as any)._templateSource = {
    templateId: tpl.id,
    version: tpl.version || 1
  };
  delete (comp as any)._sourceTemplateId;

  designerStore.pushHistory("升级模板");
  ElMessage.success(`已升级至 v${tpl.version}`);
  emit("upgraded");
  emit("close");
}
</script>

<style scoped lang="scss">
.upgrade-info {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: var(--el-color-warning-light-9, #fdf6ec);
  border-radius: 6px;
  font-size: 13px;
  color: var(--el-text-color-primary);

  .upgrade-info-icon {
    color: var(--el-color-warning);
    font-size: 16px;
  }

  .new-version {
    color: var(--el-color-primary);
  }
}

.upgrade-mode {
  margin-top: 14px;
}

.upgrade-hint {
  margin-top: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}

.changed-props {
  margin-top: 10px;
  max-height: 260px;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 8px 12px;

  .changed-prop-item {
    padding: 6px 0;

    & + .changed-prop-item {
      border-top: 1px solid var(--el-border-color-extra-light);
    }

    .node-path {
      color: var(--el-text-color-secondary);
      font-size: 12px;

      &::after {
        content: " / ";
      }
    }

    .kind-tag {
      display: inline-block;
      padding: 0 4px;
      margin-right: 4px;
      border-radius: 3px;
      font-size: 11px;
      line-height: 16px;
      vertical-align: 1px;

      &.kind-added {
        background: var(--el-color-success-light-8, #f0f9eb);
        color: var(--el-color-success, #67c23a);
      }

      &.kind-removed {
        background: var(--el-color-danger-light-8, #fef0f0);
        color: var(--el-color-danger, #f56c6c);
      }
    }
  }

  .prop-diff {
    margin: 4px 0 0 24px;
    font-size: 12px;
    line-height: 18px;
    min-height: 18px;

    .diff-old {
      display: inline-block;
      vertical-align: bottom;
      max-width: 180px;
      min-height: 18px;
      color: var(--el-color-danger);
      text-decoration: line-through;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .diff-arrow {
      margin: 0 6px;
      color: var(--el-text-color-secondary);
    }

    .diff-new {
      display: inline-block;
      vertical-align: bottom;
      max-width: 180px;
      min-height: 18px;
      color: var(--el-color-success);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
}
</style>

<style lang="scss">
/* tooltip 弹出层（teleport 到 body，无法使用 scoped） */
.diff-value-popper.el-popper {
  max-width: 480px;

  .diff-tooltip-pre {
    margin: 0;
    font-family: Consolas, Monaco, monospace;
    font-size: 12px;
    line-height: 1.5;
    white-space: pre-wrap;
    word-break: break-all;
    max-height: 320px;
    overflow-y: auto;
  }
}
</style>
