<template>
  <div class="condition-help">
    <div class="help-line">
      业务数据字段直接以字段名使用（如 <code>amount</code>）；<code>data</code> 为整行数据，也可用
      <code>data.amount</code> 访问。表达式结果为 true 时走该分支（字符串 "true" 同样命中）。
    </div>
    <div class="help-line">
      支持 <code>&gt; &lt; &gt;= &lt;= == !=</code>（小数可直接比较）、<code>&amp;&amp;</code>（AND）/<code>||</code>（OR）/<code>!</code>、
      判空 <code>== null</code>、<code>IN</code>、<code>LIKE</code>（包含判断，直接写内容不加 %）；字符串字面量用引号（如 <code>'A'</code>，数字不加引号）。
    </div>
    <div class="help-line">
      流程变量：<code>operator</code> 为上一动作人（发起阶段等于发起人），<code>initiator</code> 为流程发起人，
      <code>instance</code> 为流程实例。常用 <code>operator.id</code>、<code>operator.grade</code>（审批等级，未维护为
      0，数值越大级别越高）、<code>operator.superiorId</code>（上级ID，为空表示已到顶）、
      <code>initiator.id</code>、<code>initiator.grade</code>。
    </div>
    <div class="help-line">
      账号与角色：<code>operator.account</code> / <code>initiator.account</code> 为登录账号（人员ID无需查库，可直接写
      <code>initiator.account == 'zhangsan'</code>）；<code>operator.roleCodes</code> / <code>initiator.roleCodes</code>
      为角色编码集合（含全局角色与岗位关联角色，仅启用角色），判定写法
      <code>'GROUP_LEADER' IN initiator.roleCodes</code>，编码在「角色管理」里维护。
    </div>
    <div class="help-line">
      发起前的选人探测以当前提交人作为发起人口径：发起阶段的分流请用 <code>operator</code> / <code>initiator</code>，
      不要依赖 <code>instance.*</code>（提交前无实例上下文）。
    </div>
    <div class="help-line">
      条件节点可连回人工节点形成循环：人工节点为「上级」时，每轮回到该节点都会以刚审批的人为基准取上级。
      若要在到顶时结束，须在条件里显式判断 <code>operator.superiorId == null</code>；否则该节点会因上级为空触发其
      「未匹配到人员」配置（报错/跳过）。
    </div>
    <div class="help-line">
      不支持多行语句、方法调用（如 compareTo/get）与 <code>new</code>；字段缺失或为 null 时比较结果为 false，
      <code>amount &gt; 100</code> 可直接书写无需判空。
    </div>
    <div class="help-line">示例：</div>
    <pre class="help-example">amount > 1000
type == 'A' && count >= 50
status == null || status IN ['A', 'B']
operator.grade >= 3 || operator.superiorId == null
initiator.account == 'zhangsan'
'GROUP_LEADER' IN initiator.roleCodes</pre>
  </div>
</template>

<script setup lang="ts">
// 条件分支表达式编写说明：供设置跳转条件弹窗与条件节点面板共用，保证两处文案一致
</script>

<style scoped lang="scss">
.condition-help {
  width: 100%;
  padding: 8px 10px;
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.7;
  color: #606266;
  background: #f5f7fa;
  border-radius: 4px;

  .help-line {
    margin-bottom: 2px;
  }

  code {
    padding: 0 3px;
    font-family: "Cascadia Code", "Fira Code", Consolas, monospace;
    color: #409eff;
    background: #ecf5ff;
    border-radius: 2px;
  }

  .help-example {
    padding: 6px 8px;
    margin: 4px 0 0;
    font-family: "Cascadia Code", "Fira Code", Consolas, monospace;
    font-size: 12px;
    line-height: 1.7;
    color: #303133;
    white-space: pre-wrap;
    background: #fff;
    border: 1px solid #e4e7ed;
    border-radius: 4px;
  }
}
</style>
