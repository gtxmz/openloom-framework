<template>
  <van-popup
    :show="show"
    position="bottom"
    round
    :style="{ height: '85%' }"
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
    @update:show="onShowChange"
  >
    <div class="user-picker">
      <van-nav-bar :title="title" left-text="取消" :right-text="multiple ? '确认' : ''" @click-left="close" @click-right="confirm" />
      <van-search
        v-model="keyword"
        placeholder="输入工号 / 姓名搜索"
        :disabled="loading"
        @update:model-value="onKeywordChange"
      />
      <div v-if="multiple && selectedUsers.length" class="user-picker-selected">
        <van-tag
          v-for="user in selectedUsers"
          :key="user.id"
          type="primary"
          size="medium"
          closeable
          @close="removeUser(user)"
          >{{ user.name }}</van-tag
        >
      </div>
      <div class="user-picker-list">
        <van-loading v-if="loading" class="user-picker-loading" />
        <template v-else>
          <van-empty v-if="!searched" description="输入关键字搜索人员" />
          <van-empty v-else-if="!results.length" description="无匹配人员" />
          <van-cell
            v-for="user in results"
            :key="user.id"
            :title="user.name"
            :label="userLabel(user)"
            clickable
            @click="toggleUser(user)"
          >
            <template #right-icon>
              <van-checkbox :model-value="isSelected(user.id)" />
            </template>
          </van-cell>
        </template>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
/**
 * 移动端人员选择弹层。
 *
 * 表单选人控件（selectUser）与办理页的人员类操作（指定处理人 / 转办 / 加签 / 抄送）共用：
 * 数据源与筛选口径与 PC SelectUser 一致（simpleList + 部门/岗位/含子部门 + 是否含停用用户），
 * 回显走 listByIds 批量取名；单选返回 id 字符串，多选返回 id 数组。
 */
import { computed, ref, watch } from "vue";
import { showToast } from "vant";
import { userApi } from "@/api/modules/platform/user";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";

const props = withDefaults(
  defineProps<{
    /** 弹层显隐（v-model:show） */
    show: boolean;
    /** 标题 */
    title?: string;
    /** 是否多选 */
    multiple?: boolean;
    /** 最多可选人数（0 或未传表示不限） */
    limit?: number;
    /** 当前值：单选为 id 字符串，多选为 id 数组 */
    modelValue?: string | string[];
    /** 租户 ID（透传后端，空则由后端回落当前租户） */
    compId?: string;
    /** 自定义人员接口地址（透传 PC SelectUser 的 apiUrl） */
    apiUrl?: string;
    /** 是否允许选择停用用户 */
    allowDisabledUser?: boolean;
    /** 限定部门 */
    deptIds?: string[];
    /** 限定岗位 */
    postIds?: string[];
    /** 限定角色（与部门/岗位筛选取交集，空=不限制） */
    roleIds?: string[];
    /** 是否包含子部门/子岗位 */
    includeSub?: boolean;
  }>(),
  {
    title: "选择人员",
    multiple: false,
    limit: 0,
    modelValue: "",
    compId: "",
    apiUrl: "",
    allowDisabledUser: false,
    deptIds: () => [],
    postIds: () => [],
    roleIds: () => [],
    includeSub: true
  }
);

const emit = defineEmits<{
  "update:show": [value: boolean];
  /** 确认选择：单选为 id 字符串，多选为 id 数组 */
  confirm: [value: string | string[]];
  /** 取消选择 */
  cancel: [];
}>();

const keyword = ref("");
const loading = ref(false);
const searched = ref(false);
const results = ref<SimpleUserType[]>([]);
const selectedUsers = ref<SimpleUserType[]>([]);

/** 外部值 → 已选人员（缺姓名时按 id 批量补齐） */
watch(
  () => [props.show, props.modelValue] as const,
  async ([show]) => {
    if (!show) return;
    const ids = normalizeIds(props.modelValue);
    const known = new Map(selectedUsers.value.map(user => [user.id, user]));
    selectedUsers.value = ids.map(
      id => known.get(id) ?? ({ id, name: "", account: "", postNames: [], deptNames: [] } as unknown as SimpleUserType)
    );
    const missing = selectedUsers.value.filter(user => !user.name).map(user => user.id);
    if (missing.length) await loadUsersByIds(missing);
  },
  { immediate: true }
);

function normalizeIds(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value.filter(Boolean);
  return value ? [value] : [];
}

/** 按 id 批量取人员信息，补齐已选人员的姓名 */
async function loadUsersByIds(ids: string[]) {
  try {
    const { data } = await userApi().getUserListByIds(ids, props.compId);
    const map = new Map((data || []).map(user => [user.id, user]));
    selectedUsers.value = selectedUsers.value.map(user => map.get(user.id) ?? user);
  } catch {
    // 取名失败时保留 id 占位，由全局拦截提示
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null;

function onKeywordChange(value: string) {
  searched.value = false;
  if (searchTimer) clearTimeout(searchTimer);
  const query = (value || "").trim();
  if (!query) {
    results.value = [];
    loading.value = false;
    return;
  }
  searchTimer = setTimeout(() => doSearch(query), 300);
}

async function doSearch(query: string) {
  loading.value = true;
  try {
    const { data } = await userApi().getSimpleUserList(
      {
        userName: query,
        compId: props.compId,
        deptIds: props.deptIds?.length ? props.deptIds : undefined,
        postIds: props.postIds?.length ? props.postIds : undefined,
        roleIds: props.roleIds?.length ? props.roleIds : undefined,
        allowDisabledUser: props.allowDisabledUser,
        includeSub: props.includeSub
      },
      props.apiUrl
    );
    results.value = data || [];
    searched.value = true;
  } catch {
    results.value = [];
    searched.value = true;
  } finally {
    loading.value = false;
  }
}

/** 人员副标题：账号 + 部门/岗位，便于同名区分 */
function userLabel(user: SimpleUserType): string {
  const parts = [user.account];
  if (user.deptNames?.length) parts.push(user.deptNames.join("、"));
  if (user.postNames?.length) parts.push(user.postNames.join("、"));
  return parts.filter(Boolean).join(" · ");
}

function isSelected(id: string): boolean {
  return selectedUsers.value.some(user => user.id === id);
}

function toggleUser(user: SimpleUserType) {
  if (props.multiple) {
    const index = selectedUsers.value.findIndex(item => item.id === user.id);
    if (index >= 0) {
      selectedUsers.value.splice(index, 1);
      return;
    }
    if (props.limit > 0 && selectedUsers.value.length >= props.limit) {
      showToast(`最多选择 ${props.limit} 人`);
      return;
    }
    selectedUsers.value.push(user);
    return;
  }
  selectedUsers.value = [user];
  confirm();
}

function removeUser(user: SimpleUserType) {
  selectedUsers.value = selectedUsers.value.filter(item => item.id !== user.id);
}

function confirm() {
  const ids = selectedUsers.value.map(user => user.id);
  emit("confirm", props.multiple ? ids : (ids[0] ?? ""));
  emit("update:show", false);
}

function close() {
  emit("cancel");
  emit("update:show", false);
}

function onShowChange(value: boolean) {
  if (!value) close();
  else emit("update:show", true);
}

/** 已选人数（供 api.callMethod 调用） */
const selectedCount = computed(() => selectedUsers.value.length);
</script>

<style scoped>
.user-picker {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.user-picker-selected {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--van-border-color, #ebedf0);
}

.user-picker-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.user-picker-loading {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}
</style>
