declare interface DynamicPage {
  id?: string;
  platform?: "pc" | "mobile" | "all";
  name: string;
  isDir: boolean;
  schema?: string;
  parentId?: string;
  sort: number;
  enable: boolean;
  /** 是否可分享 */
  shareable: boolean;
  /** 分享访问是否需要登录 */
  shareLoginRequired: boolean;
  /** 当前生效版本号（0=从未发布，菜单/分享均不可访问） */
  version?: number;
  /** 最新版本号（展示口径：max(当前生效, 版本表现存最大)） */
  latestVersion?: number;
  /** 是否有未发布草稿 */
  hasDraft?: boolean;
  /** 草稿保存时间 */
  draftUpdateTime?: string;
  /** 未发布草稿配置（getById 在有草稿时回填） */
  draftSchema?: string;
  children?: DynamicPage[];
}

/** 动态页面历史版本行（快照不含草稿） */
declare interface DynamicPageVersion {
  id: string;
  /** 所属动态页面ID */
  pageId: string;
  /** 版本号 */
  version: number;
  /** 发布人ID */
  createBy?: string;
  /** 发布人姓名（后端回填） */
  createByName?: string;
  /** 发布时间 */
  createTime?: string;
}
