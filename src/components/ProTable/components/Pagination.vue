<template>
  <!-- 分页组件 -->
  <el-config-provider :locale="zhCn">
    <el-pagination
      :background="false"
      :current-page="props.pageable.pageNum"
      :page-size="props.pageable.pageSize"
      :page-sizes="pageSize"
      :pager-count="5"
      :size="globalStore?.assemblySize ?? 'default'"
      :total="props.pageable.total"
      layout="total, sizes, prev, pager, next, jumper"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />
  </el-config-provider>
</template>

<script lang="ts" setup>
import { useGlobalStore } from "@/stores/modules/global";
import { onMounted, ref } from "vue";
import zhCn from "element-plus/es/locale/lang/zh-cn";

const globalStore = useGlobalStore();
const pageSize = ref([10, 25, 50, 100]);

interface Pageable {
  pageNum: number;
  pageSize: number;
  total: number;
}

interface PaginationProps {
  pageable: Pageable;
  handleSizeChange: (size: number) => void;
  handleCurrentChange: (currentPage: number) => void;
}

const props = defineProps<PaginationProps>();
onMounted(() => {
  if (!pageSize.value.includes(props.pageable.pageSize)) {
    for (let i = pageSize.value.length - 1; i >= 0; i--) {
      if (pageSize.value[i] < props.pageable.pageSize) {
        pageSize.value.splice(i + 1, 0, props.pageable.pageSize);
        break;
      }
    }
    if (pageSize.value[0] > props.pageable.pageSize) {
      pageSize.value.unshift(props.pageable.pageSize);
    }
  }
});
</script>
