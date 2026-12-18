<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="mode === 'add' ? '新增' : mode === 'update' ? '更新' : '查看'"
    destroy-on-close
    draggable
    width="769px"
  >
    <el-form ref="dsFormRef" :model="state.form" :rules="rules" label-width="115px">
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="数据连接名" prop="name">
            <el-input v-model="state.form.name" :disabled="readonly" clearable placeholder="请输入数据连接名" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="数据库类型" prop="dbType">
            <template #label>
              <span class="icon-container">
                数据库类型
                <IconHelp>
                  选择要连接的数据库类型，选定后自动填充JdbcUrl模板<br />下拉中只列出内置驱动可用、或已上传自定义驱动的类型
                  <br />内置与自定义驱动都没有的类型不会出现
                </IconHelp>
              </span>
            </template>
            <el-select v-model="dbTypeId" :disabled="readonly" placeholder="请选择数据库类型" @change="dbTypeChange">
              <el-option v-for="item in state.configs" :key="item.id" :label="item.dbTypeName" :value="item.id" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="驱动" prop="driverClassName">
            <template #label>
              <span class="icon-container">
                驱动
                <IconHelp>
                  内置驱动来自服务端 classpath；自定义驱动由超级管理员在「JDBC 驱动」页面上传<br />
                  驱动停用只影响新建数据源时的选择，已建立的连接池不受影响
                </IconHelp>
              </span>
            </template>
            <el-select
              :disabled="readonly || !dbTypeId"
              :model-value="state.form.driverId ?? BUILTIN"
              placeholder="请选择驱动"
              style="width: 100%"
              @change="driverChange"
            >
              <el-option v-for="item in driverOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="JdbcUrl" prop="jdbcUrl">
            <el-input
              v-model="state.form.jdbcUrl"
              :disabled="readonly"
              autosize
              maxlength="1000"
              placeholder="请输入JdbcUrl"
              type="textarea"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="账号" prop="username">
            <el-input v-model="state.form.username" :disabled="readonly" clearable placeholder="请输入账号" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="密码" prop="password">
            <el-input
              v-model="state.form.password"
              :disabled="readonly"
              :placeholder="mode === 'add' ? '请输入密码' : '为空则不修改密码'"
              clearable
              type="password"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="列名转换" prop="nameConversion">
            <template #label>
              <span class="icon-container">
                列名转换
                <IconHelp>
                  设定实体类中的属性名与数据库字段名的转换关系<br />如果是手动执行SQL则此处配置不影响
                  <br />默认：属性名userAge->字段名userAge <br />下划线：属性名userAge->字段名user_age
                  <br />大下划线：属性名userAge->字段名USER_AGE <br />小驼峰：属性名UserAge->字段名userAge
                  <br />大驼峰：属性名userAge->字段名UserAge
                </IconHelp>
              </span>
            </template>
            <el-select v-model="state.form.nameConversion" :disabled="readonly" placeholder="请选择字段名转换规则">
              <el-option v-for="(item, index) in nameConversions" :key="index" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="结果限制" prop="resultSizeLimit">
            <template #label>
              <span class="icon-container">
                结果限制
                <IconHelp>
                  限制全局拉取数据至多多少条，避免OOM，超出限制会报错，小于等于0时不生效<br />
                  如果设置100后续有查询需要放大可以单独在<br />
                  .configure(o->o.setResultSizeLimit(100000))处设置<br />
                  手动执行的SQL同样受此配置影响
                </IconHelp>
              </span>
            </template>
            <el-input-number v-model="state.form.resultSizeLimit" :disabled="readonly" :min="-1" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="最大连接数" prop="maxPoolSize">
            <el-input-number v-model="state.form.maxPoolSize" :disabled="readonly" :max="100" :min="1" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="禁止删除" prop="deleteThrow">
            <template #label>
              <span class="icon-container">
                禁止删除
                <IconHelp>
                  通过EasyQuery执行删除时是否抛出异常<br />
                  可通过allowDeleteStatement(true)来实现临时允许<br />
                  手动执行的SQL不受影响
                </IconHelp>
              </span>
            </template>
            <el-switch v-model="state.form.deleteThrow" :active-value="true" :disabled="readonly" :inactive-value="false" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="事务排除" prop="untransaction">
            <template #label>
              <span class="icon-container">
                事务排除
                <IconHelp>
                  分析型数据源与关系型数据源混用时，可能需要为数据源做事务排除<br />
                  该属性可（数据源级）排除事务
                </IconHelp>
              </span>
            </template>
            <el-switch v-model="state.form.untransaction" :active-value="true" :disabled="readonly" :inactive-value="false" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="启用" prop="enable">
            <el-switch v-model="state.form.enable" :active-value="true" :disabled="readonly" :inactive-value="false" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="cancel()">取 消</el-button>
        <el-button v-if="mode !== 'view'" :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import { datasourceApi } from "@/api/modules/system/datasource";
import { nameConversions } from "@/utils/dict";
import IconHelp from "@/components/IconHelp/index.vue";

/** 驱动下拉中「内置驱动」的占位值（提交时 driverId 置空） */
const BUILTIN = "__builtin__";
const dsFormRef = ref<FormInstance>();
const showDialog = ref(false);
const mode = ref<OpenDialogType>("add");
const loading = ref(false);
const readonly = computed(() => mode.value === "view");
const dbTypeId = ref("");
const [state, reset] = useResettableReactive<{ form: DataSource; configs?: DataSourceConfig[] }>({
  form: {
    name: "", //数据连接名
    jdbcUrl: "",
    driverClassName: "",
    maxPoolSize: 10, //最大连接数
    enable: true, //是否启用
    untransaction: false, //事务排除，默认false
    dbType: "", //数据库类型
    configId: null, //数据库类型配置ID（同一方言可对应多个类型，需记录所选模板）
    driverId: null, //自定义驱动ID（为空表示内置驱动）
    deleteThrow: true, //是否删除时抛出异常
    nameConversion: "DEFAULT", //字段名转换规则
    resultSizeLimit: 10000 //单次查询的结果集限制，避免OO
  },
  configs: []
});

/** 当前选中的类型配置 */
const currentConfig = computed(() => state.configs?.find(item => item.id === dbTypeId.value));

/** 驱动下拉选项：内置（可用时）+ 该类型下启用的自定义驱动 */
const driverOptions = computed<{ value: string; label: string }[]>(() => {
  const config = currentConfig.value;
  if (!config) {
    return [];
  }
  const options: { value: string; label: string }[] = [];
  if (config.builtInDriverAvailable) {
    options.push({ value: BUILTIN, label: `内置（${config.driverClassName}）` });
  }
  (config.drivers ?? []).forEach(item => {
    const version = item.driverVersion ? ` ${item.driverVersion}` : "";
    options.push({ value: item.driverId, label: `${item.name}${version}（${item.driverClassName}）` });
  });
  //编辑时原驱动可能已停用（不在启用列表里），保留原值避免静默切到其他驱动
  const driverId = state.form.driverId;
  if (driverId && !options.some(item => item.value === driverId)) {
    options.push({ value: driverId, label: `${state.form.driverName || driverId}（已停用）` });
  } else if (!driverId && state.form.driverClassName && !options.some(item => item.value === BUILTIN)) {
    //历史数据源使用内置驱动但该驱动类在当前服务端不可加载时，仍回显原类名
    options.push({ value: BUILTIN, label: `内置（${state.form.driverClassName}）` });
  }
  return options;
});

/** 驱动下拉切换：内置回填类型默认驱动类名，自定义回填所选驱动的驱动类名 */
const driverChange = (value: string) => {
  const config = currentConfig.value;
  if (!config) {
    return;
  }
  if (value === BUILTIN) {
    state.form.driverId = null;
    state.form.driverClassName = config.driverClassName;
    return;
  }
  const option = config.drivers?.find(item => item.driverId === value);
  state.form.driverId = value;
  if (option) {
    state.form.driverClassName = option.driverClassName;
  }
};
const rules = reactive<FormRules<DataSource>>({
  name: [{ required: true, message: "数据连接名称不能为空", trigger: "blur" }],
  jdbcUrl: [{ required: true, message: "jdbcUrl不能为空", trigger: "blur" }],
  driverClassName: [{ required: true, message: "驱动的类名不能为空", trigger: "blur" }],
  maxPoolSize: [{ required: true, message: "最大连接数不能为空", trigger: "blur" }],
  enable: [{ required: true, message: "是否启用不能为空", trigger: "blur" }],
  dbType: [{ required: true, message: "数据库类型不能为空", trigger: "blur" }],
  deleteThrow: [{ required: true, message: "删除时是否抛出异常不能为空", trigger: "blur" }],
  nameConversion: [{ required: true, message: "字段名转换规则不能为空", trigger: "blur" }],
  resultSizeLimit: [{ required: true, message: "结果集限制不能为空", trigger: "blur" }]
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const cancel = () => {
  showDialog.value = false;
};
const onSubmit = () => {
  dsFormRef.value?.validate(async valid => {
    if (valid) {
      loading.value = true;
      try {
        if (mode.value === "add") {
          await datasourceApi().add(state.form);
          ElMessage.success("添加成功");
        } else {
          await datasourceApi().update(state.form);
          ElMessage.success("修改成功");
        }
        emits("onDataChange");
        showDialog.value = false;
      } catch (e) {
        /* empty */
      }
      loading.value = false;
    }
  });
};
const dbTypeChange = (value: string) => {
  dsFormRef.value?.clearValidate();
  const config = value ? state.configs?.find(item => item.id === value) : undefined;
  if (!config) {
    state.form.dbType = "";
    state.form.configId = null;
    state.form.driverId = null;
    state.form.driverClassName = "";
    return;
  }
  if (!state.form.jdbcUrl) {
    state.form.jdbcUrl = config.jdbcUrlTemplate;
  }
  state.form.dbType = config.dbType;
  state.form.configId = config.id;
  //切换类型后驱动必须重选：优先内置，其次该类型下第一个启用的自定义驱动
  if (config.builtInDriverAvailable) {
    state.form.driverId = null;
    state.form.driverClassName = config.driverClassName;
  } else {
    const first = config.drivers?.[0];
    state.form.driverId = first?.driverId ?? null;
    state.form.driverClassName = first?.driverClassName ?? "";
  }
};
/**
 * 反解数据源对应的类型配置行：优先按配置ID精确匹配；配置ID为空（内置数据源、历史数据）时
 * 先按方言过滤，同方言多行（Oracle 与 SAP HANA 共用 ORACLE）再用驱动类名定位
 */
const resolveConfig = (configs: DataSourceConfig[], data: DataSource) => {
  if (data.configId) {
    const exact = configs.find(item => item.id === data.configId);
    if (exact) {
      return exact;
    }
  }
  const sameType = configs.filter(item => item.dbType === data.dbType);
  if (sameType.length > 1) {
    return sameType.find(item => item.driverClassName === data.driverClassName) ?? sameType[0];
  }
  return sameType[0];
};
const acceptParams = (dialogMode: OpenDialogType, configs?: DataSourceConfig[], data?: DataSource) => {
  mode.value = dialogMode;
  if (dialogMode !== "add") {
    if (data) {
      state.form = deepClone(data);
      const config = resolveConfig(configs ?? [], data);
      if (config) {
        dbTypeId.value = config.id;
        //内置数据源与历史数据没有配置ID，回显命中后写回，保存即修正后续展示
        state.form.configId = config.id;
      } else {
        dbTypeId.value = "";
        state.form.configId = null;
      }
    }
  } else {
    dbTypeId.value = "";
    reset();
  }
  state.configs = configs;
  showDialog.value = true;
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped></style>
