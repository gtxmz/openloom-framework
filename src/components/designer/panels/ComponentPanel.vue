<template>
  <div class="component-panel">
    <!-- 搜索框 -->
    <div class="panel-search">
      <el-input v-model="searchKeyword" placeholder="搜索组件" :prefix-icon="Search" clearable />
    </div>

    <!-- 组件分组列表 -->
    <el-collapse v-model="activeGroups" class="component-groups">
      <el-collapse-item v-for="group in filteredGroups" :key="group.name" :title="group.name" :name="group.name">
        <draggable
          :list="group.components"
          :group="{ name: 'designer', pull: 'clone', put: false }"
          :sort="false"
          :clone="cloneComponent"
          :move="handleDragMove"
          @end="handleDragEnd"
          item-key="type"
          class="component-list"
        >
          <template #item="{ element }">
            <div class="component-item" :title="`${element.label}（type: ${element.type}）`">
              <Icon :icon="element.icon" width="16" />
              <span class="component-name">{{ element.label }}</span>
              <el-icon
                class="component-type-copy"
                :title="`复制 type：${element.type}`"
                @mousedown.stop
                @click.stop="copyComponentType(element.type)"
              >
                <DocumentCopy />
              </el-icon>
            </div>
          </template>
        </draggable>
      </el-collapse-item>

      <!-- 模板分组 -->
      <el-collapse-item v-if="filteredTemplates.length" title="模板" name="模板">
        <draggable
          :list="filteredTemplates"
          :group="{ name: 'designer', pull: 'clone', put: false }"
          :sort="false"
          :clone="cloneTemplate"
          :move="handleDragMove"
          @end="handleDragEnd"
          item-key="id"
          class="component-list template-list"
        >
          <template #item="{ element }">
            <div class="component-item template-item" :title="element.name">
              <Icon :icon="element.icon" width="16" />
              <span class="component-name">{{ element.name }}</span>
              <span class="template-actions">
                <el-icon title="重命名" @click.stop="handleRenameTemplate(element)"><EditPen /></el-icon>
                <el-icon title="删除" @click.stop="handleDeleteTemplate(element)"><Delete /></el-icon>
              </span>
            </div>
          </template>
        </draggable>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { Search, EditPen, Delete, DocumentCopy } from "@element-plus/icons-vue";
import { ElMessageBox, ElMessage } from "element-plus";
import draggable from "vuedraggable-es";
import { deepClone } from "@/utils/dataUtil";
import { componentRegistry, registryVersion } from "../components";
import { handleDragMove, handleDragEnd } from "../components/dragRules";
import { useDesigner } from "../hooks/useDesigner";
import { useComponentTemplates, type ComponentTemplate } from "../hooks/useComponentTemplates";
import type { ComponentConfigModel, ComponentSchema } from "../types";
import { collectChildArrays, setSlotChildren } from "../utils/componentSlots";
import { instantiateComponent } from "../utils/componentFactory";
import { Icon } from "@iconify/vue/offline";
import { generateCalendarData } from "../utils/calendarUtil";

defineOptions({ name: "ComponentPanel" });

interface ComponentGroup {
  name: string;
  components: ComponentConfigModel[];
}

const designerStore = useDesigner();
const { templateList, removeTemplate, renameTemplate } = useComponentTemplates();
const searchKeyword = ref("");

// 默认展开所有分组（含模板分组）
const activeGroups = ref<string[]>([...componentRegistry.getGroups(), "模板"]);

// 在线组件等运行期注册的分组到达后自动展开
watch(registryVersion, () => {
  const missing = componentRegistry.getGroups().filter(name => !activeGroups.value.includes(name));
  if (missing.length) activeGroups.value.push(...missing);
});

// 按分组获取组件列表（根据设计器平台参数过滤）
const groups = computed<ComponentGroup[]>(() => {
  // 读取版本号以响应运行期注册（在线组件元数据异步到达）
  void registryVersion.value;
  const platform = designerStore.designerPlatform;
  const platformComponents = componentRegistry.getByPlatform(platform);
  // 获取过滤后的分组
  const groupNames = new Set(platformComponents.map(c => c.groupName));
  return Array.from(groupNames).map(name => ({
    name,
    components: platformComponents.filter(c => c.groupName === name)
  }));
});

// 搜索过滤
const filteredGroups = computed(() => {
  if (!searchKeyword.value) return groups.value;
  return groups.value
    .map(g => ({
      ...g,
      components: g.components.filter(c => c.label.includes(searchKeyword.value))
    }))
    .filter(g => g.components.length > 0);
});

// 模板搜索过滤
const filteredTemplates = computed(() => {
  if (!searchKeyword.value) return templateList.value;
  return templateList.value.filter(t => t.name.includes(searchKeyword.value));
});

// 生成随机字段后缀
function generateFieldSuffix(): string {
  return "_" + Math.random().toString(36).substring(2, 8);
}

/** 复制组件 type（用于事件/渲染函数等代码场景引用） */
async function copyComponentType(type: string) {
  try {
    await navigator.clipboard.writeText(type);
    ElMessage.success(`已复制 type：${type}`);
  } catch {
    ElMessage.error("复制失败");
  }
}

/** 组件 Schema 中承载子组件的全部属性（旧版五字段 + 通用 slots） */
// 递归为子组件分配 ID 和字段名（深拷贝避免 props 引用共享）
function assignChildIds(child: any): any {
  const newChild = {
    ...deepClone(child),
    id: designerStore.generateId()
  };
  if (newChild.field) {
    newChild.field = newChild.field + generateFieldSuffix();
  }
  for (const { key, children } of collectChildArrays(newChild)) {
    setSlotChildren(
      newChild,
      key,
      children.map((c: any) => assignChildIds(c))
    );
  }
  return newChild;
}

// 拖拽克隆生成新组件 Schema（defaultSchema 深拷贝 + 子组件 id/字段重分配，统一走公共工厂）
const cloneComponent = (config: ComponentConfigModel) =>
  instantiateComponent(config, {
    idFactory: designerStore.generateId,
    suffixTopField: true,
    device: designerStore.device,
    onCreated: node => {
      // 日历图：拖拽时生成初始数据写入 props，避免渲染时动态生成幽灵数据
      if (node.type === "calendarChart" && node.props) {
        const year = node.props.calendarYear || new Date().getFullYear();
        node.props.seriesData = generateCalendarData(year);
      }
    }
  });

// 拖拽克隆模板（深拷贝模板 schema，重新分配所有 ID 和字段名）
const cloneTemplate = (template: ComponentTemplate) => {
  const schema = {
    ...deepClone(template.schema),
    id: designerStore.generateId(),
    // 记录来源模板 ID + 版本，支持“保存回原模板”和版本过期检测
    _templateSource: {
      templateId: template.id,
      version: template.version || 1
    }
  };
  if (schema.field) {
    schema.field = schema.field + generateFieldSuffix();
  }
  for (const { key, children } of collectChildArrays(schema as ComponentSchema)) {
    setSlotChildren(
      schema as ComponentSchema,
      key,
      children.map((child: any) => assignChildIds(child))
    );
  }
  return schema;
};

// 重命名模板
async function handleRenameTemplate(template: ComponentTemplate) {
  try {
    const { value } = await ElMessageBox.prompt("请输入新名称", "重命名模板", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      inputValue: template.name,
      inputValidator: (val: string) => (val && val.trim() ? true : "名称不能为空")
    });
    renameTemplate(template.id, value.trim());
    ElMessage.success("重命名成功");
  } catch {
    // 用户取消
  }
}

// 删除模板
async function handleDeleteTemplate(template: ComponentTemplate) {
  try {
    await ElMessageBox.confirm(`确定删除模板「${template.name}」？`, "删除模板", {
      confirmButtonText: "删除",
      cancelButtonText: "取消",
      type: "warning"
    });
    removeTemplate(template.id);
    ElMessage.success("删除成功");
  } catch {
    // 用户取消
  }
}
</script>

<style scoped lang="scss">
.component-panel {
  height: 100%;
  display: flex;
  flex-direction: column;

  .panel-search {
    padding: 12px;
  }

  .component-groups {
    flex: 1;
    overflow-y: auto;
  }

  .component-list {
    display: grid;
    /* minmax(0, 1fr) 让列宽只由面板宽度决定，不被长组件名的最小内容宽度撑开 */
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    padding: 0 12px;
  }

  .component-item {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 6px 8px;
    border-radius: 4px;
    border: 1px solid #e4e7ed;
    cursor: grab;
    background: #fff;
    transition: all 0.2s;
    color: #606266;

    > :first-child {
      flex-shrink: 0;
    }

    &:hover {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
    }
  }

  .component-icon {
    font-size: 16px;
    flex-shrink: 0;
    color: #606266;
  }

  .component-name {
    font-size: 14px;
    flex: 1;
    min-width: 0;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .component-type-copy {
    display: none;
    flex-shrink: 0;
    font-size: 14px;
    color: var(--el-text-color-secondary, #909399);
    cursor: pointer;

    &:hover {
      color: var(--el-color-primary);
    }
  }

  .component-item:hover .component-type-copy {
    display: inline-flex;
  }

  .template-item {
    .template-actions {
      display: none;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;

      .el-icon {
        font-size: 13px;
        cursor: pointer;
        color: var(--el-text-color-secondary, #909399);

        &:hover {
          color: var(--el-color-primary);
        }

        &:last-child:hover {
          color: var(--el-color-danger);
        }
      }
    }

    &:hover .template-actions {
      display: inline-flex;
    }
  }
}
:deep(.el-collapse-item__title) {
  margin-left: 10px;
}
</style>
