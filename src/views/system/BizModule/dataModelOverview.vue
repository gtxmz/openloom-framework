<template>
  <div class="main-box data-model-overview">
    <!-- 左侧：模块列表（平铺，自带「全部」根节点与关键字过滤框） -->
    <TreeFilterResize
      :data="moduleList"
      :loading="treeLoading"
      :width="260"
      default-value=""
      label="name"
      title="模块列表"
      @change="onModuleChange"
    />

    <!-- 中间：业务列表（顶部「全部」项=不限业务） -->
    <div class="list-col business-col card">
      <div class="list-header">
        <span class="title">业务列表</span>
        <el-tooltip :enterable="false" content="刷新" placement="top">
          <el-icon class="refresh-icon" @click="loadBusinessList(selectedModuleId)"><Refresh /></el-icon>
        </el-tooltip>
      </div>
      <el-input v-model="businessKeyword" class="list-search" clearable placeholder="输入关键字进行过滤" />
      <el-scrollbar v-loading="businessLoading" class="list-scroll">
        <div class="list-item" :class="{ active: selectedBusinessId === '' }" @click="onSelectBusiness('')">
          <span class="item-name">全部</span>
        </div>
        <div
          v-for="biz in displayBusinessList"
          :key="biz.id"
          class="list-item"
          :class="{ active: biz.id === selectedBusinessId }"
          @click="onSelectBusiness(biz.id)"
        >
          <span class="item-name">{{ biz.name }}</span>
        </div>
        <div v-if="!displayBusinessList.length" class="list-empty">{{ businessKeyword ? "无匹配业务" : "暂无业务" }}</div>
      </el-scrollbar>
    </div>

    <!-- 右侧：数据模型列表（按所选业务收窄；按钮跳转业务设计页） -->
    <div class="list-col model-col card">
      <div class="list-header">
        <span class="title">数据模型</span>
        <el-tooltip :enterable="false" content="刷新" placement="top">
          <el-icon class="refresh-icon" @click="loadAllModels"><Refresh /></el-icon>
        </el-tooltip>
      </div>
      <el-input v-model="modelKeyword" class="list-search" clearable placeholder="输入关键字进行过滤" />
      <el-scrollbar v-loading="modelLoading" class="list-scroll">
        <div v-for="model in displayModelList" :key="model.id" class="model-item">
          <div class="model-main">
            <div class="model-line">
              <span class="model-name">{{ model.name }}</span>
              <el-tag class="model-tag" size="small" :type="model.modelType === 'main' ? 'warning' : 'info'">
                {{ model.modelType === "main" ? "主" : "子" }}
              </el-tag>
              <el-tag v-if="model.sourceType === 'dbView'" class="model-tag" size="small" type="success">DB视图</el-tag>
              <el-tag v-if="model.sysTable" class="model-tag" size="small" type="warning">系统表</el-tag>
            </div>
            <div class="model-line">
              <span class="model-code">{{ model.code }}</span>
              <span class="model-business">{{ businessNameMap.get(model.businessId) ?? "业务已删除" }}</span>
            </div>
          </div>
          <el-tooltip :enterable="false" content="业务设计" placement="top">
            <el-button class="minBtn" icon="MagicStick" link type="warning" @click.stop="goBizDesign(model)" />
          </el-tooltip>
        </div>
        <div v-if="!displayModelList.length" class="list-empty">{{ modelKeyword ? "无匹配数据模型" : "暂无数据模型" }}</div>
      </el-scrollbar>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { Refresh } from "@element-plus/icons-vue";
import TreeFilterResize from "@/components/TreeFilter/TreeFilterResize.vue";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import { bizDesignApi } from "@/api/modules/system/bizDesign";

defineOptions({ name: "BizDataModelOverview" });

const router = useRouter();

// 模块列表（平铺）
const moduleList = ref<BizModule[]>([]);
const treeLoading = ref(false);
// 模块/业务选中值（""=全部，与 TreeFilter「全部」节点 id 一致）
const selectedModuleId = ref("");
const selectedBusinessId = ref("");
// 业务列表（随所选模块变化）与全量业务ID→名称映射（第三列展示模型归属业务）
const businessList = ref<Business[]>([]);
const businessLoading = ref(false);
const businessNameMap = ref<Map<string, string>>(new Map());
const businessKeyword = ref("");
// 全量数据模型（轻量投影一次拉取，切换业务前端过滤，零请求）
const allModelList = ref<BizDataModelListItem[]>([]);
const modelLoading = ref(false);
const modelKeyword = ref("");

// 可见业务：仅按关键字过滤（「全部」项在模板中固定渲染，不参与过滤）
const displayBusinessList = computed(() => {
  const keyword = businessKeyword.value.trim().toLowerCase();
  if (!keyword) {
    return businessList.value;
  }
  return businessList.value.filter(biz => (biz.name ?? "").toLowerCase().includes(keyword));
});

// 可见模型：先按所选业务收窄，再按模型名称/表名过滤
const displayModelList = computed(() => {
  let list = allModelList.value;
  if (selectedBusinessId.value) {
    list = list.filter(model => model.businessId === selectedBusinessId.value);
  }
  const keyword = modelKeyword.value.trim().toLowerCase();
  if (keyword) {
    list = list.filter(
      model => (model.name ?? "").toLowerCase().includes(keyword) || (model.code ?? "").toLowerCase().includes(keyword)
    );
  }
  return list;
});

// 加载模块列表
const loadModuleList = () => {
  treeLoading.value = true;
  bizModuleApi()
    .getModuleList()
    .then(res => (moduleList.value = res.data ?? []))
    .finally(() => (treeLoading.value = false));
};

// 加载业务列表：moduleId 为空=全部业务；全量口径下顺带重建业务名称映射
// 后端 moduleId 为 Long，空串会绑定报错，未选模块时必须省略参数
const loadBusinessList = (moduleId: string) => {
  businessLoading.value = true;
  bizModuleApi()
    .getBusinessList(moduleId ? { moduleId } : {})
    .then(res => {
      businessList.value = res.data ?? [];
      if (!moduleId) {
        businessNameMap.value = new Map(businessList.value.map(biz => [biz.id, biz.name]));
      }
    })
    .finally(() => (businessLoading.value = false));
};

// 加载全量数据模型
const loadAllModels = () => {
  modelLoading.value = true;
  bizDesignApi()
    .getAllDataModelList()
    .then(res => (allModelList.value = res.data ?? []))
    .finally(() => (modelLoading.value = false));
};

// 模块切换：业务选择回到「全部」，业务列表按模块重载
const onModuleChange = (moduleId: string) => {
  selectedModuleId.value = moduleId;
  selectedBusinessId.value = "";
  loadBusinessList(moduleId);
};

// 选择业务（""=全部）
const onSelectBusiness = (businessId: string) => {
  selectedBusinessId.value = businessId;
};

// 跳转业务设计页（默认落「数据模型」分区）
const goBizDesign = (model: BizDataModelListItem) => {
  router.push(`/bizModel/design/${model.businessId}`);
};

onMounted(() => {
  loadModuleList();
  loadBusinessList("");
  loadAllModels();
});
</script>

<style lang="scss" scoped>
.data-model-overview {
  .business-col {
    margin-right: var(--element-spacing);
  }

  .list-col {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 0;

    &.model-col {
      flex: 1.6;
    }

    .list-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: var(--element-spacing);

      .title {
        font-size: 18px;
        font-weight: bold;
        color: var(--el-color-info-dark-2);
        letter-spacing: 0.5px;
      }

      .refresh-icon {
        cursor: pointer;
        color: var(--el-text-color-secondary);

        &:hover {
          color: var(--el-color-primary);
        }
      }
    }

    .list-search {
      margin-bottom: var(--element-spacing);
    }

    .list-scroll {
      flex: 1;
      min-height: 0;
    }

    .list-item {
      display: flex;
      align-items: center;
      margin-bottom: 6px;
      padding: 8px 12px;
      font-size: 14px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 4px;
      cursor: pointer;
      transition: all 0.2s;

      .item-name {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      &:hover {
        border-color: var(--el-color-primary);
      }

      &.active {
        border-color: var(--el-color-primary);
        color: var(--el-color-primary);
        background: var(--el-color-primary-light-9);
      }
    }

    .model-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
      padding: 8px 12px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 4px;

      .model-main {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }

      .model-line {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }

      .model-name {
        min-width: 0;
        overflow: hidden;
        font-size: 14px;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .model-tag {
        flex-shrink: 0;
      }

      .model-code,
      .model-business {
        overflow: hidden;
        font-size: 12px;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .model-code {
        flex-shrink: 0;
        color: var(--el-text-color-secondary);
      }

      .model-business {
        color: var(--el-text-color-placeholder);
      }
    }

    .list-empty {
      padding: 20px 0;
      font-size: 13px;
      color: var(--el-text-color-placeholder);
      text-align: center;
    }
  }
}
</style>
