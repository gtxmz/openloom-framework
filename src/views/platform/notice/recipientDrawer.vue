<template>
  <el-drawer v-model="show" :close-on-click-modal="false" destroy-on-close size="800px" class="recipient-drawer">
    <template #header>
      <div class="drawer-header">
        <span class="drawer-title">接收人 - {{ noticeTitle }}</span>
        <span class="drawer-subtitle">共 {{ total }} 人</span>
      </div>
    </template>
    <div class="drawer-content">
      <div class="search-box">
        <el-input
          v-model="accountKeyword"
          placeholder="工号"
          clearable
          style="width: 160px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />
        <el-input
          v-model="nameKeyword"
          placeholder="姓名"
          clearable
          style="width: 160px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />
        <el-button type="primary" :icon="Search" :disabled="loading" @click="handleSearch">搜索</el-button>
        <el-button :icon="Refresh" :disabled="loading" @click="handleReset">重置</el-button>
      </div>
      <div class="table-area">
        <el-table v-loading="loading" :data="tableData" height="100%">
          <el-table-column label="工号" min-width="110">
            <template #default="{ row }">
              <span v-if="row.account">{{ row.account }}</span>
              <span v-else class="deleted-text">用户已删除</span>
            </template>
          </el-table-column>
          <el-table-column label="姓名" min-width="110">
            <template #default="{ row }">
              <span v-if="row.name">{{ row.name }}</span>
              <span v-else class="deleted-text">用户已删除</span>
            </template>
          </el-table-column>
          <el-table-column label="部门" min-width="180">
            <template #default="{ row }">
              {{ row.deptNames?.length ? row.deptNames.join("、") : "—" }}
            </template>
          </el-table-column>
          <el-table-column label="已读状态" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="row.read ? 'success' : 'info'">{{ row.read ? "已读" : "未读" }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="阅读时间" min-width="170">
            <template #default="{ row }">
              {{ row.read ? row.readTime || "—" : "—" }}
            </template>
          </el-table-column>
        </el-table>
      </div>
      <div v-if="total > 0" class="pagination-box">
        <el-pagination
          v-model:current-page="pageNum"
          v-model:page-size="pageSize"
          :page-sizes="[20, 50, 100, 200]"
          :total="total"
          :disabled="loading"
          background
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="getRecipientList"
        />
      </div>
    </div>
  </el-drawer>
</template>
<!--通知接收人查看抽屉-->
<script lang="ts" setup>
import { ref } from "vue";
import { Refresh, Search } from "@element-plus/icons-vue";
import { noticeApi } from "@/api/modules/platform/notice";

defineOptions({ name: "RecipientDrawer" });

const show = ref(false);
const noticeId = ref("");
const noticeTitle = ref("");
const tableData = ref<NoticeRecipient[]>([]);
const loading = ref(false);
const total = ref(0);
const pageNum = ref(1);
const pageSize = ref(20);
const accountKeyword = ref("");
const nameKeyword = ref("");
// 请求序号：每次请求自增，响应回来仅当序号仍为最新时才写入，防止快速翻页时旧响应覆盖新响应
let requestSeq = 0;

// 构造请求参数：account/name trim 后非空才传入，翻页/切每页条数时保持搜索条件
const buildParams = (): ReqRecipientPageParams => {
  const params: ReqRecipientPageParams = {
    noticeId: noticeId.value,
    pageNum: pageNum.value,
    pageSize: pageSize.value
  };
  const account = accountKeyword.value.trim();
  const name = nameKeyword.value.trim();
  if (account) params.account = account;
  if (name) params.name = name;
  return params;
};

//加载接收人列表（打开/翻页/搜索时调用，表格局部 v-loading 反馈，已关闭 API 全屏 loading）
const getRecipientList = () => {
  if (!noticeId.value) return;
  loading.value = true;
  const seq = ++requestSeq;
  noticeApi()
    .getRecipientPageList(buildParams())
    .then(({ data: pageResult }) => {
      // 仅最新一次请求的响应才允许写入数据
      if (seq !== requestSeq) return;
      tableData.value = pageResult.data;
      // 后端 Long 序列化为字符串（如 "86"），el-pagination 的 total 需数字类型
      total.value = Number(pageResult.total);
    })
    .catch(() => {
      // 业务错误（如通知不存在）由请求拦截器统一提示，保留原有数据不清空
    })
    .finally(() => {
      // 仅最新一次请求复位 loading，避免旧请求提前关闭新请求的 loading
      if (seq === requestSeq) {
        loading.value = false;
      }
    });
};

// 切换每页条数：回到第一页并重新加载
const handleSizeChange = (size: number) => {
  pageSize.value = size;
  pageNum.value = 1;
  getRecipientList();
};

// 搜索（点击按钮 / 回车 / 清空输入框）：重置回第一页再查询
const handleSearch = () => {
  pageNum.value = 1;
  getRecipientList();
};

// 重置：清空搜索条件并回到第一页重新查询
const handleReset = () => {
  accountKeyword.value = "";
  nameKeyword.value = "";
  pageNum.value = 1;
  getRecipientList();
};
const acceptParams = (params: { row: NoticeVO }) => {
  noticeId.value = params.row.id;
  noticeTitle.value = params.row.title;
  tableData.value = [];
  total.value = 0;
  pageNum.value = 1;
  accountKeyword.value = "";
  nameKeyword.value = "";
  show.value = true;
  getRecipientList();
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped>
.drawer-header {
  display: flex;
  align-items: baseline;
  gap: 10px;

  .drawer-title {
    font-size: 16px;
    font-weight: 600;
  }

  .drawer-subtitle {
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }
}

// 抽屉内容根容器：占满 body 内容区，内部纵向 flex 布局——搜索区固定 → 表格区撑满 → 分页固定，滚动条只在表格内部
.drawer-content {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  flex-shrink: 0;
}

// 表格区：flex: 1 吃满剩余高度，el-table height="100%" 后滚动条在表格内部
.table-area {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.deleted-text {
  color: var(--el-text-color-placeholder);
  font-style: italic;
}

.pagination-box {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
  flex-shrink: 0;

  // 修复全局 .el-drawer .el-select { width: 100% } 导致分页 sizes 选择器塌缩变窄的问题
  :deep(.el-pagination .el-select) {
    width: 110px;
  }
}
</style>
<!-- el-drawer 默认 teleport 到 body，scoped/:deep 选择器在抽屉内部不可靠；
     用专属 class 的全局样式强制 body 撑满且自身不滚动（高度链：drawer height:100% → body flex:1 → drawer-content height:100%） -->
<style lang="scss">
.recipient-drawer .el-drawer__body {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
</style>
