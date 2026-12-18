<template>
  <div class="main-box biz-design-wrapper">
    <!-- 左侧功能导航 -->
    <div class="design-nav card">
      <el-menu :default-active="activeSection" class="design-menu" @select="onSelectSection">
        <el-menu-item
          v-for="item in sections"
          :key="item.key"
          :disabled="item.key === 'queryPlan' && !selectedModelId"
          :index="item.key"
        >
          <Icon :icon="item.icon" width="16" />
          <span>{{ item.label }}</span>
        </el-menu-item>
      </el-menu>
    </div>

    <!-- 右侧内容区：按选中分区渲染 -->
    <div class="design-content">
      <DesignModel
        v-if="activeSection === 'model'"
        :business-id="businessId"
        :module-system="moduleSystem"
        @on-model-change="onModelChange"
      />
      <DesignView v-else-if="activeSection === 'view'" :business-id="businessId" :module-system="moduleSystem" />
      <DesignPrintTemplate
        v-else-if="activeSection === 'printTemplate'"
        :business-id="businessId"
        :module-system="moduleSystem"
      />
      <DesignScript v-else-if="activeSection === 'script'" :business-id="businessId" :module-system="moduleSystem" />
      <DesignWorkflow v-else-if="activeSection === 'workflow'" :business-id="businessId" :module-system="moduleSystem" />
      <QueryPlanList v-else-if="activeSection === 'queryPlan'" :business-id="businessId" :model-id="selectedModelId" />
      <QueryScriptList v-else-if="activeSection === 'queryScript'" :business-id="businessId" :default-model-id="selectedModelId" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { Icon } from "@iconify/vue/offline";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import DesignModel from "./designModel.vue";
import DesignView from "./designView.vue";
import DesignPrintTemplate from "./designPrintTemplate.vue";
import DesignScript from "./designScript.vue";
import DesignWorkflow from "./designWorkflow.vue";
import QueryPlanList from "./query/queryPlanList.vue";
import QueryScriptList from "./script/queryScriptList.vue";

defineOptions({ name: "BizModelDesign" });

// 从路由参数获取业务ID（路由 /bizModel/design/:id）
const route = useRoute();
const businessId = ref((route.params.id as string) ?? "");
//const businessId = ref("b-2");
// 左侧导航分区
const sections = [
  { key: "model", label: "数据模型", icon: "ep:coin" },
  { key: "view", label: "视图信息", icon: "ep:monitor" },
  { key: "printTemplate", label: "打印模板", icon: "ep:printer" },
  { key: "script", label: "脚本信息", icon: "ep:document" },
  { key: "workflow", label: "工作流", icon: "ep:share" },
  { key: "queryPlan", label: "读取设置", icon: "ep:reading" },
  { key: "queryScript", label: "查询脚本", icon: "ep:document-copy" }
];

// 当前选中分区
const activeSection = ref("model");

// 数据模型分区当前选中的模型ID（「读取设置」分区按该模型加载查询方案；未选中模型时该分区不可用）
const selectedModelId = ref("");
const onModelChange = (modelId: string) => {
  selectedModelId.value = modelId;
};

// 业务所属模块是否系统模块（系统模块内设计资源只读）
const moduleSystem = ref(false);

onMounted(() => {
  bizModuleApi()
    .getBusiness(businessId.value)
    .then(res => (moduleSystem.value = res.data?.moduleSystem === true));
});

const onSelectSection = (key: string) => {
  activeSection.value = key;
};
</script>

<style lang="scss" scoped>
.biz-design-wrapper {
  gap: var(--element-spacing);

  .design-nav {
    flex: none;
    width: 130px;
    padding: 0;
    overflow: hidden;

    .design-menu {
      height: 100%;
      border-right: none;

      .el-menu-item {
        display: flex;
        align-items: center;
        gap: 8px;
      }
    }
  }

  .design-content {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }
}
</style>
