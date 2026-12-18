/**
 * 移动端上传共享逻辑（文件上传 / 图片上传）
 * 与 PC 端 UploadRenderer/ImageUploadRenderer 行为对齐：
 * - 真实上传：afterRead → http.post(action)，成功后记录服务端文件 ID 并写回表单字段
 * - 删除：本会话新上传的立即调 deleteAction 删除；既有附件只改表单值，待保存/审批生效后由后端清理
 * - 预览：图片走 van-image-preview，非图片走站内预览弹层（MobileFilePreviewPopup）
 * - 文件名：文件上传通过 fileNameAction 根据 ID 反查文件名（失败回退为 ID）；图片上传仅展示缩略图，不查询文件名
 * - 值模型：limit === 1 时值为单个 ID 字符串，否则为 ID 数组
 */
import { ref, watch, type Ref } from "vue";
import { showToast, showImagePreview } from "vant";
import http from "@/api/index";
import { withShareQuery } from "@/utils/shareContext";
import { useUploadContextRef } from "@/components/designer/hooks/useUploadContext";
import { useFileRegistry } from "@/components/designer/hooks/useFileRegistry";
import { buildFileUrl, buildFileContextHeaders } from "@/utils/fileContext";
import { isPreviewEnabled, fetchPreviewUrl, PREVIEW_DISABLED_TIP } from "@/utils/filePreview";
import { isPermReadonly as isPermReadonlyValue } from "./permReadonly";

/** van-uploader 文件项（在 Vant 标准字段基础上附带服务端文件 ID 与文件名） */
export interface MobileUploadFile {
  url?: string;
  file?: File;
  status?: "uploading" | "done" | "failed";
  message?: string;
  /** 服务端文件 ID */
  id?: string;
  /** 文件名 */
  name?: string;
  isImage?: boolean;
}

interface UseMobileUploadOptions {
  /** 当前组件 schema（响应式读取） */
  schemaGetter: () => { props?: Record<string, any> };
  /** 渲染模式 */
  modeGetter: () => "design" | "preview" | "render" | undefined;
  /** 表单字段当前值（组件 modelValue） */
  modelValueGetter: () => any;
  /** 写回组件值 */
  emitValue: (value: any) => void;
  /** 事件处理器（由 ComponentRenderer 注入） */
  eventHandlersGetter: () => Record<string, (...args: any[]) => void> | undefined;
  /** 表单级禁用（van-form provide 下发） */
  formDisabled?: Ref<boolean>;
  /** 默认接受类型（图片上传为 image/*） */
  defaultAccept?: string;
  /** 默认最大数量 */
  defaultLimit?: number;
  /** 是否需要通过 fileNameAction 查询文件名（图片上传仅展示缩略图，无需文件名） */
  needFileName?: boolean;
}

/** 判断 URL 是否为图片地址 */
function isImageUrl(url: string): boolean {
  return /\.(jpg|jpeg|png|gif|bmp|webp|svg|ico)(\?.*)?$/i.test(url);
}

export function useMobileUpload(options: UseMobileUploadOptions) {
  const { schemaGetter, modeGetter, modelValueGetter, emitValue, eventHandlersGetter } = options;

  /** 当前文件上传上下文（工作流/业务数据/页面）；无上下文时上传下载被阻断 */
  const uploadContext = useUploadContextRef();
  /** 表单级文件登记表：用于区分「既有附件」与「本次会话新上传」；无 PageRenderer 的独立场景为 null */
  const fileRegistry = useFileRegistry();

  const fileList = ref<MobileUploadFile[]>([]);
  /** 跟踪已处理的 ID，防止 emitValue 触发重复查询 */
  let lastProcessedIds = "";

  const props = () => schemaGetter().props || {};

  /** 最大上传数量 */
  const limitNum = () => props().limit ?? options.defaultLimit ?? 3;

  /** 是否只读或禁用（只读时同样禁用上传与删除，仅展示列表） */
  const isReadonlyOrDisabled = () => {
    const p = props();
    return p.readonly === true || p.disabled === true || options.formDisabled?.value === true;
  };

  /** 权限只读：不灰化，但同样禁用上传与删除 */
  const isPermReadonly = () => isPermReadonlyValue(props(), options.formDisabled?.value === true);

  /** 真禁用（显式禁用 / 表单级禁用）：与 PC 一致，禁止预览与下载；只读仍可预览 */
  const isDisabledOnly = () => props().disabled === true || options.formDisabled?.value === true;

  /** 从内部文件列表提取 ID 并发射为组件值（limit === 1 时为单个字符串） */
  function doEmitValue() {
    const ids = fileList.value.filter(f => f.id).map(f => f.id!) as string[];
    lastProcessedIds = JSON.stringify([...ids].sort());
    emitValue(limitNum() === 1 ? ids[0] || "" : ids);
  }

  /** 构造文件预览 URL */
  function getPreviewUrl(id: string): string {
    const previewAction = props().previewAction || "/api/common/file";
    return buildFileUrl(`${previewAction}?id=${encodeURIComponent(id)}&&attachment=false`, uploadContext.value);
  }

  /** 在线预览是否已启用（后端两项配置齐全时为 true） */
  const previewEnabled = ref(false);
  if (modeGetter() !== "design") {
    void isPreviewEnabled().then(val => {
      previewEnabled.value = val;
    });
  }

  /** 非图片文件的站内预览弹层状态 */
  const documentPreviewVisible = ref(false);
  const documentPreviewUrl = ref("");
  const documentPreviewName = ref("");
  const documentPreviewDownloadUrl = ref("");

  /** 打开非图片文件的站内预览：地址由后端在通过读取权限校验后构造，前端不参与拼接 */
  async function openDocumentPreview(id: string, name: string) {
    if (!previewEnabled.value) {
      showToast(PREVIEW_DISABLED_TIP);
      return;
    }
    try {
      documentPreviewUrl.value = await fetchPreviewUrl(id, uploadContext.value, "mobile");
      documentPreviewName.value = name;
      const previewAction = props().previewAction || "/api/common/file";
      documentPreviewDownloadUrl.value = buildFileUrl(
        `${previewAction}?id=${encodeURIComponent(id)}&&attachment=true`,
        uploadContext.value
      );
      documentPreviewVisible.value = true;
    } catch {
      showToast("获取文件预览地址失败，请重试");
    }
  }

  /** 构造已加载的文件列表项（附带 file.name，Vant 非图片预览项以 file.name 展示文件名） */
  function buildLoadedItem(id: string, name: string, isImage: boolean): MobileUploadFile {
    return {
      id,
      name,
      file: { name } as File,
      url: getPreviewUrl(id),
      status: "done",
      isImage
    };
  }

  /** 通过 fileNameAction 查询文件名称并初始化列表（与 PC 端 fetchFileInfo 对齐） */
  async function fetchFileInfo(ids: string[]) {
    const loadingItems: MobileUploadFile[] = ids.map(id => ({ id, url: getPreviewUrl(id), status: "done" }));
    fileList.value = loadingItems;
    // 图片上传不展示文件名，无需调用查询接口，直接按图片构造缩略图列表
    if (options.needFileName === false) {
      fileList.value = ids.map(id => buildLoadedItem(id, id, true));
      return;
    }
    try {
      const fileNameAction = props().fileNameAction || "/common/fileName";
      const res = await http.post<string[]>(fileNameAction, { ids }, buildFileContextHeaders(uploadContext.value));
      const fileNameList: { id: string; fileName: string }[] = (res as any)?.data ?? res ?? [];
      fileList.value = ids.map(id => {
        const fileName = fileNameList.find(f => f.id === id)?.fileName || id;
        return buildLoadedItem(id, fileName, isImageUrl(fileName) || isImageUrl(getPreviewUrl(id)));
      });
    } catch {
      // 查询失败，回退到 ID 作为文件名
      fileList.value = ids.map(id => buildLoadedItem(id, id, false));
    }
  }

  /** 从 modelValue 初始化文件信息，支持 setValue 和 readonly/disabled 切换动态更新 */
  watch(
    () => modelValueGetter(),
    val => {
      if (modeGetter() === "design") return;
      if (!val || (Array.isArray(val) && val.length === 0)) {
        fileList.value = [];
        lastProcessedIds = "";
        return;
      }
      const ids: string[] = Array.isArray(val) ? val.filter(Boolean) : [val];
      // 登记表单当前引用的附件：删除时只改表单值，保存成功后再由后端按差异清理
      fileRegistry?.register(ids);
      const key = JSON.stringify([...ids].sort());
      if (key === lastProcessedIds) return; // 相同 ID 不重复查询
      lastProcessedIds = key;
      fetchFileInfo(ids);
    },
    { immediate: true }
  );

  /** 执行单个文件上传 */
  async function uploadOne(item: MobileUploadFile, file: File) {
    const ctxHeaders = buildFileContextHeaders(uploadContext.value);
    if (!ctxHeaders) {
      item.status = "failed";
      item.message = "上传失败";
      showToast("未获取到文件上传上下文，无法上传");
      return;
    }
    const formData = new FormData();
    formData.append("file", file);
    const url = props().action || "/common/upload";
    try {
      item.status = "uploading";
      item.message = "上传中";
      const res = await http.post<string>(url, formData, ctxHeaders);
      const rawId = (res as any)?.data;
      if (!rawId) throw new Error("上传接口未返回文件 ID");
      const id = String(rawId);
      item.id = id;
      item.status = "done";
      item.message = "";
      item.url = getPreviewUrl(id);
      // 本会话新上传、尚未随表单保存：移除时可直接删文件，不必等保存
      fileRegistry?.registerSessionUpload(id);
      doEmitValue();
      eventHandlersGetter()?.success?.(res, file, fileList.value);
    } catch (err) {
      item.status = "failed";
      item.message = "上传失败";
      showToast(`文件「${file.name || ""}」上传失败，请重试`);
      eventHandlersGetter()?.error?.(err, file, fileList.value);
    }
    eventHandlersGetter()?.change?.(file, fileList.value);
  }

  /** van-uploader after-read：选择文件后执行真实上传 */
  function onAfterRead(data: any) {
    if (modeGetter() === "design") return;
    const items: MobileUploadFile[] = Array.isArray(data) ? data : [data];
    for (const item of items) {
      if (!item.file) continue;
      item.name = item.file.name;
      item.isImage = (item.file.type || "").startsWith("image/");
      uploadOne(item, item.file);
    }
  }

  /**
   * 删除：本会话新上传、尚未随表单保存的文件立即调接口删除；
   * 既有附件只改表单值，由后端在保存成功/审批生效后清理。
   * 无文件登记表（独立渲染、未挂 PageRenderer）时沿用旧的立即删除行为。
   * Vant 4 的 delete 事件参数为 (item, { name, index })。
   */
  async function onDelete(item: MobileUploadFile, detail?: { index?: number }) {
    if (modeGetter() === "design") return;
    if (item?.id && (!fileRegistry || fileRegistry.isSessionUpload(item.id))) {
      const deleteUrl = props().deleteAction || "/common/delete";
      try {
        await http.post(deleteUrl, { id: item.id }, buildFileContextHeaders(uploadContext.value));
      } catch {
        showToast("文件删除失败，请重试");
        // 接口失败：将被 vant 移除的项恢复到原位置
        fileList.value.splice(detail?.index ?? 0, 0, item);
        return;
      }
      fileRegistry?.unregisterSessionUpload(item.id);
    }
    doEmitValue();
    eventHandlersGetter()?.remove?.(item, fileList.value);
    eventHandlersGetter()?.change?.(item, fileList.value);
  }

  /**
   * 点击预览：图片走图片预览弹层，其他文件走站内预览弹层。
   * Vant 4 的 click-preview 事件参数为 (item, { name, index })；
   * 禁用（含表单级禁用）与 PC 口径一致不允许预览/下载，只读仍可预览。
   */
  function onClickPreview(item: MobileUploadFile, detail?: { index?: number }) {
    if (modeGetter() === "design" || isDisabledOnly()) return;
    const url = item.url || (item.id ? getPreviewUrl(item.id) : "");
    if (!url) return;
    if (item.isImage || isImageUrl(url)) {
      const urls = fileList.value.filter(f => f.isImage || (f.url && isImageUrl(f.url))).map(f => f.url || getPreviewUrl(f.id!));
      if (urls.length === 0) {
        window.open(url, "_blank");
        return;
      }
      let start = urls.indexOf(url);
      if (start === -1) start = Math.min(detail?.index ?? 0, urls.length - 1);
      showImagePreview(urls, start);
    } else if (item.id) {
      void openDocumentPreview(item.id, item.name || item.file?.name || item.id);
    }
  }

  /** 超出限制：数量超限或单个文件超出 max-size（单位 MB，0 不限制）时提示 */
  function onOversize(file: any) {
    const maxSize = Number(props().maxSize);
    const size = file?.file?.size || file?.size;
    if (maxSize > 0 && size && size > maxSize * 1024 * 1024) {
      showToast(`单个文件不能超过 ${maxSize}MB`);
    } else {
      showToast(`最多只能上传 ${limitNum()} 个文件`);
    }
    eventHandlersGetter()?.exceed?.([], fileList.value);
  }

  return {
    fileList,
    limitNum,
    isReadonlyOrDisabled,
    isPermReadonly,
    onAfterRead,
    onDelete,
    onClickPreview,
    onOversize,
    previewEnabled,
    documentPreviewVisible,
    documentPreviewUrl,
    documentPreviewName,
    documentPreviewDownloadUrl
  };
}
