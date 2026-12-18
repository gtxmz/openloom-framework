<template>
  <div
    :class="{ disabled: disabled, 'is-error': isInvalid }"
    class="ipAddressComp"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
  >
    <ul :class="{ noborder: isInvalid }" class="ipAddress">
      <li v-for="(item, index) in ipAddress" :key="index">
        <input
          :ref="el => getInputRef(el, index)"
          v-model="item.value"
          :disabled="disabled"
          class="ipInputClass"
          type="text"
          @blur="handleBlur"
          @input="checkIpVal(item)"
          @keyup="$event => turnIpPosition(item, index, $event)"
          @mouseup="handleMouseUp(index)"
        />
        <div />
      </li>
    </ul>
    <span class="el-input__suffix">
      <span v-show="clearable && hovering && notEmpty" class="el-input__suffix-inner">
        <i class="el-icon el-input__icon el-input__clear" @click="clear()">
          <circle-close />
        </i>
      </span>
    </span>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { useFormItem } from "element-plus";
import { CircleClose } from "@element-plus/icons-vue";

//鼠标是否移入
const hovering = ref(false);
//数据是否不为空
const notEmpty = computed(() => {
  return ipAddress.value.some(item => item.value);
});
// 接收来自上层的数据
const modelValue = defineModel<string>({ required: false, default: "" });
const { disabled = false, clearable = false } = defineProps<{ disabled?: boolean; clearable?: boolean }>();
// 更新数据
const emits = defineEmits<{
  (e: "update:value", value: string): void;
  (e: "blur"): void;
}>();
const formItem = useFormItem();
const isInvalid = computed(() => {
  return formItem?.formItem?.validateState === "error";
});
// 存储四个ref
const ipInputRefs = ref<HTMLInputElement[]>([]);
// 存储左右标识位
let markFlag = ref([
  {
    left: false,
    right: false
  },
  {
    left: false,
    right: false
  },
  {
    left: false,
    right: false
  },
  {
    left: false,
    right: false
  }
]);
// 更新标识
let flag = ref(false);
//鼠标移出
const handleMouseLeave = (_: MouseEvent) => {
  hovering.value = false;
};
//鼠标移入
const handleMouseEnter = (_: MouseEvent) => {
  hovering.value = true;
};
// 鼠标点击
const handleMouseUp = (index: any) => {
  let input = ipInputRefs.value[index];
  // 全为false
  markFlag.value.forEach(item => {
    item.left = false;
    item.right = false;
  });
  // 证明在开始阶段
  markFlag.value[index].left = input.selectionStart === 0;
  // 证明在结束
  markFlag.value[index].right = input.selectionStart === (input.value || "").length;
};

// 获取四个input refs
const getInputRef = (el: any, index: number) => {
  if (el) {
    ipInputRefs.value[index] = el;
  }
};
// 声明IP存储类型
interface IpType {
  value: string;
}
// 定义要显示的四个ip
const ipAddress = ref<IpType[]>([
  {
    value: ""
  },
  {
    value: ""
  },
  {
    value: ""
  },
  {
    value: ""
  }
]);
// 初始化显示数据
const initShowData = () => {
  // 判断不合理行为
  if (modelValue.value === "") {
    ipAddress.value.forEach(item => {
      item.value = "";
    });
  } else {
    //console.log(modelValue.value);
    let ipList = modelValue.value.split(".");
    ipAddress.value.forEach((item: IpType, index: number) => {
      item.value = ipList[index];
    });
  }
};
const clear = () => {
  ipAddress.value.forEach(item => {
    item.value = "";
  });
};
// 检查ip输入
const checkIpVal = (item: any) => {
  let val = item.value;
  //console.log(val, "===========");
  // 处理非数字
  val = val.toString().replace(/[^0-9]/g, "");
  val = parseInt(val, 10);
  if (isNaN(val)) {
    val = "";
  } else {
    val = val < 0 ? 0 : val;
    if (val > 255) {
      // 判断val是几位数
      let num = (val + "").length;
      if (num > 3) {
        val = parseInt((val + "").substring(0, 3));
      } else {
        val = 255;
      }
    }
  }
  item.value = val;
  //console.log(item.value, "=========");
};

// 判断光标左右移动位置
const turnIpPosition = (item: IpType, index: number, event: any) => {
  let e = event || window.event;
  if (e.keyCode === 37) {
    // 左箭头向左跳转，左一不做任何措施
    if (index === 0) {
      return;
    }
    if (e.currentTarget.selectionStart === 0) {
      if (markFlag.value[index].left) {
        handleFocus(index - 1, "toLeft");
        markFlag.value[index].left = false;
        markFlag.value[index].right = false;
      } else {
        //console.log("左键设置了,", index);
        markFlag.value[index].left = true;
      }
    } else {
      markFlag.value[index].right = false;
      markFlag.value[index].left = false;
    }
  } else if (e.keyCode === 39) {
    // 右箭头向右跳转，右一不做任何措施
    markFlag.value[index].left = false;
    let start = e.currentTarget.selectionStart;
    if (index !== 3 && start === item.value.toString().length) {
      if (markFlag.value[index].right) {
        handleFocus(index + 1, "toRight");
        markFlag.value[index].left = false;
        markFlag.value[index].right = false;
      } else {
        markFlag.value[index].right = true;
      }
    } else {
      markFlag.value[index].right = false;
    }
  } else if (e.keyCode === 8) {
    //console.log("删除键把当前数据删除完毕后会跳转到前一个input");
    // 删除键把当前数据删除完毕后会跳转到前一个input，左一不做任何处理
    if (index !== 0 && e.currentTarget.selectionStart === 0) {
      if (markFlag.value[index].left) {
        ipInputRefs.value[index - 1].focus();
        markFlag.value[index].left = false;
      } else {
        //console.log("左键设置了删除,", index);
        markFlag.value[index].left = true;
      }
    }
  } else if (e.keyCode === 13 || e.keyCode === 32) {
    //console.log("回车键、空格键、冒号均向右跳转，右一不做任何措施");
    // 回车键、空格键、冒号均向右跳转，右一不做任何措施
    if (index !== 3) {
      ipInputRefs.value[index + 1].focus();
    }
  } else if (e.keyCode === 110 || e.keyCode === 190) {
    // 点 . 向右跳转，右一不做任何措施
    //console.log("点击");
    if (item.value === "") {
      return;
    }
    if (index !== 3) {
      ipInputRefs.value[index + 1].select();
    }
  } else if (item.value.toString().length === 3) {
    //console.log("满3位，光标自动向下一个文本框");
    // 满3位，光标自动向下一个文本框.
    if (index !== 3) {
      ipInputRefs.value[index + 1].setSelectionRange(0, 0);
    }
  }
};

// 处理聚焦
const handleFocus = (index: number, direction: string) => {
  // 设置当前位置为选中状态 toRight:从左边来的
  let input = ipInputRefs.value[index];
  input.focus();
  let value = input.value;
  // null 左右全部设置为true,可以直接跳转
  if ((value || "").length === 0) {
    markFlag.value[index].right = true;
    markFlag.value[index].left = true;
  } else {
    if (direction === "toRight") {
      // 可以直接跳回
      //console.log("右键focus,", index);
      markFlag.value[index].left = true;
      // 设置光标为左边第一个
      ipInputRefs.value[index].setSelectionRange(0, 0);
      // 设置上一个的右边标识为false
      markFlag.value[index - 1] && (markFlag.value[index - 1].right = false);
    } else {
      // 直接跳回
      markFlag.value[index].right = true;
      // 设置后一个侧边为false
      markFlag.value[index + 1] && (markFlag.value[index + 1].left = false);
    }
  }
};

// 格式化补零方法
/*const formatter = (val: string) => {
  let value = val.toString();
  if (value.length === 2) {
    value = "0" + value;
  } else if (value.length === 1) {
    value = "00" + value;
  } else if (value.length === 0) {
    value = "000";
  }
  return value;
};*/

// 监听数据变化,并初始化显示四个数据
watch(
  () => modelValue.value,
  () => {
    //console.log("变化了~", modelValue.value);
    if (flag.value) {
    } else {
      initShowData();
    }
  },
  {
    immediate: true
  }
);

// 监听ipAddress数据变化
watch(
  ipAddress,
  () => {
    let ip = ipAddress.value
      .map(item => {
        if (item.value !== null) {
          return item.value + "";
        } else {
          return "0";
        }
      })
      .join(".");
    ip = ip.replace("..", ".").replace("..", ".");
    if (ip === ".") {
      ip = "";
    }
    modelValue.value = ip;
    flag.value = true;
    setTimeout(() => {
      flag.value = false;
    }, 100);
  },
  {
    deep: true
  }
);

const handleBlur = () => {
  emits("blur");
};
</script>
<style lang="scss" scoped>
.disabled {
  cursor: not-allowed;
  background-color: #f5f7fa;

  .ipAddress {
    li {
      .ipInputClass {
        color: #c3c4cc;
        cursor: not-allowed;
      }
    }
  }
}

.ipAddress {
  display: flex;
  //width: 220px;
  align-items: stretch;
  height: 100%;
  line-height: 100%;
  padding-inline-start: 0;
  box-sizing: border-box;
  margin: 0;
}
.ipAddress.noborder {
  border: none;
}

.ipAddress li {
  display: flex;
  flex: 1;
  height: 100%;
  position: relative;
  margin: 0;
  list-style-type: none;
}

.ipInputClass {
  border: none;
  width: 100%;
  height: 100%;
  line-height: 100%;
  text-align: center;
  color: #606266;
  background: transparent;
}

.ipAddress li div {
  position: absolute;
  bottom: 12px;
  right: 0;
  border-radius: 50%;
  background: #b6b8bc;
  width: 2px;
  height: 2px;
}

/*只需要3个div*/
.ipAddress li:last-child div {
  display: none;
}

/*取消掉默认的input focus状态*/
.ipAddress input:focus {
  outline: none;
}
.ipAddressComp.is-error {
  border: 1px solid var(--el-color-danger);
  border-radius: var(--el-border-radius-base);
  //transition: border-color 0.3s;
}
.ipAddressComp {
  display: flex;
  align-items: stretch;
  height: 100%;
  line-height: 100%;
  width: 100%;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  padding: 0 10px;
}
.el-input__clear {
  cursor: pointer;
}

.el-input__suffix {
  width: 22px;
  height: auto;
}
</style>
