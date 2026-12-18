/* AI能力相关全局类型 */

/* AI模型定义 */
declare type AiModelType = "DIALOG" | "EMBEDDING"; //DIALOG=对话模型，EMBEDDING=向量化模型
declare interface AiModel {
  id?: string; //新增时为空，修改时不为空
  name: string; //模型名称（展示用）
  type: AiModelType; //模型类型
  baseUrl: string; //OpenAI兼容接口基础地址，如https://api.openai.com/v1
  apiKey?: string; //调用密钥（列表/详情不回显，更新时为空表示不修改）
  modelName: string; //模型标识，如gpt-4o、text-embedding-3-small
  chatPath?: string; //对话接口路径（默认/chat/completions）
  embeddingPath?: string; //向量化接口路径（默认/embeddings）
  dim?: number; //向量维度（EMBEDDING类型必须配置）
  temperature?: number; //采样温度（默认0.7）
  topP?: number; //核采样（默认1）
  maxTokens?: number; //单次生成最大token数（可空）
  contextWindow?: number; //上下文窗口大小（token，可空；为空按不支持长上下文任务处理）
  supportTools?: boolean; //是否支持工具调用（可空，为空按不支持处理）
  supportStream?: boolean; //是否支持流式输出（可空，为空按不支持处理）
  clientId?: string; //关联接口客户端id（可空，为空用内置默认客户端）
  enabled: boolean; //是否启用
}
/* 后端返回的AI模型（id必填） */
declare type AiModelVO = AiModel & Required<Pick<AiModel, "id">>;
declare interface ReqAiModelParams extends ReqPage {
  name?: string; //模型名称（模糊匹配）
  type?: AiModelType; //模型类型
  enabled?: boolean; //是否启用
}

/* AI知识库定义 */
declare interface AiKb {
  id?: string; //新增时为空，修改时不为空
  name: string; //知识库名称
  description?: string; //知识库描述
  embeddingModelId?: string; //向量化模型id（EMBEDDING类型模型）
  dim?: number; //向量维度（取自向量化模型配置，无需手工填写）
  chunkSize?: number; //分块大小（字符数）
  chunkOverlap?: number; //分块重叠字符数（必须小于分块大小）
}
/* 后端返回的知识库（id必填） */
declare type AiKbVO = AiKb & Required<Pick<AiKb, "id">>;
declare interface ReqAiKbParams extends ReqPage {
  name?: string; //知识库名称（模糊匹配）
}

/* 知识库文档定义 */
declare type AiKbDocStatus = "PENDING" | "ENCODING" | "READY" | "FAILED"; //待编码/编码中/编码完成/编码失败
declare interface AiKbDoc {
  id: string; //文档id
  kbId: string; //所属知识库id
  fileName: string; //原始文件名
  ext: string; //扩展名（小写不含点）
  size: string; //文件大小（字节）
  status: AiKbDocStatus; //编码状态
  chunkCount?: number; //分块数量
  imageCount?: number; //抽取图片数量
  errorMsg?: string; //失败原因（status=FAILED时）
  createTime?: string; //上传时间
}
declare interface ReqAiKbDocParams extends ReqPage {
  kbId: string; //所属知识库id
  fileName?: string; //文件名（模糊匹配）
  status?: AiKbDocStatus; //编码状态
}

/* AI应用定义 */
declare type AiAppStatus = "DRAFT" | "PUBLISHED"; //DRAFT=草稿（不可被聊天组件选用），PUBLISHED=已发布
declare interface AiApp {
  id?: string; //新增时为空，修改时不为空
  name: string; //应用名称
  description?: string; //应用描述
  modelId?: string; //对话模型id（DIALOG类型模型）
  status?: AiAppStatus; //状态（新增时由后端置为草稿）
  systemPrompt?: string; //系统提示词
  topK?: number; //检索返回条数（1~20）
  scoreThreshold?: number; //相似度阈值（0~1，低于则过滤；为空不过滤）
  temperature?: number; //采样温度（可空则用模型配置）
  kbIds?: string[]; //关联知识库id列表（顺序即展示顺序；更新时为空数组表示清空关联）
}
/* 后端返回的AI应用（id必填） */
declare type AiAppVO = AiApp & Required<Pick<AiApp, "id">>;
declare interface ReqAiAppParams extends ReqPage {
  name?: string; //应用名称（模糊匹配）
  status?: AiAppStatus; //应用状态
}

/* 聊天引用配图 */
declare interface AiChatReferenceImage {
  imageId: string; //图片文件id（source=EMBED时经图片接口读取）
  name?: string; //图片名称
  ext?: string; //扩展名（如png/jpg，不含点）
  source: "EMBED" | "URL"; //图片来源
  url?: string; //外链地址（source=URL时）
}
/* 聊天检索引用（命中的知识块） */
declare interface AiChatReference {
  chunkId: string; //知识块id
  docId: string; //所属文档id
  docName?: string; //文档名
  seq?: number; //块内序号
  snippet?: string; //摘要
  score?: number; //相似度（0~1）
  images?: AiChatReferenceImage[]; //命中的配图
}

/* 聊天消息与会话 */
declare type AiChatRole = "USER" | "ASSISTANT"; //USER=用户，ASSISTANT=AI助手
declare type AiChatMessageStatus = "OK" | "INTERRUPTED" | "ERROR"; //正常完成/被中断/出错
declare interface AiChatMessage {
  id: string; //消息id
  sessionId: string; //所属会话id
  seq: number; //消息序号（会话内从0递增）
  role: AiChatRole; //角色
  content?: string; //消息文本内容
  references?: AiChatReference[]; //检索引用（仅助手消息）
  reasoning?: string; //推理内容（仅助手消息，上游返回时）
  modelName?: string; //生成该消息的模型标识
  status: AiChatMessageStatus; //消息状态
  createTime?: string; //消息创建时间
}
declare interface AiChatSession {
  id: string; //会话id
  appId: string; //所属应用id
  pageId: string; //发起对话的动态页面id
  title?: string; //会话标题（取首问前若干字符）
  lastTime?: string; //最后对话时间
  createTime?: string; //会话创建时间
}
declare interface ReqAiChatSessionParams extends ReqPage {
  pageId?: string; //动态页面id（可空过滤）
  appId?: string; //AI应用id（可空过滤）
}

/* 聊天记录会话（管理端，按应用查看全部用户会话） */
declare interface AiChatRecordSession extends AiChatSession {
  userId: string; //发起用户id
  userName?: string; //发起用户姓名（sys_user查无时后端回退sys_admin超管解析）
  messageCount?: string; //消息条数（后端Long经全局longAsString转字符串）
}
declare interface ReqAiChatRecordParams extends ReqPage {
  appId: string; //所属AI应用id（必填）
  title?: string; //会话标题（模糊匹配）
  userId?: string; //会话归属用户id（可空精确过滤）
}

/* 聊天记录人员筛选项（管理端，应用下有会话的用户） */
declare interface AiChatRecordUser {
  userId: string; //用户id
  userName?: string; //用户姓名（sys_user查无时后端回退sys_admin超管解析）
  account?: string; //用户账号（sys_user查无时后端回退sys_admin超管解析）
}
declare interface ReqAiChatRecordUserParams extends ReqPage {
  appId: string; //所属AI应用id（必填）
  keyword?: string; //用户姓名或账号关键字（模糊匹配，覆盖全量用户）
}

/* 上游token用量（OpenAI协议snake键名，与JSON字段一致） */
declare interface AiChatUsage {
  prompt_tokens?: number; //输入token数
  completion_tokens?: number; //生成token数（速率计算用）
  total_tokens?: number; //总token数
}

/* 聊天流式帧（SSE data内的JSON，帧内Long为数字） */
declare type AiChatFrameType = "meta" | "references" | "delta" | "reasoning" | "done" | "error";
declare interface AiChatFrame {
  type: AiChatFrameType; //帧类型
  sessionId?: string | number; //meta帧：会话id
  content?: string; //delta/reasoning帧：增量文本；error帧：错误信息
  references?: AiChatReference[]; //references帧：检索引用
  finishReason?: string; //done帧：stop=自然停止，length=长度超限
  usage?: AiChatUsage; //done帧：token用量（上游返回时）
}
