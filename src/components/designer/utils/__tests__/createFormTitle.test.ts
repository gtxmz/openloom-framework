import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { renderTitleTemplate } from "../createFormTitle";

const NOW = dayjs("2026-10-21 09:08:07");

describe("renderTitleTemplate", () => {
  it("无占位时原样返回", () => {
    expect(renderTitleTemplate("新增客户", {}, NOW)).toBe("新增客户");
  });

  it("空串与纯空白原样返回（trim 由调用方负责）", () => {
    expect(renderTitleTemplate("", {}, NOW)).toBe("");
    expect(renderTitleTemplate("   ", {}, NOW)).toBe("   ");
  });

  it("替换业务名称与用户变量", () => {
    expect(renderTitleTemplate("新增{businessName}", { businessName: "客户" }, NOW)).toBe("新增客户");
    expect(
      renderTitleTemplate("{userRealName}（{userName}）", { userName: "zhangsan", userRealName: "张三" }, NOW)
    ).toBe("张三（zhangsan）");
  });

  it("按日期格式串渲染", () => {
    expect(renderTitleTemplate("{yyyy-MM-dd}", {}, NOW)).toBe("2026-10-21");
    expect(renderTitleTemplate("{yyyy-MM-dd HH:mm:ss}", {}, NOW)).toBe("2026-10-21 09:08:07");
    expect(renderTitleTemplate("{HH:mm:ss}", {}, NOW)).toBe("09:08:07");
    expect(renderTitleTemplate("{yyyy}", {}, NOW)).toBe("2026");
    expect(renderTitleTemplate("{yyyy-MM}", {}, NOW)).toBe("2026-10");
    expect(renderTitleTemplate("{yyyyMM}", {}, NOW)).toBe("202610");
    expect(renderTitleTemplate("{yyyyMMdd}", {}, NOW)).toBe("20261021");
    expect(renderTitleTemplate("{MM}", {}, NOW)).toBe("10");
    expect(renderTitleTemplate("{dd}", {}, NOW)).toBe("21");
  });

  it("重复占位全部替换", () => {
    expect(renderTitleTemplate("{businessName}-{businessName}", { businessName: "客户" }, NOW)).toBe("客户-客户");
    expect(renderTitleTemplate("{yyyyMMdd}-{yyyyMMdd}", {}, NOW)).toBe("20261021-20261021");
  });

  it("未知占位与旧日期变量原样保留", () => {
    expect(renderTitleTemplate("新增{foo}", { businessName: "客户" }, NOW)).toBe("新增{foo}");
    expect(renderTitleTemplate("{BusinessName}", { businessName: "客户" }, NOW)).toBe("{BusinessName}");
    expect(renderTitleTemplate("{date}", {}, NOW)).toBe("{date}");
  });

  it("变量值为空时替换为空串", () => {
    expect(renderTitleTemplate("新增{businessName}", {}, NOW)).toBe("新增");
  });

  it("变量与日期混排", () => {
    expect(
      renderTitleTemplate(
        "{userRealName}于{yyyy-MM-dd HH:mm:ss}新增{businessName}-{yyyyMMdd}",
        { businessName: "客户", userRealName: "张三" },
        NOW
      )
    ).toBe("张三于2026-10-21 09:08:07新增客户-20261021");
  });
});
