/**
 * 组件元数据详情单测。
 *
 * 钉住三件事：属性清单完整（含默认子组件数量，AI 靠它决定要不要写 headerChildren）、
 * 业务绑定类属性被识别成远程候选（否则模型会自己编 id）、平台变体不串味
 * （移动端不能读到 PC 的 showToolbar / 5 个按钮）。
 */
import { describe, expect, it } from "vitest";
import "@/components/designer/components";
import { buildComponentDetail, formatComponentDetail } from "../componentMeta";

describe("buildComponentDetail", () => {
  it("PC 业务列表：15 个属性，业务绑定类均为远程候选", () => {
    const detail = buildComponentDetail("bizTable", "pc");
    expect(detail).not.toBeNull();
    expect(detail!.props).toHaveLength(15);
    // 必填属性排最前，保证压缩截断后模型仍能看到「所属业务」
    expect(detail!.props[0].name).toBe("businessId");
    expect(detail!.props[0].required).toBe(true);
    const remote = detail!.props
      .filter(meta => meta.candidate.kind === "remote")
      .map(meta => meta.name)
      .sort();
    expect(remote).toEqual(
      [
        "businessId",
        "queryPlanId",
        "exportPlanIds",
        "workflowId",
        "editWorkflowId",
        "deleteWorkflowId",
        "detailView"
      ].sort()
    );
  });

  it("静态枚举带候选值，默认子组件数量与实际一致", () => {
    const detail = buildComponentDetail("bizTable", "pc")!;
    const selectionMode = detail.props.find(meta => meta.name === "selectionMode")!;
    expect(selectionMode.candidate.kind).toBe("static");
    expect(selectionMode.candidate.items?.map(item => item.value)).toEqual(["none", "single", "multiple"]);

    const header = detail.defaultSchema.childArrays.find(array => array.key === "headerChildren");
    expect(header?.count).toBe(5);
    expect(header?.children.map(child => child.label)).toEqual(["新增", "编辑", "删除", "导出", "打印"]);
    expect(header?.children.every(child => child.hasEvents)).toBe(true);
  });

  it("移动端变体只给 3 个按钮，且没有 showToolbar 属性", () => {
    const detail = buildComponentDetail("bizTable", "mobile")!;
    const names = detail.props.map(meta => meta.name);
    expect(names).not.toContain("showToolbar");
    expect(names).toContain("fields");
    expect(detail.defaultSchema.childArrays.find(array => array.key === "headerChildren")?.count).toBe(3);
  });

  it("未注册类型返回 null", () => {
    expect(buildComponentDetail("not-exists", "pc")).toBeNull();
  });
});

describe("formatComponentDetail", () => {
  it("输出默认子组件明细与 queryOptions 查询方式", () => {
    const text = formatComponentDetail(buildComponentDetail("bizTable", "pc")!);
    expect(text).toContain("headerChildren(5：");
    expect(text).toContain('queryOptions {"kind":"business"}');
    expect(text).toContain("写 queryPlanId 时必须同时写 queryPlanModelId");
    expect(text).toContain("业务列表的工具栏只能写 headerChildren");
  });

  it("按分段输出时可只取属性段", () => {
    const text = formatComponentDetail(buildComponentDetail("bizTable", "pc")!, { sections: ["props"] });
    expect(text).not.toContain("默认子组件：");
    expect(text).toContain("属性（15）");
  });
});
