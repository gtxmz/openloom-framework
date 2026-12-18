<template>
  <div class="tabbar-items-editor">
    <!-- tabbar-items 标签栏标签项编辑器 -->
    <div v-for="(item, index) in modelValue || []" :key="index" class="tabbar-item-entry">
      <div class="tabbar-item-fields">
        <el-input
          :model-value="item.text"
          placeholder="标题文字"
          size="small"
          @update:model-value="updateTabbarItem(config.name, index, 'text', $event)"
        />
        <SelectIcon
          :icon-value="item.icon"
          placeholder="选择图标（支持 iconify、Vant 与自定义 SVG）"
          :platform="designerStore.designerPlatform"
          size="small"
          @update:icon-value="updateTabbarItem(config.name, index, 'icon', $event)"
        />
        <el-input
          :model-value="item.route"
          placeholder="跳转路由（选填，如 /home）"
          size="small"
          clearable
          @update:model-value="updateTabbarItem(config.name, index, 'route', $event)"
        />
      </div>
      <div class="tabbar-item-actions">
        <el-button
          :icon="Top"
          circle
          size="small"
          :disabled="index === 0"
          @click="moveTabbarItem(config.name, index, -1)"
        />
        <el-button
          :icon="Bottom"
          circle
          size="small"
          :disabled="index === (modelValue || []).length - 1"
          @click="moveTabbarItem(config.name, index, 1)"
        />
        <el-button :icon="Delete" circle size="small" type="danger" @click="removeTabbarItem(config.name, index)" />
      </div>
    </div>
    <el-button size="small" @click="addTabbarItem(config.name)">+ 添加标签</el-button>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "tabbar-items" 分支（模板 L686-728 + script 辅助方法 L1926-1954）
// 控件实例与单个 config 绑定：列表读取沿用原式（modelValue 等价原 componentProps[config.name]，空值回退 []），
// 列表项增删改移为原面板级函数原样迁移，写值由原 onPropChange 收口改为 emit("update:modelValue") 由 AttributePanel 收口
import { Top, Bottom, Delete } from "@element-plus/icons-vue";
import SelectIcon from "@/components/SelectIcon/index.vue";
import { useDesigner } from "../../hooks/useDesigner";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "TabbarItemsPropEditor" });

const props = defineProps<PropEditorProps>();

const designerStore = useDesigner();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// ---- tabbar-items 标签栏标签项编辑器辅助方法 ----
function addTabbarItem(propName: string) {
  const list = [...(props.modelValue || [])];
  list.push({ text: "", icon: "", route: "" });
  emit("update:modelValue", list);
}

function removeTabbarItem(propName: string, index: number | string) {
  const list = [...(props.modelValue || [])];
  list.splice(Number(index), 1);
  emit("update:modelValue", list);
}

function updateTabbarItem(propName: string, index: number | string, field: string, value: string) {
  const idx = Number(index);
  const list = (props.modelValue || []).map((item: any, i: number) =>
    i === idx ? { ...item, [field]: value } : item
  );
  emit("update:modelValue", list);
}

function moveTabbarItem(propName: string, index: number | string, direction: number) {
  const list = [...(props.modelValue || [])];
  const idx = Number(index);
  const targetIndex = idx + direction;
  if (targetIndex < 0 || targetIndex >= list.length) return;
  [list[idx], list[targetIndex]] = [list[targetIndex], list[idx]];
  emit("update:modelValue", list);
}
</script>

<style scoped lang="scss">
.tabbar-items-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .tabbar-item-entry {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    background: #fafafa;

    .tabbar-item-fields {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .tabbar-item-actions {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      flex-shrink: 0;

      .el-button {
        width: 28px;
        height: 28px;
        margin: 0;
      }
    }
  }
}
</style>
