declare interface PostType {
  id?: string;
  parentId?: string;
  code?: string;
  name?: string;
  type?: "INTERNAL" | "EXTERNAL"; //内部岗位和外部岗位
  sort?: number;
  dept?: string;
  menuList?: string[];
  resList?: string[];
  resIncludeSubList?: string[];
  roleList?: string[];
  children?: PostType[];
  remark?: string;
  enable?: boolean;
}

export interface PostDialogProps {
  form: PostType;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
}
