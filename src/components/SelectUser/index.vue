<template>
  <div class="user-select-box" :class="{ 'is-loading': selectLoading }">
    <el-select
      ref="userSelectRef"
      v-model="idList"
      v-loading="selectLoading"
      :disabled="disabled"
      :placeholder="placeholder"
      filterable
      remote
      clearable
      collapse-tags
      collapse-tags-tooltip
      :max-collapse-tags="maxCollapseTags"
      :loading="loading"
      :remote-method="search"
      :multiple="numLimit > 1"
      v-bind="props"
      @change="selectChange"
      @update:model-value="onModelUpdate"
      :reserve-keyword="false"
      :multiple-limit="numLimit"
    >
      <template #prefix>
        <el-button link size="small" @click="onClick()" style="margin: 0 !important"><Icon icon="carbon:search" /></el-button>
      </template>
      <el-option v-for="item in list" :key="item.id" :label="item.name" :value="optionValue(item)">
        <el-tooltip
          effect="dark"
          :content="getNameWithDetails(item)"
          placement="right"
          popper-class="name-tt"
          :enterable="false"
          :hide-after="100"
        >
          <div style="width: 100% !important">{{ item.name }}</div>
        </el-tooltip>
      </el-option>
    </el-select>
    <UserSelectDialog
      ref="userSelectDialogRef"
      :allowDisabledUser="allowDisabledUser"
      :compId="compId"
      :limit="limit"
      :apiUrl="apiUrl"
      :deptIds="deptIds"
      :postIds="postIds"
      :roleIds="roleIds"
      :includeSub="includeSub"
      @onSelected="onUserSelected"
    />
  </div>
</template>
<script lang="ts" setup>
import { computed, onMounted, ref, watch } from "vue";
import UserSelectDialog from "@/components/SelectUser/userSelectDialog.vue";
import { deepClone } from "@/utils/dataUtil";
import { userApi } from "@/api/modules/platform/user";
import { Icon } from "@iconify/vue/dist/offline";
import { SelectInstance } from "element-plus";

const list = ref<SimpleUserType[]>([]);
const idList = defineModel<string[] | string>({ default: () => [] });

const userSelectRef = ref<SelectInstance>();
const userSelectDialogRef = ref<InstanceType<typeof UserSelectDialog>>();
const loading = ref(false);
const selectLoading = ref(false);
const {
  limit = 1,
  placeholder = "点击图标或输入工号/姓名筛选",
  disabled = false,
  props = {},
  allowDisabledUser = false,
  includeSub = true, //筛选人员时是否要显示限定部门/岗位的子部门/岗位的人员
  compId = "",
  apiUrl = "",
  deptIds = [],
  postIds = [],
  roleIds = [],
  maxCollapseTags = 1,
  valueField = "id"
} = defineProps<{
  limit?: number | string;
  placeholder?: string;
  disabled?: boolean;
  props?: any;
  allowDisabledUser?: boolean;
  includeSub?: boolean;
  compId?: string;
  apiUrl?: string;
  deptIds?: string[];
  postIds?: string[];
  roleIds?: string[]; //按角色筛选人员（与部门/岗位筛选取交集；空=不限制）
  maxCollapseTags?: number;
  /**
   * 取值字段：
   * id=用户主键（缺省，适用于平台内按本地数据引用）；
   * account=用户账号（适用于工作流等需要与环境无关的业务键引用的场景，回显走按账号批量查询）
   */
  valueField?: "id" | "account";
}>();
const emits = defineEmits<{
  onSelected: [list: SimpleUserType[]];
}>();
const onUserSelected = (data: SimpleUserType[]) => {
  list.value = data && data.length > 0 ? data : [];
};
const numLimit = computed(() => {
  return typeof limit === "number" ? limit : parseInt(limit);
});
/** 选项取值：按 valueField 返回用户主键或账号 */
const optionValue = (user: SimpleUserType) => (valueField === "account" ? user.account : user.id);
const getNameWithDetails = (user: SimpleUserType) => {
  if (user.postNames && user.postNames.length > 0) {
    if (user.deptNames && user.deptNames.length > 0) {
      return user.account + "|" + user.name + "|" + user.postNames.join("|") + "|" + user.deptNames.join("|");
    } else {
      return user.account + "," + user.name + "|" + user.postNames.join("|");
    }
  } else {
    if (user.deptNames && user.deptNames.length > 0) {
      return user.account + "|" + user.name + "|" + user.deptNames.join("|");
    } else {
      return user.account + "," + user.name;
    }
  }
};
watch(
  () => compId,
  _ => {
    if (numLimit.value > 1) {
      idList.value = [];
    } else {
      idList.value = "";
    }
    list.value = [];
  }
);
const search = (query: string) => {
  if (!query) {
    return;
  }
  loading.value = true;
  userApi()
    .getSimpleUserList({ userName: query, compId, deptIds, postIds, roleIds, allowDisabledUser, includeSub }, apiUrl)
    .then(res => {
      loading.value = false;
      const newIdList = typeof idList.value === "string" ? [idList.value] : idList.value;
      if (!newIdList) {
        list.value = [];
      } else {
        for (let i = list.value.length - 1; i >= 0; i--) {
          if (!newIdList.some(value => value === optionValue(list.value[i]))) {
            list.value.splice(i, 1);
          }
        }
      }
      res.data.forEach(item => {
        if (!list.value.some(user => user.id === item.id)) {
          list.value.push(item);
        }
      });
    })
    .catch(() => (loading.value = false));
};
watch(list, newVal => {
  let newIds: string[] | string;
  if (newVal) {
    newIds = numLimit.value > 1 ? newVal.map(item => optionValue(item)) : newVal.length > 0 ? optionValue(newVal[0]) : "";
  } else {
    newIds = numLimit.value > 1 ? [] : "";
  }
  // 值未发生实际变化时跳过赋值，避免与 watch(idList) 形成无限循环
  const changed =
    typeof newIds === "string"
      ? idList.value !== newIds
      : !Array.isArray(idList.value) ||
        newIds.length !== idList.value.length ||
        newIds.some((id, i) => id !== (idList.value as string[])[i]);
  if (changed) {
    idList.value = newIds;
    selectChange(typeof idList.value === "string" ? [idList.value] : idList.value);
  }
});
const selectChange = (ids: string[]) => {
  if (ids) {
    const l = deepClone(list.value);
    for (let i = list.value.length - 1; i >= 0; i--) {
      if (!ids.includes(optionValue(list.value[i]))) {
        l.splice(i, 1);
      }
    }
    emits("onSelected", l);
  } else {
    emits("onSelected", []);
  }
};
const onClick = () => {
  setTimeout(() => {
    userSelectRef.value?.blur();
  });
  if (disabled) {
    return;
  }
  userSelectDialogRef.value?.acceptParams(list.value.filter(item => (Array.isArray(idList.value) ? idList.value : [idList.value]).includes(optionValue(item))));
};
/** 拦截 el-select 的 v-model 更新，将 null/undefined 规范化为空字符串或空数组 */
const onModelUpdate = (val: any) => {
  if (val === null || val === undefined) {
    idList.value = numLimit.value > 1 ? [] : "";
  }
};
/** 根据取值（主键或账号）批量加载人员详情（供 onMounted 和外部赋值共用） */
const loadUsersByValues = (values: string[]) => {
  if (values.length === 0) return;
  selectLoading.value = true;
  const request =
    valueField === "account" ? userApi().getUsersByAccounts(values, compId) : userApi().getUserListByIds(values, compId);
  request
    .then(res => {
      res.data.forEach(item => {
        if (!list.value.some(u => optionValue(u) === optionValue(item))) {
          list.value.push(item);
        }
      });
    })
    .finally(() => {
      selectLoading.value = false;
    });
};

onMounted(() => {
  const val = idList.value;
  const hasValue = typeof val === "string" ? val.length > 0 : Array.isArray(val) && val.length > 0;
  if (hasValue) {
    loadUsersByValues(typeof val === "string" ? [val] : val);
  }
});

/** 监听 idList 变化（外部 setData 赋值 / 清除按钮均会触发） */
watch(idList, newVal => {
  const ids = typeof newVal === "string" ? (newVal ? [newVal] : []) : newVal ? [...newVal] : [];
  if (ids.length === 0) {
    // 已为空时无需重复赋值，避免与 watch(list) 形成无限循环
    if (list.value.length > 0) {
      list.value = [];
    }
    return;
  }
  const existingIds = new Set(list.value.map(u => optionValue(u)));
  const missingIds = ids.filter(id => !existingIds.has(id));
  if (missingIds.length > 0) {
    loadUsersByValues(missingIds);
  }
});
</script>
<style lang="scss">
.el-popper.name-tt {
  max-width: 200px !important; /* 限制最大宽度 */
  white-space: normal !important; /* 允许自动换行 */
  word-break: break-word !important; /* 长单词/中文强制换行 */
  line-height: 1.5 !important; /* 优化行高 */
}
</style>
<style lang="scss" scoped>
.user-select-box {
  width: 100%;
  position: relative;
}

/* loading 期间用遮罩盖住 el-select 输入区，防止 ID 闪烁 */
.user-select-box.is-loading::after {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--el-fill-color-blank, #fff);
  border-radius: var(--el-border-radius-base, 4px);
  z-index: 1;
  pointer-events: none;
}

:deep(i.el-icon.el-select__caret.el-select__icon) {
  opacity: 0;
}

:deep(i.el-icon.el-select__caret.el-select__icon.el-select__clear) {
  opacity: 100;
}
:deep(.el-select__wrapper.el-tooltip__trigger.el-tooltip__trigger) {
  padding-left: 5px;
}
</style>
