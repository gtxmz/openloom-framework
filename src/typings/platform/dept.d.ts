declare interface DeptType {
  id?: string;
  parentId?: string;
  code?: string;
  name?: string;
  type?: "INTERNAL" | "EXTERNAL";
  leader?: string;
  status?: number;
  sort?: number;
  menuList?: string[];
  menuInheritList?: string[];
  resList?: string[];
  resIncludeSubList?: string[];
  resInheritList?: string[];
  children?: DeptType[];
  enable?: boolean;
}

export interface DeptDialogProps {
  form: DeptType;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
}
