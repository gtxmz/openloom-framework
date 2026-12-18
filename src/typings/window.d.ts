import type { App } from "vue";

declare global {
  interface Navigator {
    msSaveOrOpenBlob: (blob: Blob, fileName: string) => void;
    browserLanguage: string;
  }

  interface Window {
    app: App<Element>;
    waitingUpdate: boolean;
    useRouter: boolean;
    //___openloom__import__: Function;
  }
}

export {};
