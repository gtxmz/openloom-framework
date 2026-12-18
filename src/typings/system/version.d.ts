/** 版本列表返回结构（动态页面/动态接口/业务视图统一口径） */
declare interface VersionList<T> {
  /** 当前生效版本号（0=从未发布/无版本） */
  currentVersion: number;
  /** 最新版本号（展示口径：max(当前生效版本, 版本表现存最大版本)） */
  latestVersion: number;
  /** 版本行列表（版本号倒序） */
  list: T[];
  /** 总行数 */
  total: number;
  /** 页码 */
  pageNum: number;
  /** 每页条数 */
  pageSize: number;
}
