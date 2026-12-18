import http from "@/api";
import type { PageResult } from "@/api/interface";
import type { PageSchema } from "@/components/designer/types";

/**
 * 业务设计功能 API（数据模型 / 视图 / 脚本 / 工作流）
 */

/**
 * 表类型对应的默认字段模板（不含 modelId / id，由创建时填充）
 * 与后端 BizDesignFieldConstants.TABLE_TYPE_FIELDS 保持一致
 */
export const TABLE_TYPE_FIELDS: Record<BizTableType, Omit<BizDataModelField, "id" | "modelId">[]> = {
  BASE_ENTITY: [
    { name: "ID", fieldKey: "id", type: "ID", required: false, builtIn: true },
    { name: "创建时间", fieldKey: "create_time", type: "DATETIME", required: false, builtIn: true },
    { name: "创建人", fieldKey: "create_by", type: "ID", required: false, builtIn: true },
    { name: "创建人IP", fieldKey: "create_ip", type: "TEXT", length: 30, required: false, builtIn: true },
    { name: "更新时间", fieldKey: "update_time", type: "DATETIME", required: false, builtIn: true },
    { name: "更新人", fieldKey: "update_by", type: "ID", required: false, builtIn: true },
    { name: "更新人IP", fieldKey: "update_ip", type: "TEXT", length: 30, required: false, builtIn: true },
    { name: "删除标记", fieldKey: "deleted", type: "BOOLEAN", required: false, builtIn: true }
  ],
  RESOURCE: [{ name: "资源", fieldKey: "res_id", type: "ID", required: true, builtIn: true }],
  VERSION: [{ name: "乐观锁版本号", fieldKey: "version", type: "ID", required: true, builtIn: true }],
  TREE: [
    { name: "ID", fieldKey: "id", type: "ID", required: false, builtIn: true },
    { name: "名称", fieldKey: "name", type: "TEXT", length: 255, required: true, builtIn: true },
    { name: "上级ID", fieldKey: "parent_id", type: "ID", required: false, builtIn: true },
    { name: "排序", fieldKey: "sort", type: "INTEGER", required: true, builtIn: true },
    { name: "祖籍列表", fieldKey: "ancestors", type: "TEXT", length: 255, required: false, builtIn: true },
    { name: "是否启用", fieldKey: "enable", type: "BOOLEAN", required: true, builtIn: true }
  ]
};

/** 租户/公司隔离的业务额外内置字段（主表与子表均需创建，数据按公司/租户隔离） */
export const COMPANY_FIELDS: Omit<BizDataModelField, "id" | "modelId">[] = [
  { name: "公司/租户", fieldKey: "compId", type: "ID", required: false, builtIn: true }
];

/** 构造空的工作流定义（设计器初始结构） */
export const createEmptyDefinition = (name: string) =>
  JSON.stringify({
    id: "",
    name: "",
    version: 1,
    nodes: [
      {
        id: "2ge25hjx",
        type: "end",
        name: "结束",
        x: 274,
        y: 92,
        properties: {
          width: 64,
          height: 74
        }
      },
      {
        id: "762dfz9b",
        type: "start",
        name: "开始",
        x: 115,
        y: 91,
        properties: {
          initiatorScope: [],
          formFields: [],
          width: 64,
          height: 74
        }
      }
    ],
    edges: [
      {
        id: "xam27v9c",
        sourceNodeId: "762dfz9b",
        targetNodeId: "2ge25hjx",
        sourceAnchorId: "762dfz9b_right",
        targetAnchorId: "2ge25hjx_left",
        startPoint: {
          x: 138,
          y: 84
        },
        endPoint: {
          x: 248,
          y: 84
        },
        pointsList: [
          {
            x: 138,
            y: 84
          },
          {
            x: 248,
            y: 84
          }
        ]
      }
    ]
  });

export const bizDesignApi = () => {
  return {
    /** 查询业务下的数据模型列表 */
    getDataModelList: (businessId: string) => {
      return http.post<BizDataModel[]>("/bizDesign/getDataModelList", { businessId });
    },

    /** 全量查询数据模型列表（跨业务总览场景：轻量投影不含视图长文本字段，按业务ID、模型ID升序） */
    getAllDataModelList: () => {
      return http.post<BizDataModelListItem[]>("/bizDesign/getAllDataModelList", {});
    },

    /** 新增或更新数据模型（新增时后端自动创建默认字段；更新时对新增的表类型自动补充字段） */
    addOrUpdateDataModel: (model: BizDataModel) => {
      return http.post("/bizDesign/addOrUpdateDataModel", model);
    },

    /** 预览视图配置生成的 SELECT（无状态：不落库不执行 DDL，供保存前核对与「转为手写」取文本） */
    previewViewSql: (viewName: string, viewConfig: ViewConfig) => {
      return http.post<string>("/bizDesign/previewViewSql", { viewName, viewConfig });
    },

    /** 查询物理表的列清单（视图配置的分支列映射与过滤条件的源列选择来源） */
    listTableColumns: (tableName: string) => {
      return http.post<ViewSourceColumn[]>("/bizDesign/listTableColumns", { tableName });
    },

    /** 列出默认数据源中可导入的物理表（含系统平台表，导入后模型只读；已被数据模型绑定的表带绑定模型名） */
    listImportTables: () => {
      return http.post<ImportTableItem[]>("/bizDesign/listImportTables", {});
    },

    /** 从已有数据库表导入数据模型（仅登记元数据不建列，导入后需「同步到数据库」补齐平台必需列），返回新模型ID */
    importDataModelFromTable: (payload: DataModelImportPayload) => {
      return http.post<string>("/bizDesign/importDataModelFromTable", payload);
    },

    /** 从表结构刷新模型字段配置：以物理表当前列为唯一真源删除并重建字段行（仅限系统平台表只读模型） */
    refreshModelFromTable: (modelId: string) => {
      return http.post("/bizDesign/refreshModelFromTable", { modelId });
    },

    /** 删除数据模型（dropTable 指定是否同步删除物理表；后端级联删除其下所有字段） */
    deleteDataModel: (modelId: string, dropTable: boolean) => {
      return http.post("/bizDesign/deleteDataModel", { modelId, dropTable });
    },

    /** 查询模型下的字段列表（不分页，按 sort 升序） */
    getModelFieldList: (params: { modelId: string }) => {
      return http.post<BizDataModelField[]>("/bizDesign/getModelFieldList", params);
    },

    /** 查询模型字段列表（表单场景：末尾追加流程标题虚拟内置字段，值不落表） */
    getModelFieldListForForm: (params: { modelId: string }) => {
      return http.post<BizDataModelField[]>("/bizDesign/getModelFieldListForForm", params);
    },

    /** 查询模型的引用属性字段（OBJECT 引用字段展开的「引用字段键$目标字段键」合成键，仅供列与导出列候选） */
    getRefAttrFields: (params: { modelId: string }) => {
      return http.post<BizDataModelField[]>("/bizDesign/getRefAttrFields", params);
    },

    /** 新增或更新模型字段（内置字段后端拒绝编辑核心属性） */
    addOrUpdateModelField: (field: BizDataModelField) => {
      return http.post("/bizDesign/addOrUpdateModelField", field);
    },

    /** 删除模型字段（内置字段或当前模型表类型已勾选的字段后端拒绝删除） */
    deleteModelField: (fieldId: string) => {
      return http.post("/bizDesign/deleteModelField", { fieldId });
    },

    /** 查询模型的物理列清单（供索引配置选择列，indexable=false 的列会给出不可建索引的原因） */
    getModelColumns: (modelId: string) => {
      return http.post<ModelColumn[]>("/bizDesign/getModelColumns", { modelId });
    },

    /** 查询当前数据库的索引能力（是否支持索引、键长上限、上限是否被数据库强制校验），仅作判定依据展示 */
    getIndexCapability: () => {
      return http.post<DialectIndexCapability>("/bizDesign/getIndexCapability", {});
    },

    /** 查询当前数据库允许的文本字段最大长度（设计器动态限制长度输入并提示换算口径） */
    getTextFieldLimit: () => {
      return http.post<DialectTextFieldLimit>("/bizDesign/getTextFieldLimit", {});
    },

    /** 保存模型的索引配置（只写元数据，需再点「同步到数据库」才落到物理表） */
    saveModelIndexes: (modelId: string, indexes: ModelIndex[]) => {
      return http.post("/bizDesign/saveModelIndexes", { modelId, indexes });
    },

    /** 同步模型定义到数据库：表不存在则建表并创建索引；表已存在只补缺失列，索引返回比对结论与待执行 SQL */
    syncDataModelTable: (modelId: string) => {
      return http.post<ModelSyncResult>("/bizDesign/syncDataModelTable", { modelId });
    },

    /** 批量查询模型的物理表是否已创建（未创建的模型在列表上标记「未同步」） */
    getModelSyncState: (modelIds: string[]) => {
      return http.post<ModelSyncState[]>("/bizDesign/getModelSyncState", { modelIds });
    },

    /** 查询模型定义与数据库实际结构的差异明细（只读，不执行任何 DDL；needSync 与模型列表红点同源） */
    getModelStructureDiff: (modelId: string) => {
      return http.post<ModelStructureDiff>("/bizDesign/getModelStructureDiff", { modelId });
    },

    /** 查询模型（fieldKey 为空）或其字段（fieldKey 非空）被哪些模块/业务下的视图引用，供改动前评估影响面 */
    getModelReferences: (modelId: string, fieldKey?: string) => {
      return http.post<ModelRefView[]>("/bizDesign/getModelReferences", { modelId, fieldKey: fieldKey || undefined });
    },

    /**
     * 全量重建视图引用反向表。
     * 引用查询靠解析视图页面结构里的固定键名（modelId/modelFieldId/field）派生信号，设计器改了键名约定后
     * 已入库的旧信号不会自动更新，必须重建一次，否则引用查询的召回会静默下降而不报任何错。
     * compare=true 时顺带用旧的全量扫描口径复算一遍并返回差异，用于校验反向表没有漏报（很慢，仅校验期用）。
     */
    rebuildViewRefs: (compare = false) => {
      return http.post<ViewRefRebuildResult>("/bizDesign/rebuildViewRefs", { compare });
    },

    /** 查询业务下的视图列表（不分页） */
    getViewList: (businessId: string) => {
      return http.post<BizView[]>("/bizDesign/getViewList", { businessId });
    },

    /** 查询业务下指定平台的基础视图列表（供普通视图创建时下拉选择，platform 对应 type = base_pc/base_mobile/base_all） */
    getBaseViewList: (businessId: string, platform: "pc" | "mobile" | "all") => {
      return http.post<BizView[]>("/bizDesign/getBaseViewList", { businessId, platform });
    },

    /** 查询某个基础视图下的派生视图列表（不分页） */
    getDerivedViewList: (businessId: string, baseViewId: string) => {
      return http.post<BizView[]>("/bizDesign/getDerivedViewList", { businessId, baseViewId });
    },

    /** 新增视图（创建即 v1）/ 更新当前生效版本内容（版本号不变，同步刷新该版本快照；视图类型不可改） */
    addOrUpdateView: (view: BizView) => {
      return http.post("/bizDesign/addOrUpdateView", view);
    },

    /** 获取视图的合并后 Schema（基础视图返回自身 schema；普通视图返回 基础 schema + overrides 合并结果） */
    getViewSchema: (viewId: string) => {
      return http.post<PageSchema>("/bizDesign/getViewSchema", { viewId });
    },

    /** 按视图编码+版本号获取合并后 Schema（version 为空/0 取最新，最新内容存主表；历史版本取版本表快照） */
    getViewSchemaByCode: (params: { businessId: string; code: string; version?: number }) => {
      return http.post<PageSchema>("/bizDesign/getViewSchemaByCode", params);
    },

    /** 分页查询视图的历史版本清单（version 倒序，含当前生效/最新版本号） */
    getViewVersions: (params: ReqBizViewVersionPageParams) => {
      return http.post<VersionList<BizViewVersion>>("/bizDesign/getViewVersions", params);
    },

    /** 保存为新版本：本次内容写入新版本行并切为当前生效；历史版本行内容不变 */
    saveViewAsNewVersion: (view: BizView) => {
      return http.post("/bizDesign/saveViewAsNewVersion", view);
    },

    /** 恢复历史版本：把版本行内容写回主表并切为当前生效（不新增版本号） */
    restoreViewVersion: (viewId: string, version: number) => {
      return http.post("/bizDesign/restoreViewVersion", { viewId, version });
    },

    /** 删除非当前生效版本（被流程/页面/视图引用时后端阻止并列出引用方） */
    deleteViewVersion: (viewId: string, version: number) => {
      return http.post("/bizDesign/deleteViewVersion", { viewId, version });
    },

    /** 删除视图及其全部版本（被派生视图/工作流/打印模板/动态页面/其他视图引用时后端阻止并列出引用方） */
    deleteView: (viewId: string) => {
      return http.post("/bizDesign/deleteView", { viewId });
    },

    /** 查询业务下的脚本列表（不分页） */
    getScriptList: (businessId: string) => {
      return http.post<BizScript[]>("/bizDesign/getScriptList", { businessId });
    },

    /** 新增或更新脚本（事件仅允许 beforeSubmit / afterSave / taskNode） */
    addOrUpdateScript: (script: BizScript) => {
      return http.post("/bizDesign/addOrUpdateScript", script);
    },

    /** 删除脚本 */
    deleteScript: (scriptId: string) => {
      return http.post("/bizDesign/deleteScript", { scriptId });
    },

    /** 查询业务下的工作流列表（不分页） */
    getWorkflowList: (businessId: string) => {
      return http.post<BizWorkflow[]>("/bizDesign/getWorkflowList", { businessId });
    },

    /** 新增或更新工作流 */
    addOrUpdateWorkflow: (workflow: BizWorkflow) => {
      return http.post("/bizDesign/addOrUpdateWorkflow", workflow);
    },

    /** 删除工作流 */
    deleteWorkflow: (workflowId: string) => {
      return http.post("/bizDesign/deleteWorkflow", { workflowId });
    },

    /** 查询工作流详情（主表草稿 + 当前生效版本定义 + 是否有未发布修改） */
    getWorkflowDetail: (workflowId: string) => {
      return http.post<WorkflowDetail>("/bizDesign/getWorkflowDetail", { workflowId });
    },

    /** 分页查询工作流的历史版本清单（version 倒序） */
    getWorkflowVersions: (params: ReqBizWorkflowVersionPageParams) => {
      return http.post<PageResult<BizWorkflowVersion>>("/bizDesign/getWorkflowVersions", params);
    },

    /** 发布工作流：mode=RELEASE 全新发布（版本号+1，不影响在途）/ RELEASE_EDIT 修改发布（覆盖当前版本，影响在途）；返回配置期警告（不阻断发布） */
    publishWorkflow: (params: { workflowId: string; mode: "RELEASE" | "RELEASE_EDIT"; description?: string }) => {
      return http.post<string[]>("/bizDesign/publishWorkflow", params);
    },

    /** 回退到历史版本（仅改变当前生效版本号，草稿内容保留） */
    rollbackWorkflow: (params: { workflowId: string; version: number }) => {
      return http.post("/bizDesign/rollbackWorkflow", params);
    },

    /** 更新指定历史版本（仅配置级变更；检测到结构变化会被拒绝，草稿与其他版本不受影响） */
    saveWorkflowVersion: (params: { workflowId: string; version: number; definition: string; description?: string }) => {
      return http.post("/bizDesign/saveWorkflowVersion", params);
    },

    /** 查询打印模板列表（businessId 为空时查询独立模板） */
    getPrintTemplateList: (businessId?: string) => {
      return http.post<BizPrintTemplate[]>("/bizDesign/getPrintTemplateList", { businessId });
    },

    /** 获取打印模板详情（含当前生效版本内容） */
    getPrintTemplate: (templateId: string) => {
      return http.post<BizPrintTemplate>("/bizDesign/getPrintTemplate", { templateId });
    },

    /** 新增打印模板（创建即 v1）/ 更新当前生效版本内容（版本号不变，同步刷新该版本快照） */
    addOrUpdatePrintTemplate: (template: BizPrintTemplate) => {
      return http.post("/bizDesign/addOrUpdatePrintTemplate", template);
    },

    /** 删除打印模板（存在绑定关系时后端阻止） */
    deletePrintTemplate: (templateId: string) => {
      return http.post("/bizDesign/deletePrintTemplate", { templateId });
    },

    /** 保存打印模板为新版本：本次内容写入新版本行并切为当前生效；历史版本行内容不变 */
    savePrintTemplateAsNewVersion: (template: BizPrintTemplate) => {
      return http.post("/bizDesign/savePrintTemplateAsNewVersion", template);
    },

    /** 恢复打印模板历史版本：把版本行内容写回主表并切为当前生效（不新增版本号） */
    restorePrintTemplateVersion: (templateId: string, version: number) => {
      return http.post("/bizDesign/restorePrintTemplateVersion", { templateId, version });
    },

    /** 删除打印模板非当前生效版本 */
    deletePrintTemplateVersion: (templateId: string, version: number) => {
      return http.post("/bizDesign/deletePrintTemplateVersion", { templateId, version });
    },

    /** 分页查询打印模板历史版本清单（version 倒序，含当前生效/最新版本号） */
    getPrintTemplateVersions: (params: ReqBizPrintTemplateVersionPageParams) => {
      return http.post<VersionList<BizPrintTemplateVersion>>("/bizDesign/getPrintTemplateVersions", params);
    },

    /** 按模板编码+版本号获取模板内容（version 为空/0 取当前生效版本） */
    getPrintTemplateByCode: (params: { businessId?: string; code: string; version?: number }) => {
      return http.post<string>("/bizDesign/getPrintTemplateByCode", params);
    },

    /** 绑定打印模板到场景（同场景同模板重复绑定由后端幂等处理） */
    bindPrintTemplate: (ref: BizPrintTemplateRef) => {
      return http.post("/bizDesign/bindPrintTemplate", ref);
    },

    /** 解绑打印模板 */
    unbindPrintTemplate: (refId: string) => {
      return http.post("/bizDesign/unbindPrintTemplate", { refId });
    },

    /** 查询打印模板的全部绑定关系（绑定配置对话框列出现有绑定） */
    getPrintTemplateRefs: (templateId: string) => {
      return http.post<BizPrintTemplateRef[]>("/bizDesign/getPrintTemplateRefs", { templateId });
    },

    /** 查询场景绑定的打印模板列表（按绑定关系精确匹配） */
    getBoundPrintTemplates: (refType: BizPrintTemplateRefType, refId: string) => {
      return http.post<BizPrintTemplate[]>("/bizDesign/getBoundPrintTemplates", { refType, refId });
    },

    /** 组装打印渲染数据：模板内容 + 主表行 + 子表明细 + 纸张配置 */
    renderPrintData: (templateId: string, dataId: string) => {
      return http.post<BizPrintRenderData>("/bizDesign/renderPrintData", { templateId, dataId });
    }
  };
};
