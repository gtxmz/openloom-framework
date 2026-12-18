declare interface Config {
  id?: string;
  key: string;
  value?: any;
  name: string;
  group?: string;
  controlType: "INPUT" | "NUMBER" | "SELECT" | "MULTIPLE_SELECT" | "SWITCHER" | "IP";
  numberStep?: number;
  numberPrecision?: number;
  numberMin?: number;
  numberMax?: number;
  selectOptions?: {
    label: string;
    value: string;
  }[];
  required: boolean;
  buildIn: boolean;
  remark?: string;
  validate?: string;
  sort: number;
}
declare interface SimpleConfig {
  id: string;
  value?: any;
}
declare interface ConfigDialogProps {
  form: Config;
  dialog: {
    show: boolean;
    mode: OpenDialogType;
  };
  groupOptions?: string[];
}
