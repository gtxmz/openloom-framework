import http from "@/api";

/**
 * 字段计算 API（运行时试算与单条重算；配置期校验由后端保存字段时完成）
 */
export const bizCalcApi = () => {
  return {
    /** 试算：按表单当前值计算（只读、不落库；返回结果与试算令牌） */
    preview: (params: ReqBizCalcPreviewParams) => {
      return http.post<BizCalcRunResult>("/bizCalc/preview", params);
    },

    /** 单条重算：只重算允许重算的物化字段并写库留痕（不建批量重算入口） */
    recalc: (params: ReqBizCalcRecalcParams) => {
      return http.post<BizCalcRunResult>("/bizCalc/recalc", params);
    }
  };
};
