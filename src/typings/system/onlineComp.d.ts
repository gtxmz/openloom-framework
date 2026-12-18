/** 在线组件（系统页面在线编写 SFC，保存草稿与发布分离） */
declare interface OnlineComp {
  id?: string;
  /** 组件编码，页面设计器中的 type 为 x-online-{code} */
  code: string;
  /** 组件名称 */
  name: string;
  /** 物料图标 */
  icon?: string;
  /** 物料分组 */
  groupName?: string;
  /** 组件说明 */
  description?: string;
  /** 生效元数据 JSON（props/events/methods/slots/isContainer/defaultSchema），草稿内容见 draftMeta */
  meta: string;
  /** 生效 PC 端 SFC 源码 */
  sourcePc?: string;
  /** 生效移动端 SFC 源码 */
  sourceMobile?: string;
  /** 草稿 PC 端 SFC 源码（只读回显） */
  draftSourcePc?: string;
  /** 草稿移动端 SFC 源码（只读回显） */
  draftSourceMobile?: string;
  /** 草稿元数据 JSON（只读回显） */
  draftMeta?: string;
  /** 草稿保存时间（只读回显） */
  draftUpdateTime?: string;
  /** 是否存在未发布草稿（只读） */
  hasDraft?: boolean;
  /** PC 端草稿产物 JSON */
  artifactPc?: string;
  /** 移动端草稿产物 JSON */
  artifactMobile?: string;
  /** 发布状态（只读） */
  status?: "DRAFT" | "PUBLISHED";
  /** 当前发布版本号（只读，0=从未发布） */
  version?: number;
  /** 历史最大版本号（只读，删除版本后取号不回退） */
  maxVersion?: number;
  /** 最新版本号（只读，max(version, maxVersion)） */
  latestVersion?: number;
  /** 适用平台（只读，由元数据派生） */
  platform?: OnlineCompPlatform;
  /** 草稿产物哈希（只读） */
  artifactHash?: string;
  /** 编译器版本（只读，草稿产物） */
  compilerVersion?: string;
  /** 生效产物对应的编译器版本（只读） */
  publishedCompilerVersion?: string;
  /** 是否启用 */
  enable?: boolean;
  /** 排序 */
  sort?: number;
  /** 更新时间 */
  updateTime?: string;
}

/** 在线组件适用平台 */
declare type OnlineCompPlatform = "pc" | "mobile" | "all";

/** 在线组件列表查询参数 */
declare interface ReqOnlineCompListParams extends ReqPage {
  code?: string;
  name?: string;
  groupName?: string;
  status?: "DRAFT" | "PUBLISHED";
  enable?: boolean;
  platform?: OnlineCompPlatform;
}

/** 在线组件版本行（不含源码与产物正文） */
declare interface OnlineCompVersion {
  id: string;
  compId: string;
  version: number;
  /** 双端产物合并哈希 */
  artifactHash?: string;
  compilerVersion?: string;
  createBy?: string;
  createByName?: string;
  createTime?: string;
}

/** 在线组件版本内容（版本对比用） */
declare interface OnlineCompVersionContent {
  /** 内容来源：DRAFT=当前草稿，CURRENT=当前生效，VERSION=历史版本 */
  source: "DRAFT" | "CURRENT" | "VERSION";
  version?: number;
  meta?: string;
  sourcePc?: string;
  sourceMobile?: string;
  artifactHash?: string;
  compilerVersion?: string;
  updateTime?: string;
}

/** 在线组件引用项 */
declare interface OnlineCompRef {
  refType: "DYPAGE" | "BIZVIEW";
  /** CURRENT=当前生效内容，DRAFT=未发布草稿，VERSION=历史版本 */
  location: "CURRENT" | "DRAFT" | "VERSION";
  refId: string;
  refName: string;
  refCode?: string;
  /** 历史版本号（location=VERSION 时有值） */
  version?: number;
  hitCount: number;
  hitPath?: string;
}

/** 在线组件引用检查结果 */
declare interface OnlineCompRefs {
  code: string;
  list: OnlineCompRef[];
  /** 阻断删除的引用数（当前生效 + 未发布草稿） */
  blockingCount: number;
  /** 仅历史版本引用数（不会阻断删除） */
  historyCount: number;
}

/** 在线组件物料元数据（不含产物） */
declare interface OnlineCompMaterial {
  code: string;
  name: string;
  icon?: string;
  groupName?: string;
  description?: string;
  meta: string;
  version?: number;
  /** 派生适用平台（设计器物料按平台过滤） */
  platform?: OnlineCompPlatform;
}

/** 在线组件编译产物（运行时加载） */
declare interface OnlineCompArtifact {
  code: string;
  platform: "pc" | "mobile";
  version?: number;
  artifact: string;
  artifactHash?: string;
  compilerVersion?: string;
}
