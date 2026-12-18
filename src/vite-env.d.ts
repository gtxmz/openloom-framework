/// <reference types="vite/client" />
declare module "vite-plugin-eslint" {
  import type { Plugin } from "vite";
  import type { ESLint } from "eslint";

  /** Plugin options, extending from ESlint options */
  interface Options extends ESLint.Options {
    /** Path to ESLint instance that will be used for linting */
    eslintPath?: string;
    /** Check all matching files on project startup */
    lintOnStart?: boolean;
    /** A single file, or array of files, to include when linting */
    include?: string | string[];
    /** A single file, or array of files, to exclude when linting */
    exclude?: string | string[];
    /** Custom error formatter or the name of a built-in formatter */
    formatter?: string | ESLint.Formatter["format"];
    /** The waring found will be printed */
    emitWarning?: boolean;
    /** The errors found will be printed */
    emitError?: boolean;
    /** Will cause the module build to fail if there are any warnings, based on emitWarning */
    failOnWarning?: boolean;
    /** Will cause the module build to fail if there are any errors, based on emitError */
    failOnError?: boolean;
  }

  const content: (rawOptions?: Options) => Plugin;
  export default content;
}
declare module "vuedraggable-es" {
  import type { DefineComponent, SlotsType } from "vue";
  const component: DefineComponent<
    Record<string, any>,
    {},
    {},
    {},
    {},
    {},
    {},
    {},
    string,
    {},
    {},
    {},
    SlotsType<{ item: { element: any; index: number }; header: {}; footer: {} }>
  >;
  export default component;
}

/** Monaco NLS 语言包为纯副作用模块（无类型导出），只设置全局本地化变量 */
declare module "monaco-editor/nls/lang/zh-cn.js";

declare module "xgplayer" {
  interface PlayerConfig {
    id?: string;
    el?: HTMLElement;
    url?: string | Array<{ src: string; type?: string }>;
    mediaType?: "video" | "audio";
    width?: number | string;
    height?: number | string;
    volume?: number;
    autoplay?: boolean;
    autoplayMuted?: boolean;
    loop?: boolean;
    preload?: string;
    poster?: string;
    fluid?: boolean;
    fitVideoSize?: "fixWidth" | "fixHeight" | "auto";
    presets?: any[];
    plugins?: any[];
    music?: Record<string, any>;
    [key: string]: unknown;
  }

  class Player {
    constructor(config: PlayerConfig);
    play(): void;
    pause(): void;
    reload(): void;
    destroy(): void;
    on(event: string, handler: (...args: any[]) => void): void;
    off(event: string, handler: (...args: any[]) => void): void;
    duration: number;
    currentTime: number;
    volume: number;
    paused: boolean;
    loop: boolean;
    muted: boolean;
    src: string;
    config: Record<string, any>;
    plugins: Record<string, any>;
  }

  export default Player;
}

// 扩展ImportMetaEnv，添加自定义的环境变量类型（按需写）
interface ImportMetaEnv {
  // 示例：VITE_APP_BASE_URL（Vite要求环境变量以VITE_开头才会被注入）
  readonly VITE_APP_BASE_URL: string;
  readonly MODE: "development" | "production" | "test" | "preview";
  // 更多自定义环境变量...比如 VITE_APP_API_KEY: string;
}

// 扩展ImportMeta，让其包含env属性，类型为上面的ImportMetaEnv
interface ImportMeta {
  readonly env: ImportMetaEnv;
  readonly glob: ImportGlobFunction;
}
