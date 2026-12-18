/**
 * 表单级文件登记表单测。
 *
 * 登记表决定「哪些 fileId 已从表单移除、需要在保存/审批生效后清理」：
 * 漏登记会让删除不生效（附件残留），多算会让未改动的附件被误删。
 * 这里钉死深遍历（嵌套对象、数组、JSON 文本、数字 ID）、会话上传标记与 commit 收敛语义。
 */
import { describe, expect, it } from "vitest";
import { collectReferencedIds, createFileRegistry } from "@/components/designer/hooks/useFileRegistry";

const FILE_A = "1900000000000000001";
const FILE_B = "1900000000000000002";
const FILE_C = "1900000000000000003";

describe("useFileRegistry 文件登记表", () => {
  it("当前表单仍引用的附件不算移除", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A, FILE_B]);
    expect(registry.getRemovedFileIds({ attachment: [FILE_A, FILE_B] })).toEqual([]);
  });

  it("从表单值中消失的附件计入移除清单", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A, FILE_B]);
    expect(registry.getRemovedFileIds({ attachment: [FILE_A] })).toEqual([FILE_B]);
  });

  it("深遍历明细行数组与嵌套对象", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A, FILE_B]);
    const current = {
      details: [{ file: FILE_A }, { file: FILE_B }],
      nested: { deep: { image: FILE_C } }
    };
    expect(registry.getRemovedFileIds(current)).toEqual([]);
  });

  it("删除明细行后行内附件计入移除清单", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A, FILE_B]);
    expect(registry.getRemovedFileIds({ details: [{ file: FILE_A }] })).toEqual([FILE_B]);
  });

  it("JSON 文本形态的明细数据也能识别引用", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A]);
    expect(registry.getRemovedFileIds({ details: JSON.stringify([{ file: FILE_A }]) })).toEqual([]);
  });

  it("JSON 文本解析失败时不误判为移除", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A]);
    expect(registry.getRemovedFileIds({ details: "[坏掉的JSON" })).toEqual([FILE_A]);
  });

  it("数字形态的 fileId 与字符串登记值等价", () => {
    const registry = createFileRegistry();
    // 雪花 ID 超出 Number 安全范围，真实链路一律是字符串；这里用小整数覆盖类型归一化分支
    registry.register(["1001"]);
    expect(registry.getRemovedFileIds({ attachment: [1001] })).toEqual([]);
  });

  it("未登记的普通字符串字段不被误收集", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A]);
    expect(registry.getRemovedFileIds({ remark: "1900000000000000999", attachment: FILE_A })).toEqual([]);
  });

  it("空值与空表单：已登记的全部视为移除", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A]);
    expect(registry.getRemovedFileIds({})).toEqual([FILE_A]);
    expect(registry.getRemovedFileIds(null)).toEqual([FILE_A]);
  });

  it("会话新上传标记：登记后命中，移出后不再命中", () => {
    const registry = createFileRegistry();
    registry.registerSessionUpload(FILE_A);
    expect(registry.isSessionUpload(FILE_A)).toBe(true);
    registry.unregisterSessionUpload(FILE_A);
    expect(registry.isSessionUpload(FILE_A)).toBe(false);
    // 移出登记表后保存时不应再请求清理（文件已即时删除）
    expect(registry.getRemovedFileIds({})).toEqual([]);
  });

  it("commit 收敛已知集合为当前引用，并清空会话上传标记", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A, FILE_B]);
    registry.registerSessionUpload(FILE_B);
    registry.commit({ attachment: [FILE_A] });
    expect(registry.isSessionUpload(FILE_B)).toBe(false);
    // 已落库的 A 仍是已知：之后从表单删除它仍需清理
    expect(registry.getRemovedFileIds({})).toEqual([FILE_A]);
  });

  it("reset 清空全部登记（切换记录/重置表单）", () => {
    const registry = createFileRegistry();
    registry.register([FILE_A]);
    registry.registerSessionUpload(FILE_B);
    registry.reset();
    expect(registry.getRemovedFileIds({})).toEqual([]);
    expect(registry.isSessionUpload(FILE_B)).toBe(false);
  });

  it("collectReferencedIds 只收集已知集合内的 ID", () => {
    const known = new Set([FILE_A]);
    const out = new Set<string>();
    collectReferencedIds({ a: FILE_A, b: FILE_B, c: [FILE_A] }, known, out);
    expect(Array.from(out)).toEqual([FILE_A]);
  });
});
