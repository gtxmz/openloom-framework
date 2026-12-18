<template>
  <div class="treeFilterResizeContainer">
    <!--title由tab来展示，不传递给TreeFilter-->
    <TreeFilter
      :id="props.id"
      ref="treeFilterRef"
      :request-api="props.requestApi"
      :data="props.data"
      :label="props.label"
      :multiple="props.multiple"
      :default-value="props.defaultValue"
      :loading="props.loading"
      :title="props.title"
      @change="onChange"
    >
      <template v-if="$slots.default" #default="scope">
        <slot v-bind="scope" />
      </template>
    </TreeFilter>
    <div class="filterResize">
      <div class="filterResizeImg" @mousedown="handleMouseDown" />
    </div>
  </div>
</template>
<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import TreeFilter from "@/components/TreeFilter/index.vue";

interface TreeFilterProps {
  requestApi?: (data?: any) => Promise<any>; // 请求分类数据的 api ==> 非必传
  data?: { [key: string]: any }[]; // 分类数据，如果有分类数据，则不会执行 api 请求 ==> 非必传
  title?: string; // treeFilter 标题 ==> 非必传
  id?: string; // 选择的id ==> 非必传，默认为 “id”
  label?: string; // 显示的label ==> 非必传，默认为 “label”
  multiple?: boolean; // 是否为多选 ==> 非必传，默认为 false
  defaultValue?: any; // 默认选中的值 ==> 非必传
  loading?: boolean;
  width?: number; //宽度
}

const props = withDefaults(defineProps<TreeFilterProps>(), {
  id: "id",
  label: "name",
  multiple: false,
  width: 300
});
const emit = defineEmits<{
  change: [value: any];
}>();
const onChange = (val: any) => {
  emit("change", val);
};
// 用 any 而非 InstanceType<typeof TreeFilter>：跨 SFC 实例类型无法在 d.ts 中命名（TS4023），仅作模板句柄使用
const treeFilterRef = ref<any>();
//定义一个响应式的宽度变量，组件加载后默认将父组件传递的width赋值给它，后续resize的时候需要用到这个变量
const compWidth = ref(300);
//给css变量提供响应式的值
const tabsWidth = computed(() => {
  return compWidth.value + "px";
});
//鼠标按下事件
const handleMouseDown = (e: MouseEvent) => {
  //记录原有的事件函数
  const oldOnmousemove = document.onmousemove;
  const oldOnmouseup = document.onmouseup;
  const oldOnselectstart = document.onselectstart;
  //解决拖动时会选中文字的问题
  document.onselectstart = () => {
    return false;
  };
  //初始的X轴位置
  const startX = e.clientX;
  //鼠标按下时TreeFilterTabs的宽度
  const startWidth = compWidth.value;
  //鼠标拖动事件
  document.onmousemove = function (e: MouseEvent) {
    //TreeFilterTabs的宽度为鼠标按下时TreeFilterTabs的宽度加上鼠标在X轴移动的距离
    compWidth.value = startWidth + (e.clientX - startX);
  };
  //鼠标松开事件
  document.onmouseup = function () {
    //恢复原有的事件函数
    document.onmousemove = oldOnmousemove;
    document.onmouseup = oldOnmouseup;
    //此处不恢复会导致后续无法选中文字
    document.onselectstart = oldOnselectstart;
  };
  return false;
};
onMounted(() => {
  compWidth.value = props.width;
});
defineExpose({
  treeFilterRef: treeFilterRef
});
</script>
<style scoped lang="scss">
.treeFilterResizeContainer {
  --tabs-Width: v-bind(tabsWidth);
  margin-right: var(--element-spacing);
  display: flex;
  justify-content: flex-start;
  height: 100%;
}

.filterResize {
  position: relative;
  //right: -4px;
  float: left;
  width: 0;
  height: 100%;
}

.filterResizeImg {
  cursor: w-resize;
  position: relative;
  background-image: url("../../assets/icons/w-resize.svg");
  left: -11px;
  top: calc(50% - 10px);
  width: 20px;
  height: 20px;
  fill: #aaaa00;
}
</style>
