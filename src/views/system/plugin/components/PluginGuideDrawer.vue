<template>
  <el-drawer
    v-model="visible"
    title="插件开发指南"
    size="min(1024px, 92vw)"
    destroy-on-close
    :close-on-click-modal="false"
  >
    <div ref="bodyRef" class="guide-body" @scroll="onScroll">
      <aside class="guide-anchor">
        <div
          v-for="(section, index) in sections"
          :key="section.id"
          class="anchor-item"
          :class="{ active: activeId === section.id }"
          @click="jump(section.id)"
        >
          <span class="anchor-index">{{ pad(index) }}</span>
          <span class="anchor-text">{{ section.title }}</span>
        </div>
      </aside>

      <div class="guide-content">
        <div class="guide-lead">
          <div class="guide-lead__title">一句话理解插件</div>
          <div class="guide-lead__text">
            插件 = 一个普通 jar，内含 Solon 插件入口与元信息文件，由宿主热加载：扩展点、路由随启用/停用即时生效，升级只升不降。
          </div>
        </div>

        <section v-for="(section, index) in sections" :id="section.id" :key="section.id" class="sec">
          <div class="sec-head">
            <span class="sec-index">{{ pad(index) }}</span>
            <h3 class="sec-title">{{ section.title }}</h3>
          </div>

          <div class="sec-body">
            <template v-for="(block, blockIndex) in section.blocks" :key="blockIndex">
              <p v-if="block.type === 'p'" class="sec-desc">
                <template v-for="(seg, segIndex) in segments(block.text)" :key="segIndex">
                  <code v-if="seg.code" class="inline-code">{{ seg.text }}</code>
                  <span v-else>{{ seg.text }}</span>
                </template>
              </p>

              <ul v-else-if="block.type === 'list'" class="sec-list">
                <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
                  <template v-for="(seg, segIndex) in segments(item)" :key="segIndex">
                    <code v-if="seg.code" class="inline-code">{{ seg.text }}</code>
                    <span v-else>{{ seg.text }}</span>
                  </template>
                </li>
              </ul>

              <div v-else-if="block.type === 'code'" class="code-wrap">
                <div class="code-head">
                  <span class="code-title">{{ block.title || "代码" }}</span>
                  <span class="code-lang">{{ LANGUAGE_LABELS[block.language || ""] || block.language || "text" }}</span>
                </div>
                <CodeBlock
                  :code="block.code"
                  :language="block.language"
                  :max-height="block.maxHeight || '460px'"
                  :wrap="block.language === 'plaintext'"
                />
              </div>

              <div v-else-if="block.type === 'table'" class="guide-table">
                <table>
                  <thead>
                    <tr>
                      <th v-for="head in block.head" :key="head">{{ head }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex">
                      <td v-for="(cell, cellIndex) in row" :key="cellIndex">
                        <template v-for="(seg, segIndex) in segments(cell)" :key="segIndex">
                          <code v-if="seg.code" class="inline-code">{{ seg.text }}</code>
                          <span v-else>{{ seg.text }}</span>
                        </template>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div v-else class="tip" :class="block.level">
                <span class="tip-mark">{{ TIP_MARKS[block.level] }}</span>
                <span class="tip-text">
                  <template v-for="(seg, segIndex) in segments(block.text)" :key="segIndex">
                    <code v-if="seg.code" class="inline-code">{{ seg.text }}</code>
                    <span v-else>{{ seg.text }}</span>
                  </template>
                </span>
              </div>
            </template>
          </div>
        </section>
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { nextTick, ref } from "vue";
import CodeBlock from "@/components/shared/CodeBlock.vue";

defineOptions({ name: "PluginGuideDrawer" });

interface TextSegment {
  text: string;
  code?: boolean;
}

type GuideBlock =
  | { type: "p"; text: string }
  | { type: "list"; items: string[] }
  | { type: "code"; title?: string; code: string; language?: string; maxHeight?: string }
  | { type: "tip"; level: "info" | "warn" | "success"; text: string }
  | { type: "table"; head: string[]; rows: string[][] };

interface GuideSection {
  id: string;
  title: string;
  blocks: GuideBlock[];
}

const TIP_MARKS: Record<"info" | "warn" | "success", string> = {
  info: "i",
  warn: "!",
  success: "✓"
};

const LANGUAGE_LABELS: Record<string, string> = {
  java: "Java",
  ini: "properties",
  markup: "XML",
  bash: "Shell",
  plaintext: "text"
};

const TREE_CODE = `openloom-plugin-demo/
├── pom.xml
└── src/main/
    ├── java/com/example/demo/
    │   ├── DemoPlugin.java                  # 入口（必需）
    │   ├── node/DemoDataflowNode.java       # 数据流节点（可选）
    │   ├── node/DemoFlowNode.java           # 工作流节点（可选）
    │   └── controller/DemoController.java   # HTTP 控制器（可选）
    └── resources/
        ├── plugin-info.properties
        └── META-INF/solon/demo-plugin.properties`;

const POM_CODE = `<properties>
    <openloom.version>0.0.1</openloom.version>
    <solon.version>4.0.4</solon.version>
</properties>

<dependencies>
    <!-- 宿主契约一律 provided，绝不能打进插件 jar -->
    <dependency>
        <groupId>com.open-loom</groupId>
        <artifactId>common</artifactId>
        <version>\${openloom.version}</version>
        <scope>provided</scope>
    </dependency>
    <dependency>
        <groupId>com.open-loom</groupId>
        <artifactId>core-biz</artifactId>
        <version>\${openloom.version}</version>
        <scope>provided</scope>
    </dependency>
    <dependency>
        <groupId>com.open-loom</groupId>
        <artifactId>core-dataflow-engine</artifactId>
        <version>\${openloom.version}</version>
        <scope>provided</scope>
    </dependency>
    <dependency>
        <groupId>org.noear</groupId>
        <artifactId>solon-hotplug</artifactId>
        <version>\${solon.version}</version>
        <scope>provided</scope>
    </dependency>
</dependencies>`;

const SHADE_CODE = `<plugin>
    <groupId>org.apache.maven.plugins</groupId>
    <artifactId>maven-shade-plugin</artifactId>
    <version>3.6.0</version>
    <executions>
        <execution>
            <phase>package</phase>
            <goals><goal>shade</goal></goals>
            <configuration>
                <createDependencyReducedPom>false</createDependencyReducedPom>
                <filters>
                    <filter>
                        <artifact>*:*</artifact>
                        <excludes>
                            <exclude>META-INF/*.SF</exclude>
                            <exclude>META-INF/*.DSA</exclude>
                            <exclude>META-INF/*.RSA</exclude>
                        </excludes>
                    </filter>
                </filters>
                <transformers>
                    <transformer implementation="org.apache.maven.plugins.shade.resource.ServicesResourceTransformer"/>
                </transformers>
            </configuration>
        </execution>
    </executions>
</plugin>`;

const INFO_CODE = `plugin.id=demo-plugin
plugin.name=OpenLoom Demo Plugin
plugin.version=1.0.0
plugin.author=openloom
plugin.description=最小可安装插件：注册 /demo/ping 路由，用于验证安装、升级、启停与卸载链路。`;

const SOLON_CODE = `solon.plugin=com.example.demo.DemoPlugin
solon.plugin.priority=0`;

const PLUGIN_CODE = `package com.example.demo;

import com.example.demo.controller.DemoController;
import com.example.demo.node.DemoDataflowNode;
import com.example.demo.node.DemoFlowNode;
import com.openloom.core.service.plugin.IPluginExtensionRegistrar;
import org.noear.solon.Solon;
import org.noear.solon.core.AppContext;
import org.noear.solon.core.Plugin;

public class DemoPlugin implements Plugin {

    @Override
    public void start(AppContext context) {
        // 插件内 Bean / 控制器注册到插件子上下文
        context.beanMake(DemoController.class);

        // 扩展点必须在 start() 内注册，宿主据此标记归属并支持自动注销
        IPluginExtensionRegistrar registrar =
                Solon.context().getBean(IPluginExtensionRegistrar.class);
        registrar.registerDataflowNode(new DemoDataflowNode());
        registrar.registerFlowNode(new DemoFlowNode());
    }

    @Override
    public void stop() {
        // 幂等释放插件自建线程池 / 连接 / 定时器
    }
}`;

const DATAFLOW_NODE_CODE = `package com.example.demo.node;

import com.openloom.dataflow.engine.DataSet;
import com.openloom.dataflow.engine.NodeContext;
import com.openloom.dataflow.engine.node.NodeHandler;
import com.openloom.dataflow.engine.node.PropertyField;

import java.util.List;

public class DemoDataflowNode implements NodeHandler {

    @Override
    public String type() {
        return "biz:demo:echo";
    }

    @Override
    public String displayName() {
        return "演示回显";
    }

    @Override
    public String group() {
        return "process";
    }

    @Override
    public int inputArity() {
        return 1;
    }

    @Override
    public int outputArity() {
        return 1;
    }

    @Override
    public List<PropertyField> propertySchema() {
        // 属性面板字段：随节点类型清单下发给设计器
        return List.of();
    }

    @Override
    public DataSet[] handle(NodeContext ctx, List<DataSet> inputs) {
        return new DataSet[]{ inputs.get(0) };
    }
}`;

const FLOW_NODE_CODE = `package com.example.demo.node;

import com.openloom.core.service.impl.flow.FlowNodeContext;
import com.openloom.core.service.impl.flow.FlowNodeHandler;

public class DemoFlowNode implements FlowNodeHandler {

    @Override
    public String type() {
        return "biz:demo:approve";
    }

    @Override
    public String displayName() {
        return "演示审批";
    }

    @Override
    public String group() {
        return "业务扩展";
    }

    @Override
    public void advance(FlowNodeContext ctx) {
        // 令牌到达节点后的推进动作：沿第一条出边继续流转
        ctx.moveAlongFirstEdge();
    }
}`;

const CONTROLLER_CODE = `package com.example.demo.controller;

import org.noear.solon.annotation.Controller;
import org.noear.solon.annotation.Get;
import org.noear.solon.annotation.Mapping;

@Controller
@Mapping("/demo")
public class DemoController {

    @Get
    @Mapping("/ping")
    public String ping() {
        return "pong";
    }
}`;

const BUILD_CODE = `mvn clean package

# 不得含宿主类（有输出即违规）
jar tf target/*.jar | grep '^com/openloom/' && echo "违规：打包了宿主类"

# 必须含元信息
jar tf target/*.jar | grep -E 'plugin-info.properties|META-INF/solon/.*\\.properties'

# 使用了宿主没有的第三方依赖时，确认依赖包名已展开进 jar
jar tf target/*.jar | grep -q '^com/acme/' || echo "缺少自带依赖：未打 fat jar"`;

const sections: GuideSection[] = [
  {
    id: "sec-overview",
    title: "能力边界",
    blocks: [
      {
        type: "p",
        text: "插件是一个普通 jar，内含 `org.noear.solon.core.Plugin` 入口与元信息文件，由宿主在运行期热加载、热卸载。插件可向宿主注册四类扩展："
      },
      {
        type: "list",
        items: [
          "数据流节点：实现 `NodeHandler`，与内置节点同管线——validate、dry-run、物化预算、失败策略完全一致。",
          "工作流节点：实现 `FlowNodeHandler`，由 `advance()` 在令牌到达节点时推进流程。",
          "HTTP 控制器：插件内 `@Controller`，随插件上下文扫描并入宿主主路由。",
          "插件内 Bean：`@Component` 等 Bean 与控制器同生命周期注册、摘除。"
        ]
      },
      {
        type: "tip",
        level: "warn",
        text: "扩展点只能在插件 `start()` 执行期间注册；`start()` 之外注册会直接抛出「插件扩展点必须在插件 start() 期间注册」。"
      },
      {
        type: "tip",
        level: "info",
        text: "插件在宿主进程内加载，具备完整代码执行能力；插件管理与本页面仅超级管理员可用。"
      }
    ]
  },
  {
    id: "sec-project",
    title: "工程结构与依赖",
    blocks: [
      {
        type: "p",
        text: "最小插件工程只需要一个入口类与两个元信息文件，节点与控制器按需增加。"
      },
      { type: "code", title: "目录结构", code: TREE_CODE, language: "plaintext", maxHeight: "300px" },
      {
        type: "p",
        text: "宿主契约依赖一律 `provided`；jar 内出现任何 `com/openloom/**` 类会被上传校验拒绝。插件类加载器父优先、与宿主不隔离，宿主已有库保持 provided 即可。"
      },
      {
        type: "tip",
        level: "info",
        text: "为什么不能打包宿主类：父加载器总是先命中宿主自身的类，插件内副本不会生效（死代码）；宿主升级后按旧版本编译的代码还可能因签名变化触发 `NoSuchMethodError`；宿主没有的同包类则由插件加载器另行定义，同一类出现两份 `Class`，SPI 的 `instanceof` 与注册表查找会直接失效。宿主契约只来自宿主，插件只负责自带宿主没有的第三方库。"
      },
      { type: "code", title: "pom.xml 依赖（片段）", code: POM_CODE, language: "markup", maxHeight: "420px" },
      {
        type: "tip",
        level: "warn",
        text: "宿主没有的第三方依赖（thin jar 运行时缺类）必须用 `maven-shade-plugin` 打扁进单 jar：不开 `minimizeJar`，不要过滤 `META-INF/solon/**`，剔除签名文件并合并 `META-INF/services`。"
      },
      { type: "code", title: "maven-shade-plugin 配置（需要自带依赖时）", code: SHADE_CODE, language: "markup", maxHeight: "420px" }
    ]
  },
  {
    id: "sec-minimal",
    title: "元信息与入口",
    blocks: [
      { type: "code", title: "plugin-info.properties（jar 根目录）", code: INFO_CODE, language: "ini", maxHeight: "240px" },
      { type: "code", title: "META-INF/solon/demo-plugin.properties", code: SOLON_CODE, language: "ini", maxHeight: "160px" },
      {
        type: "table",
        head: ["键", "必填", "规则"],
        rows: [
          ["`plugin.id`", "是", "`^[a-z][a-z0-9-]{1,39}$`：小写字母开头，仅小写字母/数字/连字符，2~40 位，升级时不得变更"],
          ["`plugin.name`", "是", "展示名称"],
          ["`plugin.version`", "是", "`MAJOR.MINOR.PATCH[-QUALIFIER]`，安装时须严格高于当前激活版本"],
          ["`solon.plugin`", "是", "入口类全限定名，多个用英文逗号分隔，缺失会被上传校验拒绝"]
        ]
      },
      {
        type: "tip",
        level: "info",
        text: "`META-INF/solon/` 下的文件名任意，只要后缀为 `.properties` 且声明了 `solon.plugin`。"
      }
    ]
  },
  {
    id: "sec-extend",
    title: "注册扩展点",
    blocks: [
      { type: "code", title: "插件入口（注册扩展点）", code: PLUGIN_CODE, language: "java", maxHeight: "460px" },
      {
        type: "tip",
        level: "warn",
        text: "节点 `type()` 必须使用 `biz:{模块}:{节点}` 命名，`builtin:` 为宿主保留；撞名或缺前缀会导致注册失败。"
      },
      { type: "code", title: "数据流节点（NodeHandler）", code: DATAFLOW_NODE_CODE, language: "java", maxHeight: "520px" },
      { type: "code", title: "工作流节点（FlowNodeHandler）", code: FLOW_NODE_CODE, language: "java", maxHeight: "400px" },
      { type: "code", title: "HTTP 控制器", code: CONTROLLER_CODE, language: "java", maxHeight: "340px" }
    ]
  },
  {
    id: "sec-package",
    title: "打包与上传",
    blocks: [
      { type: "code", title: "构建与自检", code: BUILD_CODE, language: "bash", maxHeight: "260px" },
      {
        type: "table",
        head: ["约束", "取值"],
        rows: [
          ["jar 大小", "≤ 30MB"],
          ["条目总数", "≤ 5000"],
          ["单条目解压", "≤ 10MB"],
          ["解压总量", "≤ 200MB"],
          ["宿主类", "禁止出现 `com/openloom/**`"],
          ["元信息", "根目录 `plugin-info.properties` + `solon.plugin` 入口声明"]
        ]
      },
      {
        type: "list",
        items: [
          "上传后先预览：插件 ID、名称、版本、SHA-256、是否可升级。",
          "安装 / 升级：可勾选「安装后立即启用」；升级时该开关不可用。",
          "启用 / 停用：只切换扩展点与路由，jar 保留。",
          "卸载：停止插件并删除当前版本 jar，不可恢复，历史版本文件一并清理。"
        ]
      },
      {
        type: "tip",
        level: "warn",
        text: "只升不降：安装/升级要求版本号严格高于当前激活版本，不支持回滚；修复问题请发更高版本号。"
      },
      {
        type: "tip",
        level: "info",
        text: "Windows 下已加载的 jar 无法删除，不同版本落在不同目录，宿主在重启后清理失效版本。"
      }
    ]
  },
  {
    id: "sec-lifecycle",
    title: "生命周期与排错",
    blocks: [
      {
        type: "list",
        items: [
          "`stop()` 必须幂等，并释放插件自建线程池、连接、文件句柄。",
          "不要依赖静态状态跨版本共享；插件升级会更换类加载器。",
          "禁止插件内再调用 `PluginManager` 加载其它 jar；平台只收单 jar，不支持嵌套 jar 与外挂 lib。",
          "插件运行在独立子上下文，`@Inject` 只解析插件内 Bean；宿主能力统一用 `Solon.context().getBean(Xxx.class)` 获取，且不要写在字段初始化里。"
        ]
      },
      {
        type: "table",
        head: ["现象", "原因 / 处理"],
        rows: [
          ["上传提示「插件缺少入口声明」", "`META-INF/solon/*.properties` 中没有 `solon.plugin`"],
          ["上传提示包含宿主类", "宿主依赖未设 `provided`，jar 内出现 `com/openloom/**`"],
          ["上传提示 plugin.id 不合法", "未以小写字母开头，或长度/字符不符合 `^[a-z][a-z0-9-]{1,39}$`"],
          ["安装提示版本过低", "版本必须严格高于当前激活版本，改发更高版本号"],
          ["启动即报扩展点注册时机错误", "注册代码写在 `start()` 之外，移回 `start()` 内"]
        ]
      },
      {
        type: "tip",
        level: "success",
        text: "完整版开发指南见后端仓库 `docs/插件开发指南.md`，配套脚手架 Skill：`openloom-plugin-dev`。"
      }
    ]
  }
];

const visible = ref(false);
const bodyRef = ref<HTMLElement>();
const activeId = ref(sections[0].id);

function segments(text: string): TextSegment[] {
  return String(text)
    .split("`")
    .map((part, index) => ({ text: part, code: index % 2 === 1 }))
    .filter(part => part.text !== "");
}

function pad(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function open() {
  visible.value = true;
  activeId.value = sections[0].id;
  nextTick(() => bodyRef.value?.scrollTo({ top: 0 }));
}

function jump(id: string) {
  activeId.value = id;
  const target = bodyRef.value?.querySelector<HTMLElement>(`#${id}`);
  target?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function onScroll() {
  const container = bodyRef.value;
  if (!container) return;
  let current = sections[0].id;
  for (const section of sections) {
    const el = container.querySelector<HTMLElement>(`#${section.id}`);
    if (el && el.offsetTop - container.offsetTop <= container.scrollTop + 24) current = section.id;
  }
  activeId.value = current;
}

defineExpose({ open });
</script>

<style scoped lang="scss">
.guide-body {
  display: flex;
  gap: 20px;
  height: 100%;
  overflow-y: auto;
  padding: 0 4px 24px 0;
  scroll-behavior: smooth;
}

.guide-anchor {
  position: sticky;
  top: 0;
  align-self: flex-start;
  width: 176px;
  flex-shrink: 0;
  padding: 4px 0;
  border-right: 1px solid var(--el-border-color-lighter);
}

.anchor-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  border-right: 2px solid transparent;
  transition: background 0.2s, color 0.2s;

  &:hover {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  &.active {
    color: var(--el-color-primary);
    border-right-color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    font-weight: 600;
  }
}

.anchor-index {
  width: 18px;
  flex-shrink: 0;
  font-size: 11px;
  opacity: 0.7;
  font-variant-numeric: tabular-nums;
}

.anchor-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.guide-content {
  flex: 1;
  min-width: 0;
}

.guide-lead {
  margin-bottom: 18px;
  padding: 12px 14px;
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: 8px;
  background: linear-gradient(135deg, var(--el-color-primary-light-9), var(--el-bg-color));
}

.guide-lead__title {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-color-primary);
}

.guide-lead__text {
  font-size: 13px;
  line-height: 1.75;
  color: var(--el-text-color-regular);
}

.sec {
  margin-bottom: 18px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  overflow: hidden;
}

.sec-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
}

.sec-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: var(--el-color-primary);
  font-size: 11px;
  font-weight: 600;
  color: #fff;
  font-variant-numeric: tabular-nums;
}

.sec-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.sec-body {
  padding: 12px 14px 4px;
}

.sec-desc {
  margin: 0 0 10px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--el-text-color-regular);
}

.sec-list {
  margin: 0 0 10px;
  padding-left: 18px;

  li {
    margin-bottom: 5px;
    font-size: 13px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
  }
}

.inline-code {
  padding: 1px 5px;
  border-radius: 3px;
  background: var(--el-fill-color-light);
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  color: var(--el-color-primary);
}

.code-wrap {
  margin-bottom: 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;
}

.code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
}

.code-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.code-lang {
  flex-shrink: 0;
  padding: 0 6px;
  border-radius: 3px;
  background: var(--el-color-primary-light-9);
  font-family: Consolas, Monaco, monospace;
  font-size: 11px;
  line-height: 18px;
  color: var(--el-color-primary);
}

.guide-table {
  margin-bottom: 10px;
  overflow-x: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  th,
  td {
    padding: 7px 10px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    text-align: left;
    vertical-align: top;
    line-height: 1.7;
    color: var(--el-text-color-regular);
  }

  th {
    background: var(--el-fill-color-lighter);
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  tbody tr:last-child td {
    border-bottom: none;
  }

  tbody tr:hover td {
    background: var(--el-fill-color-lighter);
  }
}

.tip {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  border-left: 3px solid transparent;
  font-size: 12px;
  line-height: 1.75;

  &.info {
    border-left-color: var(--el-color-info);
    background: var(--el-color-info-light-9);
    color: var(--el-text-color-regular);
  }

  &.warn {
    border-left-color: var(--el-color-warning);
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning-dark-2);
  }

  &.success {
    border-left-color: var(--el-color-success);
    background: var(--el-color-success-light-9);
    color: var(--el-color-success-dark-2);
  }
}

.tip-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  margin-top: 2px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.06);
  font-size: 11px;
  font-weight: 700;
  color: inherit;
}

.tip-text {
  min-width: 0;
}
</style>
