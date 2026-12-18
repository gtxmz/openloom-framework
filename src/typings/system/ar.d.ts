declare interface AccessRestriction {
  id?: string;
  startIp: string;
  endIp: string;
  enable: boolean;
  startTime?: string;
  endTime?: string;
  type: "ACCEPT" | "DENY";
  sort: number;
  buildIn: boolean;
  remark?: string;
}
