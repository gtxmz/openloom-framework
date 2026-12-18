<template>
  <div class="icon-box">
    <el-input
      ref="inputRef"
      v-model="valueIcon"
      :clearable="clearable"
      :placeholder="placeholder"
      v-bind="$attrs"
      @clear="clearIcon"
      :size="props.size"
    >
      <template #append>
        <el-button @click="openDialog" :size="props.size">
          <el-icon>
            <IconValue :icon="iconValue" />
          </el-icon>
        </el-button>
      </template>
    </el-input>
    <el-dialog
      v-model="dialogVisible"
      :title="title"
      append-to-body
      draggable
      top="50px"
      width="66%"
      :close-on-click-modal="false"
    >
      <el-input
        v-model="inputValue"
        :prefix-icon="Search"
        placeholder="搜索图标"
        style="margin-bottom: 10px"
        @change="filterData"
      />
      <el-tabs v-model="currentTabName" type="border-card" @tab-change="tabChange">
        <el-tab-pane v-for="(item, index) in iconConfigs" :key="index" :label="item.title" :name="item.name" lazy>
          <el-scrollbar v-if="item.showKeys?.length! > 0">
            <div class="icon-list">
              <div v-for="i in item.showKeys" :key="i" class="icon-item" @click="selectIcon(i)">
                <IconValue :icon="i" :size="30" />
                <span>{{ i }}</span>
              </div>
            </div>
          </el-scrollbar>
          <el-empty v-else description="未搜索到您要找的图标~" />
          <el-pagination
            v-model:current-page="item.page.currentPage"
            :page-size="PAGE_SIZE"
            :total="item.page.total"
            hide-on-single-page
            style="margin-top: 10px"
            @current-change="currentChange"
          />
        </el-tab-pane>
      </el-tabs>
    </el-dialog>
  </div>
</template>

<script lang="ts" setup>
import { reactive, ref, watch } from "vue";
import { Search } from "@element-plus/icons-vue";
import { TabPaneName } from "element-plus";
import IconValue from "@/components/IconValue/index.vue";
import {
  resolveIconLibraries,
  type IconLibraryKind,
  type IconLibraryPlatformQuery
} from "@/config/iconLibraries";

interface SelectIconProps {
  iconValue?: string;
  title?: string;
  clearable?: boolean;
  placeholder?: string;
  size?: "large" | "default" | "small";
  /** 平台筛选口径（不传=不筛；pc=全部库、mobile=移动端可用库、all=两端都有的库） */
  platform?: IconLibraryPlatformQuery;
  /** 字段级限定可选图标库 id（优先级最高，用于只认 Vant 名的移动端图标位） */
  iconLibraries?: string[];
}

/** 每个图标库页签的运行态 */
interface IconTabConfig {
  /** 库 id（页签名） */
  name: string;
  /** 页签标题 */
  title: string;
  /** 库渲染通道 */
  kind: IconLibraryKind;
  /** 库内全部图标值 */
  icons: string[];
  /** 当前页展示的图标值 */
  showKeys: string[];
  page: {
    total: number;
    currentPage: number;
  };
}

const PAGE_SIZE = 100;

const props = withDefaults(defineProps<SelectIconProps>(), {
  iconValue: "",
  title: "请选择图标",
  clearable: true,
  size: "default",
  placeholder: "点击右侧选择图标"
});
const currentTabIndex = ref(0);
const currentTabName = ref("");
// 重新接收一下，防止打包后 clearable 报错
const valueIcon = ref(props.iconValue);
// 监听父组件传来的值的变化，实时更新子组件
watch(
  () => props.iconValue,
  newValue => {
    valueIcon.value = newValue ?? "";
  }
);

// open Dialog
const dialogVisible = ref(false);
const openDialog = () => {
  dialogVisible.value = true;
};

// 选择图标(触发更新父组件数据)
const emit = defineEmits<{
  "update:iconValue": [value: string];
}>();
const selectIcon = (item: string) => {
  dialogVisible.value = false;
  valueIcon.value = item;
  setTimeout(() => inputRef.value.blur(), 0);
};

// 清空图标
const inputRef = ref();
const clearIcon = () => {
  valueIcon.value = "";
  setTimeout(() => inputRef.value.blur(), 0);
};
watch(
  () => valueIcon.value,
  newVal => {
    emit("update:iconValue", newVal);
  }
);
// 监听搜索框值
const inputValue = ref("");
const iconConfigs = reactive<IconTabConfig[]>([]);

const filterData = () => {
  const item = iconConfigs[currentTabIndex.value];
  if (!item) return;
  const keyword = inputValue.value.trim().toLowerCase();
  const filteredData = keyword ? item.icons.filter(i => i.toLowerCase().includes(keyword)) : item.icons;
  item.page.total = filteredData.length;
  const start = (item.page.currentPage - 1) * PAGE_SIZE;
  item.showKeys = filteredData.slice(start, start + PAGE_SIZE);
};

/** 按平台/白名单重建页签（当前页签不可用时回落到首个，页码归 1，搜索词沿用） */
const rebuildIconConfigs = () => {
  const libraries = resolveIconLibraries(props.platform, props.iconLibraries);
  iconConfigs.splice(
    0,
    iconConfigs.length,
    ...libraries.map(library => ({
      name: library.id,
      title: library.title,
      kind: library.kind,
      icons: library.getIcons(),
      showKeys: [],
      page: { total: 0, currentPage: 1 }
    }))
  );
  if (!iconConfigs.some(item => item.name === currentTabName.value)) {
    currentTabName.value = iconConfigs[0]?.name ?? "";
  }
  currentTabIndex.value = Math.max(
    iconConfigs.findIndex(item => item.name === currentTabName.value),
    0
  );
  filterData();
};

watch(
  () => [props.platform, props.iconLibraries] as const,
  () => rebuildIconConfigs(),
  { immediate: true, deep: true }
);

const currentChange = (_: number) => {
  filterData();
};
const tabChange = (name: TabPaneName) => {
  currentTabName.value = name as string;
  currentTabIndex.value = iconConfigs.findIndex(i => i.name === currentTabName.value);
  if (currentTabIndex.value < 0) return;
  iconConfigs[currentTabIndex.value].page.currentPage = 1;
  filterData();
};
</script>

<style lang="scss" scoped>
@use "./index.scss";
</style>
