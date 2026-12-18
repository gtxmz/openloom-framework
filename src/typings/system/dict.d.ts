/* 数据字典定义 */
declare interface Dict {
  id?: string; //新增时为空，修改时不为空
  code: string; //字典编码
  name: string; //字典名称
  sort: number; //排序
  tree: boolean; //是否树形
  enable: boolean; //是否启用
  system?: boolean; //是否系统内置（仅种子文件导入产生，前端不可设置）
}

/* 后端返回的字典（id必填） */
declare type DictVO = Dict & Required<Pick<Dict, "id">>;

/* 数据字典项 */
declare interface DictItem {
  id?: string; //新增时为空，修改时不为空
  dictId: string; //字典id
  value: string; //字典项值
  name: string; //字典项名称
  parentId?: string; //字典项父id，当字典设置了tree为true时才可设置父项
  sort: number; //排序
  enable: boolean; //是否启用
  children?: DictItem[]; //子项，用于展示树形，不是用来编辑的
}

declare type DictItemVO = DictItem & Required<Pick<DictItem, "id">>;
