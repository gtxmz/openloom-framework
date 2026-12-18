/* 单据号规则片段类型 */
declare type BillNoSegmentType = "text" | "date" | "serial";

/* 单据号规则片段 */
declare interface BillNoSegment {
  id: string; // 片段唯一标识（拖拽 item-key）
  type: BillNoSegmentType;
  content?: string; // type=text 时的固定文本内容
  format?: string; // type=date 时的日期格式
  length?: number; // type=serial 时的流水号长度
}

/* 业务模块（平铺列表，无层级） */
declare interface BizModule {
  id: string;
  name: string;
  sort: number; // 排序
  system: boolean; // 是否系统内置模块（系统模块不可新增/编辑/删除）
}

/* 业务 */
declare interface Business {
  id: string;
  moduleId: string; // 所属模块ID
  name: string; // 名称
  sort: number; // 排序
  billNoRule: BillNoSegment[]; // 单据号规则（片段数组，非必填）
  crossCompany: boolean; // 租户/公司隔离（true=数据归属当前公司/租户并按公司/租户过滤，false=所有公司/租户共用同一份数据）
  flowCommitOnApprove: boolean; // 审批通过后入库（审批期间不写业务主表，驳回/作废不生成）
  enable: boolean; // 状态
  moduleSystem?: boolean; // 所属模块是否系统模块（仅 getBusiness 下发，供设计页只读判断）
}

/* 模块对话框参数 */
declare interface ModuleDialogProps {
  form: BizModule;
  dialog: {
    show: boolean;
    mode: OpenDialogTypeWithoutView;
  };
}

/* 业务对话框参数 */
declare interface BusinessDialogProps {
  form: Business;
  dialog: {
    show: boolean;
    mode: OpenDialogTypeWithoutView;
  };
}
