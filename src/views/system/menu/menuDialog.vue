<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="
      (state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看') +
      '（' +
      state.form.platform +
      '）'
    "
    destroy-on-close
    draggable
    width="900px"
  >
    <el-form ref="menuDialogFormRef" :model="state.form" :rules="rules" label-width="100px">
      <!-- 菜单类型区域，使用 flex 布局占2行 -->
      <div class="type-row">
        <div class="type-info">
          <el-form-item label="上级目录" prop="parentId">
            <el-tree-select
              v-model="state.form.parentId"
              :data="state.menuTree"
              :disabled="parentDisabled"
              :props="{ label: 'title' }"
              check-strictly
              clearable
              node-key="id"
            />
          </el-form-item>
          <el-form-item label="菜单图标" prop="icon">
            <SelectIcon
              v-model:icon-value="state.form.icon"
              :disabled="state.form.type === 'BTN' || viewMode"
              :platform="state.form.platform === 'MOBILE' ? 'mobile' : 'pc'"
            />
          </el-form-item>
        </div>
        <div class="type-col">
          <el-form-item label="菜单类型" prop="type">
            <template #label>
              <span class="icon-container">
                菜单类型
                <IconHelp>
                  报表类型与菜单里面挂报表链接不同之处在于选择报表类型后打开报表会自动登录<br />
                  而选择菜单类型并设置网址后只会打开该地址，没有身份信息<br />
                  若要新增权限按钮，请到对应的菜单右侧点击新增
                </IconHelp>
              </span>
            </template>
            <el-radio-group
              v-model="state.form.type"
              :disabled="viewMode || state.dialog.mode === 'update'"
              @change="onMenuTypeChange"
            >
              <el-radio value="DIR" border :disabled="isTypeOptionDisabled('DIR')">目录</el-radio>
              <el-radio value="MENU" border :disabled="isTypeOptionDisabled('MENU')">静态页面</el-radio>
              <el-radio value="DYNAMIC_PAGE" border :disabled="isTypeOptionDisabled('DYNAMIC_PAGE')">动态页面</el-radio>
              <el-radio value="FINE_REPORT" border :disabled="isTypeOptionDisabled('FINE_REPORT')">报表</el-radio>
              <el-radio value="BTN" border :disabled="isTypeOptionDisabled('BTN')">权限按钮</el-radio>
            </el-radio-group>
          </el-form-item>
        </div>
      </div>
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="菜单标题" prop="title">
            <el-input v-model="state.form.title" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="路由地址" prop="path">
            <el-input
              v-model="state.form.path"
              :disabled="state.form.type === 'BTN' || viewMode || state.form.path === HOME_URL"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item v-if="state.form.type !== 'DYNAMIC_PAGE'" label="组件路径" prop="component">
            <template #label>
              <span class="icon-container">
                组件路径
                <IconHelp>
                  选择菜单对应的 Vue 组件文件；根据菜单所属平台自动过滤可选范围：<br />
                  PC 端不含移动端页面目录（@/views/mobile），移动端仅移动端页面目录可选
                </IconHelp>
              </span>
            </template>
            <el-cascader
              v-model="component"
              :disabled="
                (state.form.type !== 'MENU' && !state.form.isIframe) ||
                viewMode ||
                !!state.form.url ||
                state.form.type === 'FINE_REPORT'
              "
              :options="compTree"
            >
              <template #default="{ data }">
                <span>{{ data.label }}</span>
                <el-tag v-if="data.framework" size="small" type="info" effect="plain" style="margin-left: 6px">框架</el-tag>
              </template>
            </el-cascader>
          </el-form-item>
          <el-form-item v-else label="动态页面" prop="dynamicPageId">
            <DynamicPageSelect v-model="state.form.dynamicPageId" :disabled="viewMode" :platform="dynamicPagePlatform" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="权限" prop="perms">
            <template #label>
              <span class="icon-container">
                权限<IconHelp>权限按钮标识，与后端对应<br />若有多个以英文逗号分隔</IconHelp>
              </span>
            </template>
            <el-input v-model="state.form.perms" :disabled="state.form.type !== 'BTN' || viewMode" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="报表地址" prop="fineReport">
            <template #label>
              <span class="icon-container">
                报表地址
                <IconHelp>
                  系统部署时需要将报表地址进行反向代理以解决跨域问题<br />此处填写就不需要协议类型、ip、域名以及端口<br />
                  直接填/webroot/decision/view/report?viewlet=***.cpt<br />用户访问时会自动生成单点登录地址并登录
                </IconHelp>
              </span>
            </template>
            <el-input
              v-model="state.form.reportUrl"
              :autosize="{ minRows: 1, maxRows: 4 }"
              :disabled="state.form.type !== 'FINE_REPORT' || viewMode"
              clearable
              type="textarea"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="排序" prop="sort">
            <el-input-number v-model="state.form.sort" :disabled="viewMode" :max="SORT_MAX" :min="0" :step="SORT_STEP" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="内嵌" prop="isIframe">
            <template #label>
              <span class="icon-container"> 内嵌<IconHelp>以iframe方式内嵌展示</IconHelp> </span>
            </template>
            <el-switch
              v-model="state.form.isIframe"
              :disabled="(state.form.type !== 'MENU' && state.form.type !== 'FINE_REPORT') || viewMode"
              @change="onIframeChange"
            />
          </el-form-item>
        </el-col>
        <el-col :span="18">
          <el-form-item label="网址" prop="url">
            <template #label>
              <span class="icon-container"> 网址<IconHelp>网址不为空时将忽略组件路径，打开该菜单即打开该网址</IconHelp> </span>
            </template>
            <el-input v-model="state.form.url" :disabled="state.form.type !== 'MENU' || viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="隐藏" prop="isHide">
            <template #label>
              <span class="icon-container">
                隐藏<IconHelp>隐藏的菜单通过地址可以访问但是<br />不会出现在系统左侧的菜单列表中</IconHelp>
              </span>
            </template>
            <el-switch
              v-model="state.form.isHide"
              :disabled="viewMode || state.form.path === HOME_URL || state.form.type === 'BTN'"
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="缓存" prop="isKeepAlive">
            <template #label>
              <span class="icon-container">
                缓存<IconHelp>不缓存则每次切换标签页都是重新打开<br />对于内嵌的网页或报表会自动缓存，忽略此处的配置</IconHelp>
              </span>
            </template>
            <el-switch
              v-model="state.form.isKeepAlive"
              :disabled="(state.form.type !== 'MENU' && state.form.type !== 'DYNAMIC_PAGE') || viewMode"
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="固定" prop="isAffix">
            <template #label>
              <span class="icon-container">
                固定<IconHelp>固定的标签页没有关闭按钮并且会自动出现在标签栏中，不论是否打开</IconHelp>
              </span>
            </template>
            <el-switch
              v-model="state.form.isAffix"
              :disabled="
                (state.form.type !== 'MENU' && state.form.type !== 'FINE_REPORT' && state.form.type !== 'DYNAMIC_PAGE') ||
                viewMode
              "
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="是否全屏" prop="isFull">
            <template #label>
              <span class="icon-container">
                是否全屏
                <IconHelp>
                  当菜单是报表或者其他网址类时若没有配置为内嵌，则本配置不可用<br />因为点击菜单时是打开新的浏览器页签，是否全屏由浏览器决定
                </IconHelp>
              </span>
            </template>
            <el-switch
              v-model="state.form.isFull"
              :disabled="
                (state.form.type !== 'MENU' && state.form.type !== 'FINE_REPORT' && state.form.type != 'DYNAMIC_PAGE') ||
                viewMode ||
                (!state.form.isIframe && !!state.form.url)
              "
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="系统菜单" prop="isSystem">
            <template #label>
              <span class="icon-container">
                系统
                <IconHelp>
                  系统菜单默认只有超级管理员可以访问，除非手动分配
                  <br />即便手动分配了菜单权限，若接口需要超级管理员权限的也会无法访问
                  <br />本字段主要作用是将该部分菜单从公司/租户管理员中过滤掉 <br />因为其默认能访问所有菜单
                </IconHelp>
              </span>
            </template>
            <el-switch v-model="state.form.isSystem" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="水印" prop="showUserInfo">
            <template #label>
              <span class="icon-container"> 水印<IconHelp>页面将显示用户信息的水印</IconHelp> </span>
            </template>
            <el-switch
              v-model="state.form.showUserInfo"
              :disabled="
                (state.form.type !== 'MENU' && state.form.type !== 'FINE_REPORT' && state.form.type !== 'DYNAMIC_PAGE') ||
                viewMode
              "
            />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="全局菜单" prop="global">
            <template #label>
              <span class="icon-container"> 全局<IconHelp>全局的菜单（系统菜单除外）所有人都具备权限</IconHelp> </span>
            </template>
            <el-switch v-model="state.form.global" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="启用" prop="disabled">
            <el-switch v-model="state.form.enable" :active-value="true" :disabled="viewMode" :inactive-value="false" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="state.form.remark" :rows="3" type="textarea" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="state.dialog.show = false">取 消</el-button>
        <el-button v-if="!viewMode" :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, reactive, ref, watch } from "vue";
import { ElMessage, ElTreeSelect, FormInstance, FormRules } from "element-plus";
import { HOME_URL } from "@/config";
import { menuApi } from "@/api/modules/system/menu";
import SelectIcon from "@/components/SelectIcon/index.vue";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import IconHelp from "@/components/IconHelp/index.vue";
import DynamicPageSelect from "@/components/SelectDynamicPage/index.vue";
import { getExtraPageComponents } from "@/routers/pageComponents";
import { type DesignerPlatform } from "@/components/designer/types";
import type { InternalRuleItem, ValidateOption, Value, Values } from "async-validator";

const menuDialogFormRef = ref<FormInstance>();
// 组件路径候选：业务项目注册的页面（createOpenloomApp 的 pageComponents）与包内内置 views 合并，键一致时业务优先；
// 按路径字典序排序，保证级联列表中业务组件与包内组件交错有序而非整体追加在后
const extraPageComponents = getExtraPageComponents();
const components = Object.entries({ ...import.meta.glob("@/views/**/*.vue"), ...extraPageComponents }).sort((a, b) =>
  a[0].localeCompare(b[0])
);
// 业务页面键集合：级联下拉中包内（框架）组件据此打"框架"标签
const businessPageKeys = new Set(Object.keys(extraPageComponents));
const compTree = ref<BaseTreeType[]>([]);
const component = ref<string[]>(); //组件的Cascader(级联选择器)控件对应的值
const [state, reset] = useResettableReactive<MenuDialogProps>({
  form: {
    id: "",
    parentId: "",
    title: "",
    type: "MENU",
    platform: "PC",
    path: "",
    sort: 0,
    redirect: "",
    icon: "",
    component: "",
    url: "",
    perms: "",
    isHide: false,
    isKeepAlive: true,
    isAffix: false,
    isFull: false,
    isIframe: false,
    isSystem: false,
    showUserInfo: false,
    global: false,
    enable: true
  },
  dialog: {
    show: false,
    mode: "add"
  },
  menuTree: []
});
const loading = ref(false);
// 动态页面选择器的平台过滤：state.form.platform 为大写（"PC"/"MOBILE"），
// 转换为组件需要的 DesignerPlatform 小写数组（"pc"/"mobile"）
const dynamicPagePlatform = computed<DesignerPlatform[]>(() => [state.form.platform === "MOBILE" ? "mobile" : "pc", "all"]);

//表单验证规则
const rules = reactive<FormRules<Omit<MenuProps, "children">>>({
  parentId: [
    {
      required: false,
      trigger: "blur",
      validator: (
        _rule: InternalRuleItem,
        value: Value,
        callback: (error?: string | Error) => void,
        _source: Values,
        _options: ValidateOption
      ) => {
        if (!!value && value === state.form.id) {
          return callback(new Error("上级菜单不能是自己"));
        }
        return callback();
      }
    }
  ],
  title: [{ required: true, message: "菜单标题不能为空", trigger: "blur" }],
  type: [{ required: true, message: "菜单类型不能为空", trigger: "blur" }],
  path: [
    {
      required: false,
      trigger: "blur",
      validator: (
        _rule: InternalRuleItem,
        value: Value,
        callback: (error?: string | Error) => void,
        _source: Values,
        _options: ValidateOption
      ) => {
        if (state.form.type !== "BTN") {
          if (!value) {
            return callback(new Error("路由地址不能为空"));
          } else {
            let reg = new RegExp(/^\/([a-z]|[A-Z]|\d|\/|:)+$/);
            if (!reg.test(value)) {
              return callback(new Error("只允许字母与数字，以/开头并且不以/结尾"));
            }
          }
        }
        return callback();
      }
    }
  ],
  sort: [{ required: true, message: "菜单排序不能为空", trigger: "blur" }],
  redirect: [
    {
      required: false,
      trigger: "blur",
      validator: (
        _rule: InternalRuleItem,
        value: Value,
        callback: (error?: string | Error) => void,
        _source: Values,
        _options: ValidateOption
      ) => {
        if (value && state.form.type !== "DIR") {
          return callback(new Error("路由重定向仅类型为目录时需要"));
        } else if (!value && state.form.type === "DIR") {
          return callback(new Error("类型为目录时路由重定向不能为空"));
        } else if (value && state.form.type === "DIR") {
          let reg = new RegExp(/^\/([a-z]|[A-Z]|\d|\/)+$/);
          if (!reg.test(value)) {
            return callback(new Error("只允许字母与数字，以/开头并且不以/结尾"));
          }
        }
        return callback();
      }
    }
  ],
  component: [
    {
      required: false,
      trigger: "blur",
      validator: (
        _rule: InternalRuleItem,
        value: Value,
        callback: (error?: string | Error) => void,
        _source: Values,
        _options: ValidateOption
      ) => {
        if (value && state.form.type !== "MENU") {
          return callback(new Error("组件路径仅类型为静态页面时需要"));
        } else if (!value && state.form.type === "MENU" && !state.form.url) {
          return callback(new Error("类型为静态页面时组件路径不能为空"));
        }
        if (value && state.form.type === "MENU") {
          if (value.toUpperCase().endsWith(".VUE")) {
            return callback(new Error("组件路径不要包含.vue后缀"));
          }
          if (!value.startsWith("/")) {
            return callback(new Error("组件路径要以/开头"));
          }
          let lower = value.toLowerCase();
          if (lower.startsWith("/src") || lower.startsWith("/views") || lower.startsWith("/src/views")) {
            return callback(new Error("组件路径不要以src或views目录起始"));
          }
          let path = ("/src/views" + lower + ".vue").toLowerCase();
          if (!components.some(item => item[0].toLowerCase() === path)) {
            return callback(new Error("组件路径不存在"));
          }
        }
        return callback();
      }
    }
  ],
  dynamicPageId: [
    {
      required: false,
      trigger: "blur",
      validator: (
        _rule: InternalRuleItem,
        value: Value,
        callback: (error?: string | Error) => void,
        _source: Values,
        _options: ValidateOption
      ) => {
        if (!value && state.form.type === "DYNAMIC_PAGE") {
          return callback(new Error("动态页面配置不能为空"));
        }
        return callback();
      }
    }
  ],
  url: [
    {
      required: false,
      trigger: "blur",
      validator: (
        _rule: InternalRuleItem,
        value: Value,
        callback: (error?: string | Error) => void,
        _source: Values,
        _options: ValidateOption
      ) => {
        if (!value && state.form.isIframe && state.form.type !== "FINE_REPORT") {
          return callback(new Error("内嵌网页时网页地址不能为空"));
        }
        return callback();
      }
    }
  ],
  perms: [
    {
      required: false,
      trigger: "blur",
      validator: (
        _rule: InternalRuleItem,
        value: Value,
        callback: (error?: string | Error) => void,
        _source: Values,
        _options: ValidateOption
      ) => {
        if (value && state.form.type !== "BTN") {
          return callback(new Error("权限标识仅在类型为权限按钮时需要"));
        } else if (!value && state.form.type === "BTN") {
          return callback(new Error("类型为权限按钮时权限标识不能为空"));
        }
        return callback();
      }
    }
  ],
  isHide: [{ required: true, message: "是否隐藏不能为空", trigger: "blur" }],
  isKeepAlive: [{ required: true, message: "是否缓存不能为空", trigger: "blur" }],
  isAffix: [{ required: true, message: "是否固定页签不能为空", trigger: "blur" }],
  isFull: [{ required: true, message: "是否全屏不能为空", trigger: "blur" }],
  isIframe: [{ required: true, message: "是否内嵌网页不能为空", trigger: "blur" }],
  isSystem: [{ required: true, message: "是否系统菜单不能为空", trigger: "blur" }],
  global: [{ required: true, message: "是否全局菜单不能为空", trigger: "blur" }]
});
const viewMode = ref(true);
// 从操作列点击新增时上级目录是否锁定（此时父级类型决定菜单类型可选范围）
const parentLocked = ref(false);

/** 在菜单树中查找指定 id 的节点 */
const findMenuNode = (nodes: MenuProps[], id?: string): MenuProps | undefined => {
  if (!id) return undefined;
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const found = findMenuNode(node.children, id);
      if (found) return found;
    }
  }
  return undefined;
};

/** 当前上级目录对应的菜单类型（无上级或未找到时为 undefined） */
const parentType = computed<MenuProps["type"] | undefined>(() => findMenuNode(state.menuTree, state.form.parentId)?.type);

/** 是否移动端菜单：移动端菜单是扁平结构，页面直接挂顶级，没有目录层级 */
const isMobilePlatform = computed(() => state.form.platform === "MOBILE");
/** 移动端 + 左上角新增：只能新增静态页面/动态页面，且上级目录必须为空 */
const mobileTopLevelAdd = computed(() => isMobilePlatform.value && state.dialog.mode === "add" && !parentLocked.value);
/** 移动端 + 编辑：上级目录与菜单类型都不允许修改 */
const mobileUpdateLocked = computed(() => isMobilePlatform.value && state.dialog.mode === "update");
/**
 * 上级目录是否禁用：查看模式、从操作列新增（锁定为点击行）、
 * 移动端左上角新增（只能挂顶级）、移动端编辑（不允许改变层级）
 */
const parentDisabled = computed(
  () => viewMode.value || parentLocked.value || mobileTopLevelAdd.value || mobileUpdateLocked.value
);

/**
 * 菜单类型选项是否禁用：
 * - 从操作列新增（父级锁定）：父级为静态页面/动态页面时仅权限按钮可用；
 *   父级为目录时除权限按钮外均可选
 * - 移动端从表格左上角新增：仅静态页面/动态页面可选
 * - 从表格左上角新增：权限按钮不可选择
 * （编辑模式下由 radio-group 的 disabled 统一置灰）
 */
const isTypeOptionDisabled = (type: MenuProps["type"]) => {
  if (parentLocked.value) {
    if (parentType.value === "MENU" || parentType.value === "DYNAMIC_PAGE") {
      return type !== "BTN";
    }
    return type === "BTN";
  }
  if (mobileTopLevelAdd.value) {
    return type !== "MENU" && type !== "DYNAMIC_PAGE";
  }
  return type === "BTN";
};

/** 排序值的步长与上限（同时用于模板中排序输入框的 step / max） */
const SORT_STEP = 10;
const SORT_MAX = 9999990;
/** 最近一次自动填入的排序值：用户手改过排序后，切换上级目录不再覆盖其输入 */
const autoSort = ref<number>();
//请求序号：上级目录连续切换时只采纳最后一次请求的结果，避免慢响应把旧层级的排序值回填进来
let sortReqSeq = 0;

/** 取目标层级下的最大排序值 + 步长，作为新增菜单的排序默认值 */
const applyDefaultSort = async () => {
  const seq = ++sortReqSeq;
  try {
    const { data } = await menuApi().getMaxSort(state.form.platform, state.form.parentId);
    //响应回来时对话框可能已关闭或已切换为编辑模式，此时不能再改写表单
    if (seq !== sortReqSeq || state.dialog.mode !== "add") return;
    autoSort.value = Math.min((data ?? 0) + SORT_STEP, SORT_MAX);
    state.form.sort = autoSort.value;
  } catch {
    //取默认值失败不阻塞新增，排序仍可由用户手填（错误提示由全局响应拦截器给出）
    if (seq === sortReqSeq) autoSort.value = undefined;
  }
};

//上级目录变化时重算排序默认值：新增模式下换了层级，排序就该跟着新层级走
watch(
  () => state.form.parentId,
  () => {
    if (state.dialog.mode !== "add") return;
    //用户已手改过排序则尊重其输入
    if (autoSort.value !== undefined && state.form.sort !== autoSort.value) return;
    applyDefaultSort();
  }
);
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const acceptParams = (params: MenuDialogProps) => {
  //上级目录的原值：赋值后若与原值相同，watch 不会触发，需要在末尾补一次排序默认值计算
  const parentIdBefore = state.form.parentId;
  viewMode.value = params.dialog.mode === "view";
  // 从操作列点击新增时，上级目录锁定为点击行且不可修改
  parentLocked.value = !!params.parentLocked && params.dialog.mode === "add";
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
    lastMenuType.value = state.form.type;
  } else {
    reset();
    if (params.form !== ({} as MenuProps)) {
      Object.keys(params.form).forEach(key => {
        state.form[key] = deepClone(params.form[key]);
      });
    }
  }
  menuDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
  state.menuTree = deepClone(params.menuTree);
  setSelectable(state.menuTree);
  // 从操作列新增且上级目录为静态页面/动态页面时，菜单类型强制为权限按钮
  if (parentLocked.value && (parentType.value === "MENU" || parentType.value === "DYNAMIC_PAGE")) {
    state.form.type = "BTN";
  }
  if (state.dialog.mode === "add") {
    //上一次对话框遗留的自动排序值与在途请求都要作废，否则会干扰本次默认值
    autoSort.value = undefined;
    sortReqSeq++;
    //移动端左上角新增：菜单只能挂顶级，上级目录强制置空（禁用态由 parentDisabled 控制）
    if (mobileTopLevelAdd.value) {
      state.form.parentId = undefined;
    }
  }
  //先将state.form.component的字符串值解析成数组作为component的默认值
  let arr = state.form.component ? state.form.component.split("/") : [];
  if (arr) {
    if (arr[0] === "") {
      arr.shift();
    }
  }
  component.value = arr;
  // 由于Cascader(级联选择器)控件的数据是数组，而本字段是字符串，故用component这个ref去承接数组数据
  // state.form.component做成计算值根据component的值实时自动计算
  state.form.component = computed(() => {
    let length = component.value?.length || 0;
    return (length > 0 ? "/" : "") + component.value?.join("/");
  });
  //新增时给出排序默认值（目标层级最大排序值 + 步长）；
  //上级目录发生过变化时由 parentId 的 watch 触发，此处只补值未变化、watch 不会触发的场景
  if (state.dialog.mode === "add" && state.form.parentId === parentIdBefore) {
    applyDefaultSort();
  }
};
//设置菜单树中菜单项在上级目录中是否可以选择
const setSelectable = (menuTree: MenuProps[]) => {
  menuTree.forEach(item => {
    if (item.disabled === void 0) {
      item.disabled = !item.enable;
    }
    if (!item.disabled) {
      item.disabled = true;
      switch (state.form.type) {
        case "BTN":
          item.disabled = item.type === "BTN";
          break;
        case "MENU":
        case "DYNAMIC_PAGE":
          item.disabled = item.type !== "DIR";
          break;
        case "DIR":
          item.disabled = item.type !== "DIR";
          break;
        case "FINE_REPORT":
          item.disabled = item.type !== "DIR";
          break;
        default:
          break;
      }
    }
    if (item.children) {
      setSelectable(item.children);
    }
  });
};
const clearValidate = () => {
  menuDialogFormRef.value?.clearValidate();
};
const lastMenuType = ref<string | number | boolean | undefined>();
const onMenuTypeChange = (value: string | number | boolean | undefined) => {
  clearValidate();
  switch (value) {
    case "BTN":
      if (!parentLocked.value) {
        state.form.parentId = undefined;
      }
      state.form.path = "";
      state.form.redirect = "";
      state.form.component = "";
      state.form.isIframe = false;
      state.form.url = "";
      state.form.isAffix = false;
      state.form.isFull = false;
      state.form.showUserInfo = false;
      state.form.icon = "";
      state.form.isKeepAlive = false;
      state.form.reportUrl = undefined;
      break;
    case "MENU":
      if (!parentLocked.value && (lastMenuType.value === "DIR" || lastMenuType.value === "BTN")) {
        state.form.parentId = undefined;
      }
      state.form.redirect = "";
      state.form.perms = "";
      state.form.isKeepAlive = true;
      state.form.reportUrl = undefined;
      break;
    case "DYNAMIC_PAGE":
      if (!parentLocked.value && (lastMenuType.value === "DIR" || lastMenuType.value === "BTN")) {
        state.form.parentId = undefined;
      }
      state.form.redirect = "";
      state.form.perms = "";
      state.form.isKeepAlive = true;
      state.form.reportUrl = undefined;
      state.form.component = "";
      break;
    case "DIR":
      if (!parentLocked.value) {
        state.form.parentId = undefined;
      }
      state.form.component = "";
      state.form.perms = "";
      state.form.isKeepAlive = false;
      state.form.isIframe = false;
      state.form.url = "";
      state.form.isAffix = false;
      state.form.isFull = false;
      state.form.showUserInfo = false;
      state.form.reportUrl = undefined;
      break;
    case "FINE_REPORT":
      if (!parentLocked.value && (lastMenuType.value === "DIR" || lastMenuType.value === "BTN")) {
        state.form.parentId = undefined;
      }
      state.form.isIframe = true;
      state.form.isKeepAlive = false;
      state.form.component = "";
      state.form.redirect = "";
      state.form.perms = "";
      state.form.url = "";
      break;
    default:
      break;
  }
  setSelectable(state.menuTree);
};
const onIframeChange = (val: boolean | string | number) => {
  if (!val) {
    if (state.form.type === "FINE_REPORT" || (state.form.type === "MENU" && state.form.url)) {
      state.form.isFull = false;
    }
  }
};
const onSubmit = () => {
  loading.value = true;
  menuDialogFormRef.value?.validate(async valid => {
    if (valid) {
      menuApi()
        .addOrUpdate(state.form)
        .then(() => {
          ElMessage.success(`${state.form.id ? "更新" : "新增"}成功！`);
          state.dialog.show = false;
          loading.value = false;
          emits("onDataChange");
        })
        .catch(() => (loading.value = false));
    } else {
      loading.value = false;
    }
  });
};

const findOrAddComp = (path: string, parentList: string[], framework: boolean): BaseTreeType | undefined => {
  let level = 0;
  let comp: BaseTreeType | undefined;
  if (parentList.length === 0) {
    comp = compTree.value.find(item => item.value === path);
    if (!comp) {
      comp = {
        label: path,
        value: path,
        children: []
      };
      compTree.value.push(comp);
    }
    return comp;
  }
  while (level < parentList.length) {
    let list: BaseTreeType[] | undefined;
    let currentPath: string | undefined;
    if (level === 0) {
      list = compTree.value;
    } else {
      list = comp?.children;
    }
    currentPath = parentList[level];
    comp = list?.find(item => item.value === currentPath);
    if (!comp) {
      comp = {
        label: currentPath,
        value: currentPath,
        children: []
      };
      if (list) {
        list.push(comp);
      }
    }
    level++;
  }
  if (comp) {
    let newComp = comp.children.find(item => item.value === path);
    if (!newComp) {
      let obj = {
        label: path,
        value: path,
        children: [],
        framework
      };
      comp.children.push(obj);
      comp = obj;
    } else {
      comp = newComp;
    }
  }
  return comp;
};
const buildVueCompTree = () => {
  compTree.value = [];
  // @/views/mobile 文件夹前缀（对应 glob 路径 /src/views/mobile/）
  const mobilePrefix = "/src/views/mobile/";
  const isMobilePlatform = state.form.platform === "MOBILE";
  components.forEach(item => {
    const isMobileComp = item[0].startsWith(mobilePrefix);
    if (isMobilePlatform) {
      // MOBILE：只显示 mobile 文件夹及其内容
      if (!isMobileComp) return;
    } else {
      // PC：过滤掉 mobile 文件夹及其内容
      if (isMobileComp) return;
    }
    let fixedPath = item[0].slice(10, item[0].length - 4);
    let index = 0;
    let path = "";
    let parents: string[] = [];
    while (index < fixedPath.length && index >= 0) {
      let oldIndex = index;
      index = fixedPath.indexOf("/", index + 1);
      if (path) {
        parents.push(path);
      }
      if (index > oldIndex) {
        path = fixedPath.slice(oldIndex + 1, index);
      } else {
        path = fixedPath.slice(oldIndex + 1);
      }
    }
    findOrAddComp(path, parents, !businessPageKeys.has(item[0]));
  });
};
buildVueCompTree();
// 平台变化时重建组件树（PC 过滤 mobile 目录，MOBILE 只显示 mobile 目录）
watch(
  () => state.form.platform,
  () => buildVueCompTree()
);
defineExpose({
  acceptParams
});
</script>

<style lang="scss" scoped>
:deep(.el-cascader) {
  width: 100%;
}

.type-row {
  display: flex;
  gap: 20px;
  margin-bottom: 2px;
}

.type-col {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.type-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
:deep(.el-radio) {
  margin-bottom: 10px;
  margin-right: 10px;
}
</style>
