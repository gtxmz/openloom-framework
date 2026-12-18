declare interface ResType {
  id?: string;
  parentId?: string;
  code: string;
  name: string;
  sort: number;
  global: boolean;
  children?: ResType[];
  enable?: boolean;
}

export interface ResDialogProps {
  form: Partial<ResType>;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
}

declare interface ResGlobal {
  resId?: string;
  global?: boolean;
}

declare interface ResDto {
  id: string;
  code: string;
  name: string;
  parentId: string;
  sort: number;
  global: boolean;
  allSource: string[];
}
