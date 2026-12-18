<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :init-param="initParam"
      :request-api="requestApi"
      :tool-button="false"
      @row-click="handleRowClick"
    >
      <!-- 表格 header：左侧已读筛选 + 未读计数，右侧全部已读（仅当前类型） -->
      <template #tableHeader>
        <div class="notice-toolbar">
          <div class="notice-toolbar__filters">
            <!-- 筛选走服务端分页（read=false 由后端过滤），切换后回到第 1 页 -->
            <el-radio-group v-model="onlyUnread">
              <el-radio-button :value="false">全部</el-radio-button>
              <el-radio-button :value="true">只看未读</el-radio-button>
            </el-radio-group>
            <span class="notice-toolbar__hint">未读 {{ unreadCount }} 条</span>
          </div>
          <el-button plain type="primary" :disabled="unreadCount === 0" :loading="allReadLoading" @click="handleAllRead">
            <Icon icon="mdi:check-all" width="18" />
            全部已读
          </el-button>
        </div>
      </template>
    </ProTable>

    <!-- 通知详情抽屉 -->
    <el-drawer v-model="drawerVisible" :size="1000" destroy-on-close title="通知详情" @closed="handleDrawerClosed">
      <div v-loading="detailLoading" class="notice-detail" element-loading-text="加载中...">
        <template v-if="detail">
          <h2 class="notice-title">{{ detail.title }}</h2>
          <div class="notice-meta">
            <span v-if="detail.user">发布人：{{ detail.user }}</span>
            <span class="notice-time">{{ detail.time }}</span>
          </div>
          <el-divider />
          <!-- 富文本内容（统一 sanitizeHtml 消毒后渲染） -->
          <div class="notice-content" v-html="safeContent" />
          <div v-if="detail.routePath" class="notice-footer">
            <el-button type="primary" @click="goRoute">前往查看</el-button>
          </div>
        </template>
      </div>
    </el-drawer>
  </div>
</template>
<!--公告/消息共享列表视图：由 myAnnouncement / myMessage 两个页面传入 type 复用-->
<script setup lang="tsx">
import { computed, reactive, ref, watch } from "vue";
import { onActivated } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { noticeApi } from "@/api/modules/platform/notice";
import { useNoticeStore } from "@/stores/modules/notice";
import { openNoticeRoute } from "@/utils/flowRoute";
import { sanitizeHtml } from "@/utils/sanitizeHtml";

defineOptions({ name: "NoticeListView" });

// 通知类型：公告 / 消息，由包装页固定传入
const props = defineProps<{ type: "ANNOUNCEMENT" | "MESSAGE" }>();

const proTableRef = ref<ProTableInstance>();
const noticeStore = useNoticeStore();
const router = useRouter();

// 初始化请求参数：用户端只看启用中的通知，enable 固定 true，type 固定为当前类型，不传 top/urgent/urgentExp/sortParam
const initParam = reactive<Partial<ReqNoticeParams>>({ enable: true, type: props.type });
const requestApi = noticeApi().getPageList;

// 只看未读筛选：写进 initParam 触发 ProTable 深度监听重查（页码先归 1）
const onlyUnread = ref(false);
watch(onlyUnread, val => {
  if (proTableRef.value) proTableRef.value.pageable.pageNum = 1;
  if (val) initParam.read = false;
  else delete initParam.read;
});

// 当前类型未读数（后端返回字符串，转 Number）
const unreadCount = computed(
  () =>
    Number(props.type === "ANNOUNCEMENT" ? noticeStore.unreadCount.announcementCount : noticeStore.unreadCount.messageCount) || 0
);

// 详情抽屉
const drawerVisible = ref(false);
const detail = ref<NoticeVO>();
// 详情请求中（抽屉内容区局部 loading）
const detailLoading = ref(false);
// 当前查看的条目（抽屉关闭后用于本地标记已读）
const currentRow = ref<NoticeVO>();
// 全部已读按钮 loading（防连点）
const allReadLoading = ref(false);

// 列配置
const columns = reactive<ColumnProps<NoticeVO>[]>([
  {
    prop: "title",
    label: "标题",
    minWidth: 190,
    search: { el: "input" },
    render: scope => {
      const { read, title, urgent, urgentExp, top } = scope.row;
      // read === false 即未读；read 缺失（undefined）按已读降级展示
      const unread = read === false;
      // 紧急降级逻辑：urgent 为 true 且未过期（urgentExp 缺失视为永久紧急）才显示紧急图标
      const isUrgentActive = !!urgent && !(!!urgentExp && new Date(urgentExp).getTime() < Date.now());
      // 注意：render 输出的 DOM 在 ProTable 插槽上下文中创建，不带本组件 scopeId，scoped 样式无法命中，故全部用内联 style
      // 对齐布局：[图标区 44px 固定] 标题文字…
      // 图标区固定宽 44px（圆点 6 + gap 4 + 紧急 16 + gap 4 + 置顶 14 的最大组合，任何组合都能完整显示），
      // 内部 flex-end 使图标靠右排列、紧贴文字；所有行标题文字统一从 x=44 开始、完全垂直对齐，
      // 各行尾图形右缘统一距文字≈6px（文字 marginLeft 6px）：圆点 mr 0、fire mr -3.3、pin mr -2.85，各自抵消右留白；
      // 无图标行由空占位保持对齐；文字 span flex: 0 1 auto + ellipsis 保证长标题截断
      return (
        <div style={{ display: "flex", alignItems: "center", minWidth: 0 }}>
          <span
            style={{
              width: "44px",
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: "4px"
            }}
          >
            {unread && (
              <span
                style={{
                  flexShrink: 0,
                  width: "6px",
                  height: "6px",
                  borderRadius: "50%",
                  background: "var(--el-color-danger)"
                }}
              />
            )}
            {isUrgentActive && (
              <el-tooltip content="紧急" placement="top">
                {/* 紧急：16px 的 mdi:fire。图形水平包围盒 x≈[5,19]（24 单位画布），左右各留白≈5 单位 = 3.33px @16px，
                负 margin 抵消视觉内边距：与圆点/图钉图形视觉间距≈4px；行尾（无图钉）时图形右缘≈容器右缘、距文字≈6px，与其他行尾对齐 */}
                <Icon icon="mdi:fire" width="16" color="var(--el-color-danger)" style={{ margin: "0 -3.3px" }} />
              </el-tooltip>
            )}
            {top && (
              <el-tooltip content="置顶" placement="top">
                {/* 置顶：14px 的 mdi:pin-outline。包围盒 x=[6,18]，左右各留白 6 单位 = 3.5px @14px。
                margin-left: -3.5px 抵消左留白（与 fire 图形视觉间距≈4px）；pin 恒为行尾，margin-right: -2.85px
                （= -(3.5 右留白 - 0.65 translateX)）使图形右缘回贴容器右缘、距文字≈6px，与圆点/火焰行尾对齐；
                translateX(+0.65px) 为视觉居中校正（内孔镂空偏右导致质心偏左 1.113 单位） */}
                <Icon
                  icon="mdi:pin-outline"
                  width="14"
                  color="var(--el-text-color-placeholder)"
                  style={{ marginLeft: "-3.5px", marginRight: "-2.85px", transform: "translateX(0.65px)" }}
                />
              </el-tooltip>
            )}
          </span>
          <span
            style={{
              flex: "0 1 auto",
              minWidth: 0,
              marginLeft: "6px",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              color: "var(--el-text-color-primary)",
              fontWeight: unread ? 600 : undefined
            }}
          >
            {title}
          </span>
        </div>
      );
    }
  },
  {
    prop: "user",
    label: "发布人",
    width: 130,
    showOverflowTooltip: true
  },
  {
    prop: "time",
    label: "时间",
    width: 160
  }
]);

// 查看详情（getDetail 接口自动标已读）
const openDetail = async (row: NoticeVO) => {
  currentRow.value = row;
  detail.value = undefined;
  detailLoading.value = true;
  drawerVisible.value = true;
  try {
    const { data } = await noticeApi().getDetail(row.id);
    // 防竞态：请求期间用户已切换其他条目，丢弃旧响应
    if (currentRow.value?.id !== row.id) return;
    detail.value = data;
    // 已读状态变化，刷新未读数
    noticeStore.fetchUnreadCount();
  } catch {
    // 仅当前请求仍有效时才提示并关闭，避免误伤新请求的抽屉
    if (currentRow.value?.id === row.id) {
      ElMessage.error("获取通知详情失败");
      drawerVisible.value = false;
    }
  } finally {
    // 仅当仍是最新请求时才复位 loading，避免旧响应提前关掉新请求的 loading
    if (currentRow.value?.id === row.id) {
      detailLoading.value = false;
    }
  }
};

// 行点击：带 routePath 直接跳转关联页面；无 routePath 打开详情抽屉
const handleRowClick = (row: NoticeVO) => {
  if (row.routePath) {
    // fire-and-forget 标已读：不 await 阻塞跳转，成功后本地标记并刷新未读数
    if (row.read === false) {
      noticeApi()
        .setAsRead(row.id)
        .then(() => {
          row.read = true;
          noticeStore.fetchUnreadCount();
        })
        .catch(() => {
          // 标已读失败静默，不阻塞跳转
        });
    }
    openNoticeRoute(router, row.routePath);
    return;
  }
  openDetail(row);
};

// 抽屉关闭后：仅详情加载成功时本地将该条 read 置 true（失败/加载中不标），刷新未读数徽标
const handleDrawerClosed = () => {
  if (currentRow.value && detail.value?.id === currentRow.value.id && currentRow.value.read === false) {
    currentRow.value.read = true;
  }
  noticeStore.fetchUnreadCount();
  // 只看未读时已读条目不应留在列表中：重查当前筛选结果
  if (onlyUnread.value) proTableRef.value?.getTableList();
};

// 富文本内容 XSS 防护
const safeContent = computed(() => sanitizeHtml(detail.value?.content || ""));

// 全部已读：仅标记当前类型，成功后清零对应未读数
const handleAllRead = async () => {
  if (allReadLoading.value) return;
  allReadLoading.value = true;
  try {
    await noticeStore.markAllRead(props.type);
    ElMessage.success("操作成功！");
    noticeStore.fetchUnreadCount();
    proTableRef.value?.getTableList();
  } catch {
    ElMessage.error("操作失败，请重试");
  } finally {
    allReadLoading.value = false;
  }
};

// 前往查看关联页面
const goRoute = () => {
  if (!detail.value?.routePath) return;
  openNoticeRoute(router, detail.value.routePath);
  drawerVisible.value = false;
};

// keep-alive 激活时重新拉取（从详情返回时刷新）；首次激活与 onMounted 中 ProTable 自动拉取重复，用标记位跳过
let isFirstActivated = true;
onActivated(() => {
  if (isFirstActivated) {
    isFirstActivated = false;
    return;
  }
  proTableRef.value?.getTableList();
});
</script>
<style lang="scss" scoped>
// 通知工具栏占满整行：筛选与未读计数贴左、操作按钮贴右
:deep(.table-header .header-button-lf) {
  float: none;
  width: 100%;
}

.notice-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  // 上边距由卡片内边距提供 6px，这里补同值下边距，保证工具栏上下留白一致
  padding-bottom: 6px;
}

.notice-toolbar__filters {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

// 分段按钮与右侧操作按钮等高（EP 默认 radio-button 比 button 矮 2px）
:deep(.notice-toolbar .el-radio-button__inner) {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding-top: 0;
  padding-bottom: 0;
}

.notice-toolbar__hint {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

// 工具条内按钮不再由 ProTable 兜底下边距（间距由工具栏 padding 统一控制）
:deep(.table-header .notice-toolbar .el-button) {
  margin-bottom: 0 !important;
}

.notice-detail {
  padding: 0 10px;

  .notice-title {
    margin: 0 0 12px;
    font-size: 18px;
    font-weight: 600;
  }

  .notice-meta {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  .notice-footer {
    margin-top: 24px;
    text-align: center;
  }
}

// 富文本内容基本标签样式还原
.notice-content {
  line-height: 1.8;
  word-break: break-word;
  color: var(--el-text-color-primary);

  :deep(p) {
    margin: 10px 0;
  }

  :deep(h1),
  :deep(h2),
  :deep(h3),
  :deep(h4),
  :deep(h5),
  :deep(h6) {
    margin: 14px 0 8px;
    font-weight: 600;
  }

  :deep(img) {
    max-width: 100%;
    height: auto;
    border-radius: 4px;
  }

  :deep(a) {
    color: var(--el-color-primary);
    text-decoration: underline;
  }

  :deep(ul),
  :deep(ol) {
    margin: 8px 0;
    padding-left: 20px;
  }

  :deep(blockquote) {
    margin: 10px 0;
    padding: 8px 12px;
    border-left: 3px solid var(--el-border-color);
    background: var(--el-fill-color-light);
    color: var(--el-text-color-secondary);
  }

  :deep(code) {
    padding: 2px 6px;
    border-radius: 4px;
    background: var(--el-fill-color);
    font-family: inherit;
  }

  :deep(pre) {
    padding: 12px;
    border-radius: 6px;
    overflow-x: auto;
    background: var(--el-fill-color);
  }

  :deep(table) {
    width: 100%;
    border-collapse: collapse;
  }

  :deep(th),
  :deep(td) {
    padding: 6px 10px;
    border: 1px solid var(--el-border-color);
  }

  :deep(video),
  :deep(iframe) {
    max-width: 100%;
  }
}
</style>
