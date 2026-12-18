declare interface Notice {
  id?: string;
  type: "ANNOUNCEMENT" | "MESSAGE";
  title: string;
  content: string;
  routePath?: string;
  scopeType?: "ALL" | "DEPT" | "USER";
  deptIds?: string[];
  userIds?: string[];
  urgent?: boolean;
  urgentExp?: string;
  top?: boolean;
  topSort?: number;
  enable?: boolean;
  // 是否已读（read === false 即未读）；仅用户端列表接口 getPageList/getLatestList 返回，管理端 getManagePageList 与 getDetail 无此字段
  read?: boolean;
  time?: string;
  user?: string; //发布Notice的用户
}

declare interface NoticeVO extends Notice {
  id: string;
}

declare interface UnreadCount {
  announcementCount: string;
  messageCount: string;
}

declare interface ReqNoticeParams extends ReqPage {
  type?: string;
  title?: string;
  enable?: boolean;
  // 已读筛选（仅用户端 getPageList）：false=只看未读，true=只看已读，不传=全部
  read?: boolean;
}

declare interface ReqLatestNoticeParams {
  num?: number;
  type?: string;
  enable?: boolean;
  // 紧急过期时间闭区间过滤（可选，前端暂未使用）
  urgentExp?: [string, string];
}

// 接收人分页列表请求参数（getRecipientPageList）
// account/name 为可选搜索条件（工号/姓名模糊匹配），trim 后非空才传入，空串不传
// 组合传参时为 AND 关系；后端未上线该扩展前不传即可
declare interface ReqRecipientPageParams extends ReqPage {
  noticeId: string;
  account?: string;
  name?: string;
}

// 通知接收人（getRecipientPageList 行字段）
// account/name/deptNames 在用户已删除或查不到时为 null，后端 null 字段不输出即 undefined；readTime 未读时不输出
// read 恒有值；read === false 即未读
declare interface NoticeRecipient {
  userId: string;
  account?: string;
  name?: string;
  deptNames?: string[];
  read: boolean;
  readTime?: string;
}

declare interface NoticeDialogProps {
  mode: OpenDialogType;
  row?: NoticeVO;
}
