<template>
  <div class="guide-blocks">
    <template v-for="(block, index) in blocks" :key="index">
      <p v-if="block.kind === 'p'" class="guide-p">{{ block.text }}</p>

      <ul v-else-if="block.kind === 'list'" class="guide-list">
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
          <template v-if="typeof item === 'string'">{{ item }}</template>
          <template v-else>
            {{ item.text }}
            <code v-if="item.code" class="guide-inline-code">{{ item.code }}</code>
          </template>
        </li>
      </ul>

      <CodeBlock
        v-else-if="block.kind === 'code'"
        class="guide-code-block"
        :code="block.text"
        :language="block.lang"
        :font-size="12"
        max-height="none"
      />

      <div v-else-if="block.kind === 'tip'" class="guide-tip" :class="`is-${block.type ?? 'info'}`">
        {{ block.text }}
      </div>

      <figure v-else-if="block.kind === 'table'" class="guide-table-figure">
        <figcaption v-if="block.caption">{{ block.caption }}</figcaption>
        <div class="guide-table-scroll">
          <table class="guide-table">
            <thead>
              <tr>
                <th v-for="column in block.columns" :key="column">{{ column }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex">
                <td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </figure>

      <dl v-else-if="block.kind === 'kv'" class="guide-kv">
        <template v-for="(item, itemIndex) in block.items" :key="itemIndex">
          <dt>{{ item.label }}</dt>
          <dd>{{ item.value }}</dd>
        </template>
      </dl>

      <figure v-else-if="block.kind === 'svg'" class="guide-svg">
        <component :is="figureComponent(block.figure)" />
        <figcaption v-if="block.caption">{{ block.caption }}</figcaption>
      </figure>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { Component } from "vue";
import CodeBlock from "@/components/shared/CodeBlock.vue";
import UnpivotFigure from "../figures/UnpivotFigure.vue";
import PivotFigure from "../figures/PivotFigure.vue";
import JoinFigure from "../figures/JoinFigure.vue";
import BranchFigure from "../figures/BranchFigure.vue";
import MappingFigure from "../figures/MappingFigure.vue";
import type { GuideBlock, GuideFigureName } from "../guides/types";

/**
 * 帮助内容块渲染：段落 / 列表 / 代码 / 提示 / 表格 / 键值 / SVG 示意图。
 */
defineOptions({ name: "GuideBlockRenderer" });

defineProps<{
  /** 内容块清单 */
  blocks: GuideBlock[];
}>();

const FIGURES: Record<GuideFigureName, Component> = {
  unpivot: UnpivotFigure,
  pivot: PivotFigure,
  join: JoinFigure,
  branch: BranchFigure,
  mapping: MappingFigure
};

/**
 * 解析示意图组件
 *
 * @param name 示意图名称
 * @returns 示意图组件
 */
const figureComponent = (name: GuideFigureName): Component => FIGURES[name];
</script>

<style scoped lang="scss">
.guide-blocks {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.guide-p {
  margin: 0;
  font-size: 12px;
  line-height: 1.75;
  color: var(--el-text-color-regular);
}

.guide-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-left: 18px;
  margin: 0;
  list-style: disc;
}

.guide-list li {
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
  word-break: break-word;
}

.guide-inline-code {
  padding: 1px 5px;
  margin-left: 4px;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9, #ecf5ff);
  border-radius: 4px;
}

.guide-code-block {
  margin: 0;
  border: 1px solid var(--el-border-color-lighter);
}

.guide-tip {
  padding: 8px 12px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
  background: var(--el-color-info-light-9, #f4f4f5);
  border-left: 3px solid var(--el-color-info, #909399);
  border-radius: 4px;
}

.guide-tip.is-warning {
  background: var(--el-color-warning-light-9, #fdf6ec);
  border-left-color: var(--el-color-warning, #e6a23c);
}

.guide-tip.is-success {
  background: var(--el-color-success-light-9, #f0f9eb);
  border-left-color: var(--el-color-success, #67c23a);
}

.guide-table-figure {
  margin: 0;
}

.guide-table-figure figcaption,
.guide-svg figcaption {
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.guide-table-scroll {
  overflow-x: auto;
}

.guide-table {
  width: auto;
  border-collapse: collapse;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.guide-table th,
.guide-table td {
  padding: 6px 10px;
  text-align: left;
  white-space: nowrap;
  border: 1px solid var(--el-border-color-lighter);
}

.guide-table th {
  font-weight: 600;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-light);
}

.guide-kv {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 6px 14px;
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
}

.guide-kv dt {
  color: var(--el-text-color-secondary);
}

.guide-kv dd {
  margin: 0;
  color: var(--el-text-color-regular);
}

.guide-svg {
  margin: 0;
  padding: 10px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}
</style>
