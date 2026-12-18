<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="mode === 'add' ? '新增字典项' : '编辑字典项'"
    destroy-on-close
    draggable
    width="500px"
  >
    <el-form ref="itemFormRef" :model="state.form" :rules="rules" label-width="100px">
      <el-form-item label="字典项名称" prop="name">
        <el-input v-model="state.form.name" clearable placeholder="请输入字典项名称" />
      </el-form-item>
      <el-form-item label="字典项值" prop="value">
        <el-tooltip
          :disabled="!lockIdentity"
          :enterable="false"
          content="系统内置字典的字典项仅允许修改名称、排序、启用状态"
          effect="dark"
          placement="top"
        >
          <el-input v-model="state.form.value" :disabled="lockIdentity" clearable placeholder="请输入字典项值" />
        </el-tooltip>
      </el-form-item>
      <el-form-item v-if="isTree" label="父级" prop="parentId">
        <el-tooltip
          :disabled="!lockIdentity"
          :enterable="false"
          content="系统内置字典的字典项仅允许修改名称、排序、启用状态"
          effect="dark"
          placement="top"
        >
          <el-tree-select
            v-model="state.form.parentId"
            :data="itemTree"
            :disabled="lockIdentity"
            :props="{ label: 'name', children: 'children' }"
            :render-after-expand="false"
            check-strictly
            clearable
            node-key="id"
            placeholder="无（顶级）"
          />
        </el-tooltip>
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input-number v-model="state.form.sort" :min="0" controls-position="right" placeholder="请输入排序" />
      </el-form-item>
      <el-form-item label="启用" prop="enable">
        <el-switch v-model="state.form.enable" :active-value="true" :inactive-value="false" />
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="cancel()">取 消</el-button>
        <el-button :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import { dyDictApi } from "@/api/modules/system/dict";

const itemFormRef = ref<FormInstance>();
const showDialog = ref(false);
const mode = ref<OpenDialogTypeWithoutView>("add");
const loading = ref(false);
/** 当前字典是否树形 */
const isTree = ref(false);
/** 所属字典是否系统内置 */
const isSystem = ref(false);
/** 编辑系统内置字典的已有字典项时，值/父级不可修改（新增不受限） */
const lockIdentity = computed(() => mode.value === "update" && isSystem.value);
/** 父级选项（当前字典的字典项树） */
const itemTree = ref<DictItemVO[]>([]);
const [state, reset] = useResettableReactive<{ form: DictItem }>({
  form: {
    id: "",
    dictId: "",
    value: "",
    name: "",
    parentId: "",
    sort: 0,
    enable: true
  }
});
const rules = reactive<FormRules>({
  name: [{ required: true, message: "字典项名称不能为空", trigger: "blur" }],
  value: [{ required: true, message: "字典项值不能为空", trigger: "blur" }]
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const cancel = () => {
  showDialog.value = false;
};
const onSubmit = () => {
  itemFormRef.value?.validate(async valid => {
    if (valid) {
      loading.value = true;
      try {
        await dyDictApi().addOrUpdateItem(state.form);
        ElMessage.success(mode.value === "add" ? "添加成功" : "修改成功");
        emits("onDataChange");
        showDialog.value = false;
      } catch (e) {
        /* empty */
      }
      loading.value = false;
    }
  });
};
const acceptParams = (dialogMode: OpenDialogTypeWithoutView, dict: DictVO, tree: DictItemVO[], data?: DictItemVO) => {
  mode.value = dialogMode;
  isTree.value = dict.tree;
  isSystem.value = !!dict.system;
  itemTree.value = tree;
  if (dialogMode !== "add" && data) {
    state.form = deepClone(data);
  } else {
    reset();
    state.form.dictId = dict.id;
    if (data?.id) {
      // 从某行新增子项
      state.form.parentId = data.id;
    }
  }
  showDialog.value = true;
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped></style>
