<template>
  <div class="style-panel">
    <el-form label-position="top" size="small">
      <!-- 盒模型可视化图 (Chrome DevTools 风格) -->
      <div class="box-model-section">
        <div class="section-title">盒模型</div>
        <div class="box-model-diagram">
          <!-- Margin bands -->
          <div class="diagram-band margin-band-top">
            <span class="diagram-layer-label">外边距</span>
            <input
              class="diagram-value"
              type="text"
              :value="styleValues.marginTop"
              placeholder="0"
              @change="onDiagramChange('marginTop', $event)"
            />
          </div>
          <div class="diagram-band margin-band-left">
            <input
              class="diagram-value"
              type="text"
              :value="styleValues.marginLeft"
              placeholder="0"
              @change="onDiagramChange('marginLeft', $event)"
            />
          </div>
          <div class="diagram-band margin-band-right">
            <input
              class="diagram-value"
              type="text"
              :value="styleValues.marginRight"
              placeholder="0"
              @change="onDiagramChange('marginRight', $event)"
            />
          </div>
          <div class="diagram-band margin-band-bottom">
            <input
              class="diagram-value"
              type="text"
              :value="styleValues.marginBottom"
              placeholder="0"
              @change="onDiagramChange('marginBottom', $event)"
            />
          </div>

          <!-- Diagram inner content (border + padding + content) -->
          <div class="diagram-content">
            <!-- Border bands -->
            <div class="diagram-band border-band-top">
              <span class="diagram-layer-label">边框</span>
              <input
                class="diagram-value"
                type="text"
                :value="styleValues.borderTopWidth"
                placeholder="0"
                @change="onDiagramChange('borderTopWidth', $event)"
              />
            </div>
            <div class="diagram-band border-band-left">
              <input
                class="diagram-value"
                type="text"
                :value="styleValues.borderLeftWidth"
                placeholder="0"
                @change="onDiagramChange('borderLeftWidth', $event)"
              />
            </div>
            <div class="diagram-band border-band-right">
              <input
                class="diagram-value"
                type="text"
                :value="styleValues.borderRightWidth"
                placeholder="0"
                @change="onDiagramChange('borderRightWidth', $event)"
              />
            </div>
            <div class="diagram-band border-band-bottom">
              <input
                class="diagram-value"
                type="text"
                :value="styleValues.borderBottomWidth"
                placeholder="0"
                @change="onDiagramChange('borderBottomWidth', $event)"
              />
            </div>

            <!-- Padding bands -->
            <div class="diagram-band padding-band-top">
              <span class="diagram-layer-label">内边距</span>
              <input
                class="diagram-value"
                type="text"
                :value="styleValues.paddingTop"
                placeholder="0"
                @change="onDiagramChange('paddingTop', $event)"
              />
            </div>
            <div class="diagram-band padding-band-left">
              <input
                class="diagram-value"
                type="text"
                :value="styleValues.paddingLeft"
                placeholder="0"
                @change="onDiagramChange('paddingLeft', $event)"
              />
            </div>
            <div class="diagram-band padding-band-right">
              <input
                class="diagram-value"
                type="text"
                :value="styleValues.paddingRight"
                placeholder="0"
                @change="onDiagramChange('paddingRight', $event)"
              />
            </div>
            <div class="diagram-band padding-band-bottom">
              <input
                class="diagram-value"
                type="text"
                :value="styleValues.paddingBottom"
                placeholder="0"
                @change="onDiagramChange('paddingBottom', $event)"
              />
            </div>

            <!-- Content area -->
            <div class="diagram-content-area">
              <input
                class="diagram-value diagram-value-content"
                type="text"
                :value="styleValues.width"
                placeholder="auto"
                @change="onDiagramChange('width', $event)"
              />
              <span class="diagram-times">×</span>
              <input
                class="diagram-value diagram-value-content"
                type="text"
                :value="styleValues.height"
                placeholder="auto"
                @change="onDiagramChange('height', $event)"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 背景与颜色 -->
      <div class="section">
        <div class="section-title">背景与颜色</div>
        <el-form-item label="背景色">
          <el-color-picker
            :model-value="styleValues.backgroundColor"
            show-alpha
            @update:model-value="onStyleChange('backgroundColor', $event)"
          />
        </el-form-item>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="字体颜色">
              <el-color-picker :model-value="styleValues.color" @update:model-value="onStyleChange('color', $event)" />
            </el-form-item>
          </el-col>
        </el-row>
      </div>

      <!-- 字体 -->
      <div class="section">
        <div class="section-title">字体</div>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="字体大小">
              <el-input
                :model-value="lengthDrafts.fontSize"
                placeholder="如: 14px"
                @focus="onLengthFocus('fontSize')"
                @update:model-value="onLengthInput('fontSize', $event)"
                @blur="onLengthBlur('fontSize')"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="字体粗细">
              <el-select
                :model-value="styleValues.fontWeight"
                placeholder="请选择"
                clearable
                @update:model-value="onStyleChange('fontWeight', $event)"
              >
                <el-option label="正常 (normal)" value="normal" />
                <el-option label="粗体 (bold)" value="bold" />
                <el-option label="100" value="100" />
                <el-option label="200" value="200" />
                <el-option label="300" value="300" />
                <el-option label="400" value="400" />
                <el-option label="500" value="500" />
                <el-option label="600" value="600" />
                <el-option label="700" value="700" />
                <el-option label="800" value="800" />
                <el-option label="900" value="900" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="文本对齐">
          <el-radio-group :model-value="styleValues.textAlign ?? ''" @update:model-value="onStyleChange('textAlign', $event)">
            <el-radio-button value="">默认</el-radio-button>
            <el-radio-button value="left">左对齐</el-radio-button>
            <el-radio-button value="center">居中</el-radio-button>
            <el-radio-button value="right">右对齐</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="行高">
              <el-input
                :model-value="styleValues.lineHeight"
                placeholder="1.5 或 20px"
                @update:model-value="onStyleChange('lineHeight', $event)"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="字间距">
              <el-input
                :model-value="lengthDrafts.letterSpacing"
                placeholder="1px"
                @focus="onLengthFocus('letterSpacing')"
                @update:model-value="onLengthInput('letterSpacing', $event)"
                @blur="onLengthBlur('letterSpacing')"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="文本装饰">
              <el-select
                :model-value="styleValues.textDecoration"
                placeholder="请选择"
                clearable
                @update:model-value="onStyleChange('textDecoration', $event)"
              >
                <el-option label="无 (none)" value="none" />
                <el-option label="下划线 (underline)" value="underline" />
                <el-option label="删除线 (line-through)" value="line-through" />
                <el-option label="上划线 (overline)" value="overline" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="文本转换">
              <el-select
                :model-value="styleValues.textTransform"
                placeholder="请选择"
                clearable
                @update:model-value="onStyleChange('textTransform', $event)"
              >
                <el-option label="无 (none)" value="none" />
                <el-option label="大写 (uppercase)" value="uppercase" />
                <el-option label="小写 (lowercase)" value="lowercase" />
                <el-option label="首字母大写 (capitalize)" value="capitalize" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="空白处理">
              <el-select
                :model-value="styleValues.whiteSpace"
                placeholder="请选择"
                clearable
                @update:model-value="onStyleChange('whiteSpace', $event)"
              >
                <el-option label="正常 (normal)" value="normal" />
                <el-option label="不换行 (nowrap)" value="nowrap" />
                <el-option label="保留 (pre)" value="pre" />
                <el-option label="保留换行 (pre-wrap)" value="pre-wrap" />
                <el-option label="合并空格 (pre-line)" value="pre-line" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="断词">
              <el-select
                :model-value="styleValues.wordBreak"
                placeholder="请选择"
                clearable
                @update:model-value="onStyleChange('wordBreak', $event)"
              >
                <el-option label="正常 (normal)" value="normal" />
                <el-option label="任意断 (break-all)" value="break-all" />
                <el-option label="不断 (keep-all)" value="keep-all" />
                <el-option label="单词断 (break-word)" value="break-word" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="文本溢出">
          <el-select
            :model-value="styleValues.textOverflow"
            placeholder="请选择"
            clearable
            @update:model-value="onStyleChange('textOverflow', $event)"
          >
            <el-option label="裁剪 (clip)" value="clip" />
            <el-option label="省略号 (ellipsis)" value="ellipsis" />
          </el-select>
        </el-form-item>
      </div>

      <!-- 边框与圆角 -->
      <div class="section">
        <div class="section-title">边框与圆角</div>
        <el-form-item label="圆角">
          <el-input
            :model-value="lengthDrafts.borderRadius"
            placeholder="如: 4px"
            @focus="onLengthFocus('borderRadius')"
            @update:model-value="onLengthInput('borderRadius', $event)"
            @blur="onLengthBlur('borderRadius')"
          />
        </el-form-item>
        <el-form-item label="快捷边框">
          <el-input
            :model-value="lengthDrafts.border"
            placeholder="如: 1px solid #ccc（同时设置四边）"
            @focus="onLengthFocus('border')"
            @update:model-value="onLengthInput('border', $event)"
            @blur="onLengthBlur('border')"
          />
        </el-form-item>
        <el-form-item label="边框样式（上 / 右 / 下 / 左）">
          <div class="diagram-flex-row">
            <el-select
              :model-value="styleValues.borderTopStyle"
              placeholder="solid"
              clearable
              @update:model-value="onStyleChange('borderTopStyle', $event)"
            >
              <el-option v-for="opt in borderStyleOptions" :key="opt" :label="opt" :value="opt" />
            </el-select>
            <el-select
              :model-value="styleValues.borderRightStyle"
              placeholder="solid"
              clearable
              @update:model-value="onStyleChange('borderRightStyle', $event)"
            >
              <el-option v-for="opt in borderStyleOptions" :key="opt" :label="opt" :value="opt" />
            </el-select>
            <el-select
              :model-value="styleValues.borderBottomStyle"
              placeholder="solid"
              clearable
              @update:model-value="onStyleChange('borderBottomStyle', $event)"
            >
              <el-option v-for="opt in borderStyleOptions" :key="opt" :label="opt" :value="opt" />
            </el-select>
            <el-select
              :model-value="styleValues.borderLeftStyle"
              placeholder="solid"
              clearable
              @update:model-value="onStyleChange('borderLeftStyle', $event)"
            >
              <el-option v-for="opt in borderStyleOptions" :key="opt" :label="opt" :value="opt" />
            </el-select>
          </div>
        </el-form-item>
        <el-form-item label="边框颜色（上 / 右 / 下 / 左）">
          <div class="diagram-flex-row">
            <el-color-picker
              :model-value="styleValues.borderTopColor"
              show-alpha
              @update:model-value="onStyleChange('borderTopColor', $event)"
            />
            <el-color-picker
              :model-value="styleValues.borderRightColor"
              show-alpha
              @update:model-value="onStyleChange('borderRightColor', $event)"
            />
            <el-color-picker
              :model-value="styleValues.borderBottomColor"
              show-alpha
              @update:model-value="onStyleChange('borderBottomColor', $event)"
            />
            <el-color-picker
              :model-value="styleValues.borderLeftColor"
              show-alpha
              @update:model-value="onStyleChange('borderLeftColor', $event)"
            />
          </div>
        </el-form-item>
      </div>

      <!-- 布局 -->
      <div class="section">
        <div class="section-title">布局</div>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="盒模型">
              <el-select
                :model-value="styleValues.boxSizing"
                placeholder="请选择"
                clearable
                @update:model-value="onStyleChange('boxSizing', $event)"
              >
                <el-option label="content-box" value="content-box" />
                <el-option label="border-box" value="border-box" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="溢出">
              <el-select
                :model-value="styleValues.overflow"
                placeholder="请选择"
                clearable
                @update:model-value="onStyleChange('overflow', $event)"
              >
                <el-option label="可见 (visible)" value="visible" />
                <el-option label="隐藏 (hidden)" value="hidden" />
                <el-option label="滚动 (scroll)" value="scroll" />
                <el-option label="自动 (auto)" value="auto" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="盒子阴影">
          <el-input
            :model-value="lengthDrafts.boxShadow"
            placeholder="0 2px 4px rgba(0,0,0,0.1)"
            @focus="onLengthFocus('boxShadow')"
            @update:model-value="onLengthInput('boxShadow', $event)"
            @blur="onLengthBlur('boxShadow')"
          />
        </el-form-item>
        <el-form-item label="透明度">
          <div style="width: 100%; padding-right: 15px; padding-left: 15px">
            <el-slider
              :model-value="toNum(styleValues.opacity) ?? 1"
              :min="0"
              :max="1"
              :step="0.1"
              @update:model-value="onStyleChange('opacity', $event)"
            />
          </div>
        </el-form-item>
        <el-form-item label="鼠标样式">
          <el-select
            :model-value="styleValues.cursor"
            placeholder="请选择"
            clearable
            filterable
            @update:model-value="onStyleChange('cursor', $event)"
          >
            <el-option v-for="opt in cursorOptions" :key="opt" :label="opt" :value="opt" />
          </el-select>
        </el-form-item>
      </div>

      <!-- 网格（仅在网格容器内显示） -->
      <div v-if="isInGridContainer" class="section">
        <div class="section-title">网格</div>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="起始列">
              <el-input-number
                v-model="styleValues.gridColumnStart"
                :min="1"
                :controls="false"
                placeholder="自动"
                clearable
                @change="val => onStyleChange('gridColumnStart', val ? String(val) : '')"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="起始行">
              <el-input-number
                v-model="styleValues.gridRowStart"
                :min="1"
                :controls="false"
                placeholder="自动"
                clearable
                @change="val => onStyleChange('gridRowStart', val ? String(val) : '')"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="列跨度">
              <el-input-number
                v-model="styleValues.gridColumn"
                :min="1"
                :controls="false"
                placeholder="如: 2"
                clearable
                @change="val => onStyleChange('gridColumn', val ? `span ${val}` : '')"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="行跨度">
              <el-input-number
                v-model="styleValues.gridRow"
                :min="1"
                :controls="false"
                placeholder="如: 2"
                clearable
                @change="val => onStyleChange('gridRow', val ? `span ${val}` : '')"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="列对齐">
              <el-select
                :model-value="styleValues.justifySelf"
                placeholder="默认"
                clearable
                @update:model-value="onStyleChange('justifySelf', $event)"
              >
                <el-option label="默认" value="" />
                <el-option label="拉伸" value="stretch" />
                <el-option label="起始" value="start" />
                <el-option label="居中" value="center" />
                <el-option label="末尾" value="end" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="行对齐">
              <el-select
                :model-value="styleValues.alignSelf"
                placeholder="默认"
                clearable
                @update:model-value="onStyleChange('alignSelf', $event)"
              >
                <el-option label="默认" value="" />
                <el-option label="拉伸" value="stretch" />
                <el-option label="起始" value="start" />
                <el-option label="居中" value="center" />
                <el-option label="末尾" value="end" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
      </div>

      <!-- 定位 -->
      <div class="section">
        <div class="section-title">定位</div>
        <el-row :gutter="8">
          <el-col :span="12">
            <el-form-item label="定位方式">
              <el-select
                :model-value="styleValues.position"
                placeholder="请选择"
                clearable
                @update:model-value="onStyleChange('position', $event)"
              >
                <el-option label="静态 (static)" value="static" />
                <el-option label="相对 (relative)" value="relative" />
                <el-option label="绝对 (absolute)" value="absolute" />
                <el-option label="固定 (fixed)" value="fixed" />
                <el-option label="粘性 (sticky)" value="sticky" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="层级 (zIndex)">
              <el-input-number
                :model-value="toNum(styleValues.zIndex)"
                controls-position="right"
                :step="1"
                placeholder="auto"
                @update:model-value="onStyleChange('zIndex', $event ?? '')"
              />
            </el-form-item>
          </el-col>
        </el-row>
      </div>

      <!-- 组件自定义样式（由在线组件元数据 styleConfigs 驱动） -->
      <div v-if="customStyleConfigs.length" class="section">
        <div class="section-title">组件自定义样式</div>
        <el-form-item v-for="config in customStyleConfigs" :key="config.name" :label="config.label">
          <template v-if="config.tips" #label>
            <span class="icon-container">
              {{ config.label }}
              <IconHelp>{{ config.tips }}</IconHelp>
            </span>
          </template>
          <component
            :is="getPropEditor(config.type) ?? UnknownPropEditor"
            :config="styleEditorConfig(config)"
            :model-value="customStyleValue(config)"
            :all-props="customStyleAllProps(config)"
            @update:model-value="onCustomStyleChange(config, $event)"
          />
          <div v-if="config.description" class="custom-style-desc">{{ config.description }}</div>
        </el-form-item>
        <div v-if="unsupportedStyleConfigs.length" class="custom-style-tip">
          以下样式项需要对象/代码类值，不能直接写入 CSS，已跳过：
          <code v-for="item in unsupportedStyleConfigs" :key="item.name">{{ item.name }}</code>
        </div>
      </div>

      <!-- 自定义 CSS -->
      <el-collapse v-model="customCSSCollapse" class="custom-css-collapse">
        <el-collapse-item title="自定义 CSS" name="customCSS">
          <div class="custom-css-editor">
            <el-input
              v-model="customCSS"
              type="textarea"
              :rows="6"
              placeholder="输入自定义 CSS 属性，如：&#10;display: flex;&#10;flex-direction: column;&#10;transition: all 0.3s;"
              @change="onCustomCSSChange"
            />
            <div class="custom-css-hint">每行一个 CSS 属性，如：color: red;（属性名自动转为 camelCase 写入样式）</div>
          </div>
        </el-collapse-item>
      </el-collapse>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import IconHelp from "@/components/IconHelp/index.vue";
import { useDesigner } from "../hooks/useDesigner";
import { normalizeLengthUnit, normalizeShorthandLengthUnits, parseNumericLength } from "../utils/styleUnits";
import UnknownPropEditor from "./propEditors/UnknownPropEditor.vue";
import { getPropEditor } from "./propEditors/registry";
import { componentRegistry } from "../components";
import type { PropConfigItem } from "../types";

defineOptions({ name: "StylePanel" });

const designerStore = useDesigner();

const selectedComponent = computed(() => designerStore.selectedComponent);

// 当前组件的样式值
const styleValues = computed<Record<string, any>>(() => {
  const style = selectedComponent.value?.style ?? {};
  // gridColumn / gridRow 存储为 "span N" 字符串，UI 需要数字，做反向解析
  return {
    ...style,
    gridColumn: style.gridColumn ? parseInt(String(style.gridColumn).replace("span ", "")) || undefined : undefined,
    gridRow: style.gridRow ? parseInt(String(style.gridRow).replace("span ", "")) || undefined : undefined,
    gridColumnStart: style.gridColumnStart ? parseInt(String(style.gridColumnStart)) || undefined : undefined,
    gridRowStart: style.gridRowStart ? parseInt(String(style.gridRowStart)) || undefined : undefined
  };
});

/** 当前选中组件是否位于网格容器内（控制网格配置项的显示） */
const isInGridContainer = computed(() => {
  if (!selectedComponent.value) return false;
  const path = designerStore.findComponentPath(selectedComponent.value.id);
  if (!path || path.length < 2) return false;
  const parent = path[path.length - 2];
  return parent.type === "grid";
});

/** 边框样式可选项 */
const borderStyleOptions = ["none", "solid", "dashed", "dotted", "double", "groove", "ridge", "inset", "outset"];

/** 鼠标样式可选项 */
const cursorOptions = [
  "default",
  "pointer",
  "move",
  "text",
  "not-allowed",
  "crosshair",
  "help",
  "wait",
  "progress",
  "grab",
  "grabbing",
  "col-resize",
  "row-resize",
  "n-resize",
  "s-resize",
  "e-resize",
  "w-resize",
  "ne-resize",
  "nw-resize",
  "se-resize",
  "sw-resize",
  "zoom-in",
  "zoom-out"
];

/** 需要补默认长度单位的样式属性；行高不在此列（无单位是合法的倍数语义，如 1.5 = 1.5 倍） */
const LENGTH_STYLE_KEYS = ["fontSize", "letterSpacing", "borderRadius", "border", "boxShadow"];
const SINGLE_LENGTH_STYLE_KEYS = new Set(["fontSize", "letterSpacing"]);
const SHORTHAND_LENGTH_STYLE_KEYS = new Set(["borderRadius", "border", "boxShadow"]);

// 长度输入草稿：输入过程中展示原始文本，避免即时补单位打断连续输入（输入 1 变成 1px 后无法继续输 6）
const lengthDrafts = reactive<Record<string, string>>({});
const lengthEditing = new Set<string>();

watch(
  () => LENGTH_STYLE_KEYS.map(key => styleValues.value[key]),
  values => {
    values.forEach((val, index) => {
      const key = LENGTH_STYLE_KEYS[index];
      if (!lengthEditing.has(key)) lengthDrafts[key] = val ?? "";
    });
  },
  { immediate: true }
);

watch(
  () => selectedComponent.value?.id,
  () => {
    lengthEditing.clear();
    for (const key of LENGTH_STYLE_KEYS) {
      lengthDrafts[key] = styleValues.value[key] ?? "";
    }
  }
);

function onLengthFocus(key: string) {
  lengthEditing.add(key);
}

function onLengthInput(key: string, value: string) {
  lengthDrafts[key] = value;
  onStyleChange(key, value);
}

function onLengthBlur(key: string) {
  lengthEditing.delete(key);
  lengthDrafts[key] = styleValues.value[key] ?? "";
}

/** 更新样式属性 */
function onStyleChange(name: string, value: any) {
  if (!selectedComponent.value) return;
  if (value !== "" && value !== null && value !== undefined) {
    if (SINGLE_LENGTH_STYLE_KEYS.has(name)) {
      value = normalizeLengthUnit(value);
    } else if (SHORTHAND_LENGTH_STYLE_KEYS.has(name)) {
      value = normalizeShorthandLengthUnits(value);
    }
  }
  // 空值移除该属性
  const styleUpdate: Record<string, any> = {};
  if (value === "" || value === null || value === undefined) {
    // 获取当前样式并移除该属性
    const currentStyle = { ...(selectedComponent.value.style ?? {}) };
    delete currentStyle[name];
    selectedComponent.value.style = currentStyle;
    designerStore.isDirty = true;
    designerStore.pushHistory("更新组件样式");
  } else {
    styleUpdate[name] = value;
    designerStore.updateComponentStyle(selectedComponent.value.id, styleUpdate);
  }
}

/** 将任意值转换为数字，无效或空时返回 undefined（供 el-input-number / el-slider 使用，避免类型告警） */
function toNum(val: any): number | undefined {
  if (val === "" || val === null || val === undefined) return undefined;
  const n = Number(val);
  return Number.isNaN(n) ? undefined : n;
}

// ============ 组件自定义样式（在线组件元数据 styleConfigs） ============

/** 可直接写入 schema.style 的标量样式控件类型 */
const CUSTOM_STYLE_TYPES = new Set<string>([
  "input",
  "textarea",
  "number",
  "slider",
  "color",
  "switch",
  "select",
  "radio",
  "checkbox",
  "year",
  "icon",
  "style-object"
]);

/** style-object 编辑器需要读取整份样式对象，用内部键名避免与真实 CSS 属性冲突 */
const STYLE_OBJECT_KEY = "__onlineStyleObject__";

function platformMatch(config: PropConfigItem, platform: string): boolean {
  if (platform === "all") return !config.platform;
  return !config.platform || config.platform.includes(platform as any);
}

const customStyleConfigs = computed<PropConfigItem[]>(() => {
  if (!selectedComponent.value) return [];
  const registered = componentRegistry.get(selectedComponent.value.type, designerStore.designerPlatform);
  const platform = designerStore.designerPlatform;
  return (registered?.styleConfigs ?? []).filter(
    config => CUSTOM_STYLE_TYPES.has(config.type) && platformMatch(config, platform)
  );
});

const unsupportedStyleConfigs = computed<PropConfigItem[]>(() => {
  if (!selectedComponent.value) return [];
  const registered = componentRegistry.get(selectedComponent.value.type, designerStore.designerPlatform);
  const platform = designerStore.designerPlatform;
  return (registered?.styleConfigs ?? []).filter(
    config => !CUSTOM_STYLE_TYPES.has(config.type) && platformMatch(config, platform)
  );
});

/** style-object 复用整份样式对象，其余配置按 name 直接映射 schema.style */
function styleEditorConfig(config: PropConfigItem): PropConfigItem {
  return config.type === "style-object" ? { ...config, name: STYLE_OBJECT_KEY } : config;
}

function customStyleValue(config: PropConfigItem): any {
  if (!selectedComponent.value) return undefined;
  if (config.type === "style-object") return selectedComponent.value.style ?? {};
  const raw = selectedComponent.value.style?.[config.name];
  const value = raw === undefined ? config.defaultValue : raw;
  // 写入时拼过单位（styleUnit 或平台自动补 px），数字控件回显必须剥掉单位
  if (config.type === "number" || config.type === "slider") {
    const parsed = parseNumericLength(value);
    if (parsed !== undefined) return parsed;
  }
  return value;
}

function customStyleAllProps(config: PropConfigItem): Record<string, any> {
  if (config.type === "style-object") {
    return { [STYLE_OBJECT_KEY]: selectedComponent.value?.style ?? {} };
  }
  return selectedComponent.value?.style ?? {};
}

function onCustomStyleChange(config: PropConfigItem, value: any) {
  if (config.type === "style-object") {
    onStylePatch(value);
    return;
  }
  if (value === "" || value === null || value === undefined) {
    onStyleChange(config.name, "");
    return;
  }
  if (config.styleUnit && (config.type === "number" || config.type === "slider")) {
    onStyleChange(config.name, `${value}${config.styleUnit}`);
    return;
  }
  onStyleChange(config.name, value);
}

/** 整体替换样式对象：删除空值键，保留对象类控件的增删语义 */
function onStylePatch(patch: Record<string, any>) {
  const comp = selectedComponent.value;
  if (!comp) return;
  const next: Record<string, any> = {};
  for (const [key, val] of Object.entries(patch ?? {})) {
    if (val !== "" && val !== null && val !== undefined) next[key] = val;
  }
  comp.style = next;
  designerStore.isDirty = true;
  designerStore.pushHistory("更新组件样式");
}

/** 盒模型图的输入变更处理：纯数字自动补 px 单位 */
function onDiagramChange(name: string, event: Event) {
  const value = (event.target as HTMLInputElement).value.trim();
  const finalValue = value ? normalizeLengthUnit(value) : "";
  onStyleChange(name, finalValue);

  // 设置边框宽度为非 0 值时，若对应边框样式为空则自动设为 solid
  const borderStyleMap: Record<string, string> = {
    borderTopWidth: "borderTopStyle",
    borderRightWidth: "borderRightStyle",
    borderBottomWidth: "borderBottomStyle",
    borderLeftWidth: "borderLeftStyle"
  };
  const styleName = borderStyleMap[name];
  if (styleName && finalValue && finalValue !== "0" && finalValue !== "0px") {
    const currentStyle = selectedComponent.value?.style ?? {};
    if (!currentStyle[styleName]) {
      onStyleChange(styleName, "solid");
    }
  }
}

// ============ 自定义 CSS ============
const customCSS = ref("");
const customCSSKeys = ref<string[]>([]);
const customCSSCollapse = ref<string[]>(["customCSS"]);

/** camelCase → kebab-case */
function toKebabCase(prop: string): string {
  return prop.replace(/[A-Z]/g, m => "-" + m.toLowerCase());
}

/** kebab-case → camelCase */
function toCamelCase(prop: string): string {
  return prop.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

/**
 * 有独立 UI 控件的样式属性名集合。
 * 这些属性有专属输入控件，其值不回填到「自定义 CSS」文本框中，
 * 自定义 CSS 文本框仅展示由用户手动输入的、非 UI 控件的属性。
 */
const UI_CONTROLLED_KEYS = new Set<string>([
  "width",
  "height",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "backgroundColor",
  "color",
  "fontSize",
  "fontWeight",
  "textAlign",
  "lineHeight",
  "letterSpacing",
  "textDecoration",
  "textTransform",
  "whiteSpace",
  "wordBreak",
  "textOverflow",
  "borderRadius",
  "border",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderTopStyle",
  "borderRightStyle",
  "borderBottomStyle",
  "borderLeftStyle",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "boxSizing",
  "overflow",
  "boxShadow",
  "opacity",
  "cursor",
  "position",
  "zIndex",
  "gridColumn",
  "gridRow",
  "gridColumnStart",
  "gridRowStart",
  "justifySelf",
  "alignSelf"
]);

/** 从当前组件样式中反向生成自定义 CSS 文本（仅非 UI 控件属性） */
function syncCustomCSSFromStyle() {
  const style = styleValues.value ?? {};
  const lines: string[] = [];
  const keys: string[] = [];
  for (const [camelKey, val] of Object.entries(style)) {
    if (UI_CONTROLLED_KEYS.has(camelKey)) continue;
    if (val === "" || val === null || val === undefined) continue;
    lines.push(`${toKebabCase(camelKey)}: ${val};`);
    keys.push(camelKey);
  }
  customCSS.value = lines.join("\n");
  customCSSKeys.value = keys;
}

/** 自定义 CSS 文本变更：解析为 key-value 并写入 style */
function onCustomCSSChange(value: string) {
  if (!selectedComponent.value) return;

  if (!value || !value.trim()) {
    // 清空时，删除之前由自定义 CSS 设置的所有属性
    customCSSKeys.value.forEach(key => onStyleChange(key, ""));
    customCSSKeys.value = [];
    return;
  }

  const lines = value.split("\n").filter(l => l.trim());
  const newKeys: string[] = [];

  lines.forEach(line => {
    // 解析 "property: value;" 格式
    const match = line.match(/^\s*([\w-]+)\s*:\s*(.+?)\s*;?\s*$/);
    if (match) {
      const [, prop, val] = match;
      // 转换 kebab-case 为 camelCase
      const camelProp = toCamelCase(prop);
      onStyleChange(camelProp, val);
      newKeys.push(camelProp);
    }
  });

  // 删除不再存在的旧属性
  const removedKeys = customCSSKeys.value.filter(k => !newKeys.includes(k));
  removedKeys.forEach(key => onStyleChange(key, ""));

  customCSSKeys.value = newKeys;
}

// 选中组件变化时同步自定义 CSS 文本
watch(
  () => selectedComponent.value?.id,
  () => syncCustomCSSFromStyle(),
  { immediate: true }
);
</script>

<style scoped lang="scss">
.style-panel {
  padding: 0 4px;

  .section {
    margin-bottom: 16px;

    .section-title {
      font-size: 13px;
      font-weight: 500;
      color: #606266;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f0f0f0;
    }
  }

  .custom-style-desc {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
    white-space: normal;
  }

  .custom-style-tip {
    padding: 6px 8px;
    border-radius: 4px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-lighter);

    code {
      margin-left: 4px;
      padding: 1px 5px;
      border-radius: 3px;
      background: var(--el-fill-color-light);
    }
  }

  :deep(.el-form-item) {
    margin-bottom: 12px;

    .el-form-item__label {
      font-size: 12px;
      color: #606266;
      padding-bottom: 4px;
    }
  }

  :deep(.el-color-picker) {
    width: 100%;

    .el-color-picker__trigger {
      width: 100%;
    }
  }

  /* ========== 盒模型可视化图 ========== */
  .box-model-section {
    margin-bottom: 16px;

    .section-title {
      font-size: 13px;
      font-weight: 500;
      color: #606266;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f0f0f0;
    }
  }

  .box-model-diagram {
    position: relative;
    width: 100%;
    user-select: none;
    margin-bottom: 8px;
    padding: 24px 24px;
    box-sizing: border-box;
  }

  .diagram-band {
    position: absolute;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
  }

  .diagram-layer-label {
    position: absolute;
    top: 2px;
    left: 4px;
    font-size: 10px;
    color: rgba(0, 0, 0, 0.4);
    pointer-events: none;
    letter-spacing: 0.5px;
    z-index: 0;
    white-space: nowrap;
  }

  .diagram-value {
    position: relative;
    z-index: 5;
    width: 22px;
    max-width: 100%;
    text-align: center;
    border: none;
    background: transparent;
    font-size: 11px;
    font-family: "SF Mono", "Monaco", "Menlo", "Consolas", monospace;
    color: #333;
    padding: 1px 0;
    border-radius: 3px;
    outline: none;
    overflow: hidden;
    transition: background-color 0.15s;

    &::placeholder {
      color: #c0c4cc;
    }

    &:hover {
      background: rgba(0, 0, 0, 0.06);
    }

    &:focus {
      background: #fff;
      box-shadow: 0 0 0 1.5px var(--el-color-primary, #409eff);
    }
  }

  .diagram-value-content {
    width: 32px;
    font-weight: 500;
  }

  .diagram-times {
    color: #999;
    font-size: 11px;
    margin: 0 2px;
    pointer-events: none;
  }

  /* ---- Margin bands (outermost) ---- */
  .margin-band-top,
  .margin-band-bottom {
    left: 0;
    right: 0;
    height: 24px;
    background: rgba(249, 205, 173, 0.15);
  }

  .margin-band-top {
    top: 0;
    border: 1px dashed #e6d5c3;
    border-bottom: none;
  }

  .margin-band-bottom {
    bottom: 0;
    border: 1px dashed #e6d5c3;
    border-top: none;
  }

  .margin-band-left,
  .margin-band-right {
    top: 24px;
    bottom: 24px;
    width: 24px;
    background: rgba(249, 205, 173, 0.15);

    > .diagram-layer-label {
      top: 4px;
      left: 2px;
      transform: rotate(90deg);
      transform-origin: 0 0;
    }
  }

  .margin-band-left {
    left: 0;
    border-left: 1px dashed #e6d5c3;
  }

  .margin-band-right {
    right: 0;
    border-right: 1px dashed #e6d5c3;
  }

  /* ---- Inner content (border + padding + content) ---- */
  .diagram-content {
    position: relative;
    margin: 0;
    width: 100%;
    height: 180px;
  }

  /* ---- Border bands ---- */
  .border-band-top,
  .border-band-bottom {
    left: 0;
    right: 0;
    height: 24px;
    background: rgba(189, 215, 238, 0.35);
  }

  .border-band-top {
    top: 0;
    border-top: 2px solid #93b5d4;
  }

  .border-band-bottom {
    bottom: 0;
    border-bottom: 2px solid #93b5d4;
  }

  .border-band-left,
  .border-band-right {
    top: 24px;
    bottom: 24px;
    width: 24px;
    background: rgba(189, 215, 238, 0.35);

    > .diagram-layer-label {
      top: 4px;
      left: 2px;
      transform: rotate(90deg);
      transform-origin: 0 0;
    }
  }

  .border-band-left {
    left: 0;
    border-left: 2px solid #93b5d4;
  }

  .border-band-right {
    right: 0;
    border-right: 2px solid #93b5d4;
  }

  /* ---- Padding bands ---- */
  .padding-band-top,
  .padding-band-bottom {
    left: 24px;
    right: 24px;
    height: 24px;
    background: rgba(193, 228, 193, 0.3);
  }

  .padding-band-top {
    top: 24px;
    border-top: 1px dashed #a3c9a3;
  }

  .padding-band-bottom {
    bottom: 24px;
    border-bottom: 1px dashed #a3c9a3;
  }

  .padding-band-left,
  .padding-band-right {
    top: 48px;
    bottom: 48px;
    width: 24px;
    background: rgba(193, 228, 193, 0.3);

    > .diagram-layer-label {
      top: 4px;
      left: 2px;
      transform: rotate(90deg);
      transform-origin: 0 0;
    }
  }

  .padding-band-left {
    left: 24px;
    border-left: 1px dashed #a3c9a3;
  }

  .padding-band-right {
    right: 24px;
    border-right: 1px dashed #a3c9a3;
  }

  /* ---- Content area (innermost) ---- */
  .diagram-content-area {
    position: absolute;
    top: 48px;
    left: 48px;
    right: 48px;
    bottom: 48px;
    background: rgba(255, 255, 255, 0.85);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2px;
    border: 1px solid #e0e0e0;
    z-index: 1;
    box-sizing: border-box;
  }

  /* ---- 四边并排行（边框样式 / 颜色） ---- */
  .diagram-flex-row {
    display: flex;
    gap: 4px;
    width: 100%;

    > * {
      flex: 1;
      min-width: 0;
    }
  }

  .custom-css-collapse {
    margin-top: 4px;
    border-top: 1px solid #f0f0f0;

    :deep(.el-collapse-item__header) {
      font-size: 13px;
      font-weight: 500;
      color: #606266;
    }

    .custom-css-editor {
      .custom-css-hint {
        margin-top: 6px;
        font-size: 12px;
        color: #909399;
        line-height: 1.5;
      }
    }
  }
}
</style>
