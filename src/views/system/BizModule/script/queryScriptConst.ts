/** 查询脚本相关展示常量（列表、编辑器统一取用，避免中文标签散落各页） */

/** 脚本类型选项（与后端约定的字符串枚举一一对应） */
export const SCRIPT_SCENE_OPTIONS: { value: BizQueryScriptScene; label: string; tip: string }[] = [
  { value: "QUERY_PAGE", label: "分页查询", tip: "列表分页读取数据" },
  { value: "EXPORT", label: "导出", tip: "导出取数（不分页，一次返回最终数据行）" },
  { value: "QUERY_BY_IDS", label: "按标识批量", tip: "按唯一标识批量取数" },
  { value: "LOOKUP", label: "选择器", tip: "下拉/选择器数据源" },
  { value: "AGGREGATE", label: "聚合", tip: "统计聚合查询" },
  { value: "HOOK_BEFORE", label: "查询前钩子", tip: "查询前加工查询条件" },
  { value: "HOOK_AFTER", label: "查询后钩子", tip: "查询后加工返回结果" },
  { value: "CALC", label: "计算", tip: "派生字段计算" }
];

/** 脚本类型 → 中文标签 */
export const SCRIPT_SCENE_LABEL: Record<BizQueryScriptScene, string> = Object.fromEntries(
  SCRIPT_SCENE_OPTIONS.map(item => [item.value, item.label])
) as Record<BizQueryScriptScene, string>;

/** 脚本状态展示配置（草稿/已发布用不同 tag 色区分） */
export const SCRIPT_STATUS_META: Record<BizQueryScriptStatus, { label: string; type: "success" | "warning" | "info" }> = {
  DRAFT: { label: "草稿", type: "warning" },
  PUBLISHED: { label: "已发布", type: "success" },
  DISABLED: { label: "已停用", type: "info" }
};

/** 列表状态展示：已发布脚本被改动会回到草稿态但仍有生效版本，需与「从未发布」区分 */
export const resolveScriptStatusMeta = (status?: BizQueryScriptStatus, currentVersion?: number) => {
  if (status === "DRAFT" && (currentVersion ?? 0) > 0) {
    return { label: "有未发布改动", type: "warning" as const };
  }
  return SCRIPT_STATUS_META[status ?? "DRAFT"] ?? SCRIPT_STATUS_META.DRAFT;
};

/** 能力声明说明（勾选面板提示与编写指南共用） */
export const SCRIPT_CAP_DESC: Record<BizQueryScriptCap, string> = {
  filter: "允许接收调用方的筛选条件。列表/聚合请求带筛选时，未声明会被拒绝。",
  sort: "允许接收调用方的排序条件。请求带排序时，未声明会被拒绝。",
  exactTotal: "允许返回精确总数。查询方案要求精确总数时，必须声明并在结果里返回 total。",
  export:
    "已废弃：导出改由「导出」场景的脚本承担（脚本一次返回最终数据行，平台不再按页反复调用分页脚本）。导出方案本身即具备导出能力，无需再勾选；存量勾选保留但不再影响导出判定。",
  keyword: "允许接收关键字搜索。选择器脚本必须声明，且选择器场景关键字为空时平台直接返回空集、不执行脚本（所以选择器脚本里 keyword 一定非空）；导出场景只在请求真的带关键字时才注入 params.keyword，不要假设它一定存在。"
};

/** 能力声明选项（与后端 declaredCaps 约定一致） */
export const SCRIPT_CAP_OPTIONS: { value: BizQueryScriptCap; label: string; desc: string }[] = [
  { value: "filter", label: "过滤", desc: SCRIPT_CAP_DESC.filter },
  { value: "sort", label: "排序", desc: SCRIPT_CAP_DESC.sort },
  { value: "exactTotal", label: "精确总数", desc: SCRIPT_CAP_DESC.exactTotal },
  { value: "export", label: "导出", desc: SCRIPT_CAP_DESC.export },
  { value: "keyword", label: "关键字搜索", desc: SCRIPT_CAP_DESC.keyword }
];

/** 脚本类型说明：用途 / 入参 / 返回 / 能力要求 / 关键限制（编辑器顶部提示与编写指南共用） */
export const SCRIPT_SCENE_DOC: Record<
  BizQueryScriptScene,
  { usage: string; params: string; returns: string; capTip: string; limits: string }
> = {
  QUERY_PAGE: {
    usage: "作为「列表」读场景的取数脚本，按查询方案的分页策略返回数据。",
    params:
      "modelCode、pageNum、pageSize、filters、orders，以及方案声明的查询参数（按参数名平铺）；导出请求带关键字时还会带 keyword。filters 已包含平台注入条件（关联列表/外部视图），无需脚本自己追加。",
    returns:
      "List<Map>，或 {rows: List<Map>, total: 数字}；每行必须带 id。返回 total 即视为精确总数，不返回则总数按估算处理。",
    capTip:
      "需要接收筛选勾「过滤」，需要接收排序勾「排序」；方案要求精确总数时勾「精确总数」并返回 total；该脚本要被导出复用时勾「导出」。",
    limits:
      "服务端分页只返回请求的那一页，不返回这一页以外的行，也不能靠平台截断：脚本必须自己按 pageSize 取数（read.page 已按传入的 pageNum/pageSize 取），返回行数多于 pageSize 会原样返回给前端；内存分页会强制 pageNum=1、pageSize=maxRows+1，要求脚本返回全部命中行（超过 maxRows 直接失败），由平台负责切页。排序键不唯一时切页会重复或漏行，请追加 id 作为最后排序键。"
  },
  EXPORT: {
    usage: "作为「导出」读场景的取数脚本，不分页、一次返回最终要导出的全部数据行，由平台逐批写入导出文件。",
    params:
      "modelCode、filters、orders（脚本声明了对应能力时平台才会下发），以及方案声明的查询参数（按参数名平铺）；没有 pageNum / pageSize；导出请求真的带关键字时另有 keyword。filters 已包含平台注入条件。",
    returns:
      "List<Map> 或 {rows: List<Map>}；返回的即全部导出数据，平台不会翻页、不会再调用第二次。文件表头与列按模型字段显示名与本次导出勾选的列生成，脚本额外返回的非模型列不会进入文件。",
    capTip:
      "需要接收筛选/排序时勾「过滤」「排序」；导出能力由导出方案自动具备，无需勾「导出」（存量勾选不再参与判定）。",
    limits:
      "平台只做行数上限计数拦截：超过上限直接失败（610），不截断。脚本返回的数据全部驻留内存，必须自己控制数据量——用条件缩小范围，或分页读取后确认总量再返回；无界取数会直接压垮应用内存。"
  },
  QUERY_BY_IDS: {
    usage: "作为「按标识」读场景的取数脚本，用主键集合一次批量取回多行。",
    params: "modelCode、ids（List<Long> 主键集合，已去重，单次最多 10000 个）。",
    returns: "List<Map> 或 {rows: List<Map>}；每行必须带 id，总数恒等于返回行数。",
    capTip: "不接收筛选/排序/关键字，直接使用 read.rows(modelCode, ids) 即可。",
    limits: "返回行缺 id 直接失败；缺失的记录由脚本自行决定是否跳过（通常跳过）。"
  },
  LOOKUP: {
    usage: "作为「选择器」读场景的数据源，供下拉选择、选择器弹窗按关键字搜索并分页。",
    params: "modelCode、pageNum、pageSize、filters、orders、keyword（用户输入的关键字，平台保证非空）。",
    returns:
      "List<Map> 或 {rows, total}；每行必须带 value（选项值），label（选项文本）缺失时用 value 兜底；id 可选。total 语义与列表一致：不返回时按估算，选择器分页会因此不准。",
    capTip: "必须勾选「关键字搜索」，否则不能用于选择器；需要接收筛选/排序时再勾对应能力。",
    limits:
      "关键字为空时平台直接返回空集、不执行脚本。请求的每页行数由平台统一夹到最多 100 条（模型直查与脚本方式相同）；平台不按脚本返回的行数二次裁剪，脚本必须自己按 pageSize 取数（read.page 已按传入的 pageNum/pageSize 取），否则一次会返回过多选项。"
  },
  AGGREGATE: {
    usage: "作为「聚合」读场景的取数脚本，返回统计指标（如总数、求和）。",
    params: "modelCode、filters，以及方案声明的查询参数。",
    returns: "Map（键=指标名，值=标量），不能包含 rows/data。",
    capTip: "需要接收筛选时勾「过滤」。",
    limits:
      "没有 pageNum/pageSize/orders/keyword，聚合结果不分页。params.filters 是 Map 列表，要用于 read.count 需先转成 BizDataFilter；read 没有 sum/avg/group by，求和需 read.query 取数后本地汇总，单次最多 10000 行——命中行超过 10000 时无法在本脚本内完整汇总（不能边分页边累加，那样会重复计算），只能用 filters 缩小范围或改用其它统计方式。"
  },
  HOOK_BEFORE: {
    usage: "挂到查询方案上，在取数前加工查询条件（改写筛选、排序、关键字、分页或方案参数）。",
    params:
      "modelCode、filters、orders、keyword、pageNum、pageSize、params（方案参数子 Map，读取要写 params.get(\"params\") 再取值，不是平铺）；导出场景不分页，只执行一次且不传 pageNum / pageSize。",
    returns:
      "Map，只返回需要覆盖的键：filters / orders / keyword / pageNum / pageSize / params；未返回的键保持原值，其它键（如 total）被忽略。",
    capTip: "运行期不做方案能力校验；但保存时会探测代码中的 filters / orders / keyword 标识符（含字符串键名），用到时仍需勾选对应能力。",
    limits:
      "返回的筛选/排序字段必须在「模型字段 + id + flowState + flowCurrentNodeNames」内，算子必须合法，否则直接失败；pageSize 夹到 1~500。两个钩子都没配的方案不可用。"
  },
  HOOK_AFTER: {
    usage:
      "挂到查询方案上，在平台取数完成后加工返回结果（改写字段值、改名、过滤行等）；导出场景按批调用，每批处理一次。",
    params:
      "modelCode、rows（平台已取回并完成解密、人名/引用回填的行集合，返回前还会再按可见字段投影一次）、total；导出场景只有当前批的 rows（不含 total）。",
    returns:
      "Map，其中 rows 为加工后的行集合（整体替换）；不返回 rows 或返回 null 表示不改变结果，返回空数组表示空页；导出场景替换的是当前批，不是全量结果。",
    capTip: "运行期不做方案能力校验；但保存时仍会探测代码中的 filters / orders / keyword 标识符。",
    limits:
      "修改 total 无效（结果仍用模型直查总数）：过滤掉部分行后，前端总数不变，会出现「总数与行数不符」「末页空页」。返回行还会再投影一次，只保留 id + 模型可见字段 + createByName/updateByName/flowState/flowCurrentNodeNames/flow_title + 「可见字段$任意后缀」形式的键；不在这几类里的新列一律丢弃。导出场景没有 total 语义，过滤行不会引起总数不符，但文件仍按导出勾选列投影，非模型列不会进入文件。"
  },
  CALC: {
    usage: "作为派生字段的计算脚本，按当前业务行字段值计算并回写指定字段。",
    params:
      'params 中直接平铺当前业务行字段值，按字段编码取值，如 params.get("amount")（amount 是数据模型「字段编码」列的键，不是字段名称）；另含 recordId（当前行主键）、modelCode。试算时值来自表单，可能是字符串原值。',
    returns: "Map（键=要写入的字段编码，值=计算结果）；未返回的字段本轮不更新。",
    capTip: "计算脚本不接收外部筛选/排序，无需勾选能力。",
    limits:
      "没有 pageNum/pageSize/filters/orders，不能在本脚本内分页取数汇总。结果会按目标字段类型转换（数值 / 布尔 / 日期时间，字符串 \"100\" 这类数值文本可以正常转换，非法数值报错）；未配置输出键时按「配置的输出字段 → 本字段键 → 唯一键」取值；提交时若与试算结果不一致且未确认，会返回差异确认（611）。"
  }
};

/** 筛选与排序结构说明（脚本 params.filters 与 read.page 共用，按要点分行渲染避免长段落） */
export const SCRIPT_FILTER_DOC_LINES: string[] = [
  "filters 为列表，每项 {field, op, value, value2}；op 不写默认 eq。",
  "多个 filters 之间是 AND（必须全部命中）；没有 OR 和括号分组。「任一命中」只能用 fset / jset（自带 OR 语义）或 in / notIn 这类多值算子；跨多个字段的 OR 只能分多次 read 后在脚本里合并（注意单次 10000 行上限）。",
  "field 必须是数据模型「字段编码」（物理列名），大小写敏感，不是字段名称；只能用模型字段或 id，且读时计算字段不可用。",
  "params.filters 是调用方下发的原始条件（已含平台注入条件）。复制 params 后重新 put(\"filters\", 新列表) 是整体替换：必须先把原 filters 全部 addAll 进来再追加，否则等于丢弃调用方筛选。",
  "op 取 eq / ne / like / gt / ge / lt / le / in / notIn / between / isNull / isNotNull / fset / jset。",
  "like 本身就是包含匹配（平台自动两侧加 %），不用自己拼通配符；显式写 %关键字% 也能用。",
  "in / notIn / fset / jset 的 value 必须是集合，例如 java.util.List.of(1L, 2L)；传逗号串会被拒绝。",
  "between 是闭区间（含起点与终点），必须同时给 value（起点）与 value2（终点）；isNull / isNotNull 不看 value。",
  "fset 用于逗号串存储的多值列（如 \"1,2,3\"），jset 用于 JSON 数组列；两者都是「任一值命中」。",
  "加密存储的字段筛选受限：AES 加密列不能作为任何筛选条件（会直接报错）；TOKEN 加密列只支持 eq / ne / like / isNull / isNotNull。",
  "引用（OBJECT）字段按存储的 id 过滤，field 仍是字段编码，value 传 id（不是显示名）。",
  "值会按列类型自动转换（数字、日期、布尔可以传文本），转换失败会报错。",
  "方案参数可能没有值：先用 params.get(\"xxx\") 判 null / 空串，再决定是否追加对应筛选，不要把空值直接塞进 eq。",
  "orders 为列表，每项 {field, dir}；dir 只认 desc（忽略大小写），其它值或留空按 asc；不传 orders 时按 id 倒序。",
  "排序键不唯一（如 create_time 有重复值）时，导出/内存分页切页会重复或漏行；请把 id 追加为最后一个排序键。",
  "字段越界会直接报「非法字段」，不会静默忽略。"
];

/** read 只读门面方法说明（编写指南「read 取数 API」页签）：签名只含入参类型，返回类型单列展示 */
export const READ_API_DOC: { signature: string; returns: string; desc: string }[] = [
  {
    signature: "read.page(String modelCode, Map<String, Object> params)",
    returns: "Map<String, Object>（含 rows、total）",
    desc: "最常用：按 params 中的 pageNum / pageSize / filters / orders 取一页；total 由内部计数得到（精确）。pageNum 缺省 1、pageSize 缺省 20。只有一个签名，没有重载；需要不同条件时复制 params 并覆盖对应键再传入。"
  },
  {
    signature: "read.row(String modelCode, Long id)",
    returns: "Map<String, Object> 或 null",
    desc: "按主键读取单行；记录不存在或 id 为空时返回 null。"
  },
  {
    signature: "read.rows(String modelCode, List<Long> ids)",
    returns: "List<Map<String, Object>>",
    desc: "按主键批量读取；自动去重，空集合返回空列表；单次最多 10000 条，内部按 500 条分片查询。"
  },
  {
    signature: "read.query(String modelCode, BizReadQuerySpec spec)",
    returns: "List<Map<String, Object>>",
    desc: "按 spec 取数。spec 为 com.open.loom.core.query.BizReadQuerySpec，用 new 创建后 setFilters / setOrders / setOffset / setLimit；spec 传 null 表示无条件下按 id 倒序取最多 10000 行。只有需要自定义偏移量或取数上限时才使用，一般优先 read.page。limit 超过 10000 会被夹到 10000（静默截断，不报错）。构造写法见下方「spec 参数」。"
  },
  {
    signature: "read.count(String modelCode, BizReadQuerySpec spec)",
    returns: "long",
    desc: "按 spec.filters 统计行数，忽略 offset / limit；spec 传 null 表示统计模型全量行数。聚合脚本常用。"
  }
];

/**
 * read 返回行的列范围与能力边界（编写指南「read 取数 API」页签）
 * <p>read 只做单模型行读取，不提供关联、分组或聚合函数；展示类列由平台后处理回填。</p>
 */
export const READ_RESULT_DOC_LINES: string[] = [
  "read 返回的行是 id + 模型全部字段，只排除内部列 deleted / comp_id / version / sort_no / create_ip / update_ip；已解密、数组字段已还原为 List。模型上标记为隐藏的字段同样能读到。",
  "跨租户隔离与逻辑删除由平台自动处理（按当前租户过滤、排除已删除行）；脚本不需要也不能自己加 comp_id / deleted 条件（都是内部列，写进筛选会报非法字段）。",
  "不含 createByName / updateByName / flowState / flowCurrentNodeNames / flow_title 等展示列，也不含「字段$属性」引用属性列；这些由平台在脚本返回后统一回填。",
  "引用（OBJECT）字段拿到的是存储的 id（Long），不是显示名；需要名称时按 id 再 read 目标模型。",
  "只有单模型行读取：没有 join、group by、sum、avg；多表关联请多次 read 后在脚本内按 Map 汇总（单次最多 10000 行）。",
  "read.page 返回的 rows 是本页行，total 是同一组 filters 命中的总行数，两者口径一致（total 可以大于本页行数）。",
  "read 在列表 / 选择器 / 聚合 / 钩子 / 计算脚本里都可用；钩子与计算脚本同样只能读主模型 + 「可跨模型访问模型编码」里的模型。"
];

/** 分页与总数语义（编写指南「声明与限制」页签） */
export const SCRIPT_PAGING_DOC_LINES: string[] = [
  "脚本收到的 pageNum / pageSize 由查询方案的「分页方式」决定，不是固定取一页。",
  "服务端分页（SERVER）：原样传入请求的 pageNum / pageSize，脚本只返回这一页。平台不会替你截断行数，返回多少行前端就收多少行，所以必须自己按 pageSize 取数（read.page 会自动按传入值取）。",
  "内存分页（MEMORY）：平台强制 pageNum=1、pageSize=maxRows+1，脚本必须返回全部命中行，由平台按请求页码切页；返回行数超过 maxRows 直接失败（610）。maxRows 在查询方案上配置（默认 1000，硬上限 10000）。",
  "内存分页的 maxRows 不要配到接近 10000：pageSize 会被夹到 10000 硬上限，命中行更多时只会拿到 10000 行，且不会触发 610，属于静默截断。",
  "脚本无法读取方案用的是哪种分页方式，正确做法是按传入的 pageNum / pageSize 取数（read.page(modelCode, params) 会自动遵循），不要写死每页行数。",
  "返回 Map 且带数字 total → 总数精确；不返回 total（或返回的是字符串等非数字）→ 服务端分页按 (pageNum-1)*pageSize+行数 估算，并标记为未知总数。内存分页的 total 恒等于返回行数，脚本返回的 total 被忽略。",
  "方案声明「精确总数」能力却未返回 total → 直接失败（609）；该校验只在服务端分页生效，内存分页不受影响。",
  "列表与按标识场景每行必须带 id，缺 id 直接失败（609）；选择器不要求 id。",
  "分页/导出的切页依赖稳定排序：排序键不唯一时，请在 orders 末尾追加 id。"
];

/** 返回结果的投影规则（编写指南「声明与限制」页签） */
export const SCRIPT_RESULT_DOC_LINES: string[] = [
  "列表 / 选择器 / 按标识：只保留「声明返回列 ∩ 模型字段」+ 恒保留 id；声明列为空则保留全部模型可见字段；多余列被丢弃并在试运行告警。",
  "返回行的键必须与字段编码完全一致（大小写敏感），写错不会报错，只会被当成多余列丢弃（试运行会告警）。",
  "声明列写错（不在模型字段中）会被忽略并告警；声明列不参与保存校验，只在运行期生效。",
  "选择器额外允许 label / value 两个非模型列，label 缺失时平台用 value 兜底；value 为空会直接失败。",
  "聚合返回值必须是 Map，且不能包含 rows / data；键即指标名。",
  "返回 List 即行集；返回 null 视为空行集；返回 Map 时优先取 rows，没有 rows 再取 data。",
  "导出复用的是同一个脚本的返回行，但文件表头按模型字段显示名与请求的导出列生成：脚本额外返回的非模型列不会进入导出文件，脚本返回行仍必须带 id。",
  "聚合 / 计算脚本的声明返回列不参与行投影，只在试运行时用于核对返回键（缺失会告警）。"
];

/** 钩子脚本的入参与生效范围（编写指南「声明与限制」页签） */
export const SCRIPT_HOOK_DOC_LINES: string[] = [
  "查询前钩子入参：filters / orders / keyword / pageNum / pageSize / params（另补 modelCode）；filters 已含平台注入条件。",
  "注意查询前钩子的方案参数是嵌套的：脚本 params.get(\"params\") 是一个子 Map，方案参数在它里面（与取数脚本直接平铺不同），读取写法 java.util.Map planParams = (java.util.Map) params.get(\"params\");",
  "查询前钩子只有 filters / orders / keyword / pageNum / pageSize / params 六个返回键生效，其它键（如 total）被忽略；不返回或返回空 Map 表示不修改。",
  "查询前钩子返回的筛选/排序字段必须在「模型字段 + id + flowState + flowCurrentNodeNames」内，算子必须合法，否则失败（609）；pageSize 夹到 1~500，pageNum 最小为 1。",
  "返回 filters / orders 是整体替换（不是追加）；要保留调用方条件，必须先把入参 filters / orders 复制进新列表再追加，否则等于丢弃调用方筛选。",
  "返回 params 与原参数合并（同名覆盖），不是整体替换。",
  "返回 keyword 平台不消费：模型直查不会按 keyword 过滤，后钩子入参里也没有 params，所以返回 keyword 不会改变查询结果。需要按关键字过滤请直接写进 filters。",
  "查询后钩子入参：rows（已解密、人名/引用已回填、字段已裁剪）、total、modelCode；返回 {rows} 整体替换结果，不返回 rows 或返回 null 表示不改动，返回空数组表示空页。",
  "导出方案用钩子方式时：查询前钩子只执行一次且不传 pageNum / pageSize（导出不分页）；查询后钩子按批调用，每批入参只有当前批的 rows（不含 total），返回的 rows 替换当前批，不是整份导出结果。",
  "导出场景没有 total 语义，后钩子过滤行不会出现列表场景的「总数与行数不符」；但导出文件仍按导出勾选列投影，非模型列不会进入文件。",
  "查询后钩子修改 total 无效（仍用模型直查总数）；返回行还会再投影一次，只保留 id + 模型可见字段 + createByName/updateByName/flowState/flowCurrentNodeNames/flow_title + 「可见字段$任意后缀」形式的键；不在这几类里的新列一律丢弃。",
  "后钩子过滤掉部分行后 total 不会跟着变小，前端会出现「总数与行数不符」「翻到末页是空页」；要过滤行请优先改用前钩子写进 filters，让总数与行数一致。",
  "两个钩子都没配置的方案直接失败；钩子执行异常直接报错，不会回落模型直查。",
  "钩子不做运行期能力校验，但保存时仍探测代码中的 filters / orders / keyword 标识符（字符串键名也算），用到需勾选对应能力。",
  "钩子脚本同样可以用 read 取数（主模型 + 「可跨模型访问模型编码」里的模型），例如前钩子按当前登录人所在部门补一条筛选。"
];

/** 运行期行为：超时、沙箱、日志、试运行、保存校验（编写指南「声明与限制」页签） */
export const SCRIPT_RUNTIME_DOC_LINES: string[] = [
  "超时单位为秒；脚本记录上的超时优先，留空时依次取 open-loom.script.timeout.query、open-loom.script.timeout，都未配置则用系统内置默认值。",
  "超时、沙箱拒绝、脚本异常统一失败（609），不会自动回落到模型直查。",
  "沙箱禁用：java.sql / javax.sql / java.io / java.nio.file / java.nio.channels / java.net / javax.naming / javax.net、java.lang.reflect / java.lang.ref、MethodHandles、java.lang.Runtime / ProcessBuilder / Thread / ClassLoader / Module / StackWalker、System.exit 等危险方法，以及 java.util.concurrent / Timer / ServiceLoader / 日志实现 / zip / jar / prefs；parallelStream 与 Arrays.parallelSort 也被禁止（绕过超时检查点）。",
  "类访问不设白名单：除上面禁用的包/类，其它类都能引用，常用的是 java.lang / java.util（可含 stream，但不能 parallelStream）/ java.math / java.time / java.text；但只有 read 门面属于取数契约，其它平台内部类即使能引用也不保证兼容，请勿依赖。",
  "脚本在请求线程内同步执行，可用 com.open.loom.core.utils.AuthUtils.getLoginId() 取当前登录人 ID（Long，无登录态时为 null），常用于「只看自己的数据」：把返回的 id 作为 filters 的 value。",
  "log 输出进应用日志，试运行界面不展示脚本日志。",
  "试运行：不套用方案参数默认值、不做能力校验、不应用平台注入条件；pageNum 默认 1、pageSize 默认 20（上限 500），只影响注入的 params，不裁剪脚本实际返回行数。",
  "试运行统一按列表口径校验返回行必须带 id（选择器脚本在试运行里也会被要求带 id）；结果只展示前 20 行用于核对，聚合脚本单独展示返回 Map。",
  "脚本按方法体书写，必须用 return 交出结果；保存时做编译校验、能力探测校验与同级名称唯一校验，发布只重新编译。",
  "脚本必须发布后才能被查询方案 / 钩子 / 计算字段使用；已发布脚本改动后状态显示「有未发布改动」，运行期仍用上次发布的版本，需要再次发布才生效（试运行测的永远是编辑器里的最新内容）。",
  "代码里可以写 import 语句（平台会提取到类头，同样受沙箱禁用规则约束），也可以直接写全限定名，如 new java.util.LinkedHashMap()。",
  "保存时脚本还没有绑定数据模型，字段名写错不会被保存拦截：请先试运行一次确认字段、算子、返回列都正确，再挂到查询方案上。"
];

/** 错误码说明（编写指南「声明与限制」页签） */
export const SCRIPT_ERROR_DOC: { code: string; desc: string }[] = [
  {
    code: "609",
    desc: "查询被拒绝：能力未声明、跨模型越权、脚本类型与场景不匹配、返回行缺 id、选择器返回行缺 value、服务端分页下声明精确总数却未返回 total、钩子字段/算子非法、执行超时或沙箱拒绝等。"
  },
  {
    code: "610",
    desc: "行数超限：内存分页返回超过 maxRows，或导出行数超过上限；平台直接失败，不截断。"
  },
  {
    code: "611",
    desc: "计算值与试算结果不一致且未确认；用户确认后按最新值提交。"
  }
];

/** 脚本上下文变量说明（编写指南「快速上手」页签） */
export const SCRIPT_CONTEXT_DOC: { name: string; type: string; desc: string }[] = [
  {
    name: "params",
    type: "Map<String, Object>",
    desc: "查询上下文：modelCode、pageNum、pageSize、filters、orders，以及方案声明的查询参数（按参数名平铺，缺省值按声明类型转换：NUMBER → Long/Double、BOOLEAN → Boolean、其余为字符串）。modelCode / filters / orders / pageNum / pageSize 由平台固定注入（方案参数不要用这五个名字，会被覆盖）；filters 已含平台注入条件。选择器场景另有 keyword（平台保证非空），按标识场景另有 ids（已去重，≤10000），导出请求带关键字时另有 keyword。"
  },
  {
    name: "read",
    type: "com.open.loom.core.query.BizReadFacade",
    desc: "唯一取数入口，只读、无写方法、无关联查询；只能读主模型，以及脚本「可跨模型访问模型编码」中声明的模型。列表 / 选择器 / 聚合 / 钩子 / 计算脚本都可用。"
  },
  {
    name: "log",
    type: "org.slf4j.Logger",
    desc: "脚本日志器，可用 log.info / log.warn / log.error 输出运行信息。"
  }
];

/** 试运行输入项说明（编辑器试运行面板） */
export const DEBUG_FIELD_TIPS = {
  modelId: "试运行使用的数据模型，决定主模型编码、字段白名单与可见列；默认为设计页当前选中的模型，也可直接搜索选择（外部只读模型不在此列）。",
  pageNum: "模拟请求第几页，会覆盖脚本 params.pageNum（默认 1）。",
  pageSize: "模拟每页行数，会覆盖脚本 params.pageSize（默认 20，上限 500）。",
  paramsText:
    'JSON 对象，键即脚本里 params 的自定义入参；modelCode / pageNum / pageSize 由平台自动注入，无需在此填写。例：{"keyword":"A"}。',
  calcParamsText:
    '计算脚本没有查询分页概念：请在这里填写业务行字段值 + recordId，键为字段编码。例：{"amount":100,"recordId":1}。'
};

/** 帮助弹窗中的可复制代码示例（键=示例标题） */
export const SCRIPT_HELP_EXAMPLES: { title: string; code: string }[] = [
  {
    title: "分页取数（默认筛选与排序直接生效）",
    code: `String modelCode = (String) params.get("modelCode");
return read.page(modelCode, params);`
  },
  {
    title: "分页取数并追加固定筛选条件（保留调用方筛选）",
    code: `String modelCode = (String) params.get("modelCode");
var query = new java.util.LinkedHashMap(params);
var filters = new java.util.ArrayList();
// 关键：先把调用方下发的原 filters 全部加进来，否则 put("filters") 是整体替换、会丢掉调用方筛选
var src = params.get("filters");
if (src instanceof java.util.List) {
    filters.addAll((java.util.List) src);
}
var filter = new java.util.LinkedHashMap();
filter.put("field", "status");
filter.put("op", "eq");
filter.put("value", "1");
filters.add(filter);
query.put("filters", filters);
return read.page(modelCode, query);`
  },
  {
    title: "按当前登录人过滤（只看自己的数据）",
    code: `// 脚本在请求线程内同步执行，AuthUtils 能取到当前登录人；无登录态（如后台任务）时为 null
Long loginId = com.open.loom.core.utils.AuthUtils.getLoginId();
if (loginId == null) {
    return new java.util.ArrayList();   // 无登录态直接返回空集，避免退化成全量
}
String modelCode = (String) params.get("modelCode");
var query = new java.util.LinkedHashMap(params);
var filters = new java.util.ArrayList();
var src = params.get("filters");
if (src instanceof java.util.List) {
    filters.addAll((java.util.List) src);
}
var ownerFilter = new java.util.LinkedHashMap();
ownerFilter.put("field", "create_by");   // 换成实际的归属人字段编码
ownerFilter.put("op", "eq");
ownerFilter.put("value", loginId);
filters.add(ownerFilter);
query.put("filters", filters);
return read.page(modelCode, query);`
  },
  {
    title: "按主键读单行（不存在返回 null）",
    code: `String modelCode = (String) params.get("modelCode");
Long id = 123456789L;
return read.row(modelCode, id);`
  },
  {
    title: "聚合：统计行数",
    code: `String modelCode = (String) params.get("modelCode");
var result = new java.util.LinkedHashMap();
result.put("count", read.count(modelCode, null));
return result;`
  },
  {
    title: "选择器：追加关键字模糊筛选（平台保证 keyword 非空）",
    code: `String modelCode = (String) params.get("modelCode");
String keyword = (String) params.get("keyword");
var query = new java.util.LinkedHashMap(params);
var filters = new java.util.ArrayList();
var src = params.get("filters");
if (src instanceof java.util.List) {
    filters.addAll((java.util.List) src);
}
var filter = new java.util.LinkedHashMap();
filter.put("field", "name");
filter.put("op", "like");
filter.put("value", keyword);   // like 自带包含匹配，不用拼 %
filters.add(filter);
query.put("filters", filters);
return read.page(modelCode, query);`
  },
  {
    title: "计算脚本：按字段编码取业务行字段值",
    code: `// 字段编码在数据模型「字段编码」列查看（如 amount、count），不是字段名称
// params 里另有 recordId（当前行主键）与 modelCode（当前模型编码）
// 值可能是表单传来的字符串（如 "100"），平台会按目标字段类型转换
var amount = params.get("amount");
var result = new java.util.LinkedHashMap();
result.put("total", amount);
return result;`
  },
  {
    title: "分页：等值 / 模糊 / 区间 / 多值筛选 + 自定义排序",
    code: `String modelCode = (String) params.get("modelCode");
var query = new java.util.LinkedHashMap(params);
var filters = new java.util.ArrayList();

// 保留调用方下发的筛选（不加这段就等于整体替换、丢掉调用方条件）
var src = params.get("filters");
if (src instanceof java.util.List) {
    filters.addAll((java.util.List) src);
}

var status = new java.util.LinkedHashMap();
status.put("field", "status");
status.put("op", "eq");
status.put("value", "1");
filters.add(status);

var name = new java.util.LinkedHashMap();
name.put("field", "name");
name.put("op", "like");
name.put("value", "张");
filters.add(name);

var range = new java.util.LinkedHashMap();
range.put("field", "create_time");
range.put("op", "between");
range.put("value", "2026-01-01 00:00:00");
range.put("value2", "2026-12-31 23:59:59");
filters.add(range);

var idInFilter = new java.util.LinkedHashMap();
idInFilter.put("field", "id");
idInFilter.put("op", "in");
idInFilter.put("value", java.util.List.of(1L, 2L, 3L));
filters.add(idInFilter);
query.put("filters", filters);

var orders = new java.util.ArrayList();
var order = new java.util.LinkedHashMap();
order.put("field", "create_time");
order.put("dir", "desc");
orders.add(order);
// 排序键不唯一时追加 id，保证切页不重复、不丢行
var idOrder = new java.util.LinkedHashMap();
idOrder.put("field", "id");
idOrder.put("dir", "desc");
orders.add(idOrder);
query.put("orders", orders);
return read.page(modelCode, query);`
  },
  {
    title: "分页：跨模型读取后作为筛选条件（需声明模型编码）",
    code: `// "sys_dept" 必须写进「可跨模型访问模型编码」，否则运行时拒绝访问
String modelCode = (String) params.get("modelCode");
var dept = read.row("sys_dept", 1L);
if (dept == null) {
    return read.page(modelCode, params);
}
var query = new java.util.LinkedHashMap(params);
var filters = new java.util.ArrayList();
// 先保留调用方筛选，再追加跨模型条件
var src = params.get("filters");
if (src instanceof java.util.List) {
    filters.addAll((java.util.List) src);
}
var deptFilter = new java.util.LinkedHashMap();
deptFilter.put("field", "dept_id");
deptFilter.put("op", "eq");
deptFilter.put("value", dept.get("id"));
filters.add(deptFilter);
query.put("filters", filters);
return read.page(modelCode, query);`
  },
  {
    title: "按标识批量：按入参顺序返回并跳过缺失记录",
    code: `String modelCode = (String) params.get("modelCode");
java.util.List<Long> ids = (java.util.List<Long>) params.get("ids");
java.util.List<java.util.Map<String, Object>> rows = read.rows(modelCode, ids);

var byId = new java.util.HashMap();
for (Object item : rows) {
    java.util.Map row = (java.util.Map) item;
    byId.put(row.get("id"), row);
}
var ordered = new java.util.ArrayList();
for (Long id : ids) {
    Object row = byId.get(id);
    if (row != null) {
        ordered.add(row);
    }
}
return ordered;`
  },
  {
    title: "聚合：带条件统计行数 + 本地求和",
    code: `String modelCode = (String) params.get("modelCode");

// 带条件统计：规格里的 filters 是 BizDataFilter 列表，op 是枚举
var spec = new com.open.loom.core.query.BizReadQuerySpec();
var f = new com.open.loom.core.domain.bizData.BizDataFilter();
f.setField("status");
f.setOp(com.open.loom.core.domain.bizData.BizDataFilterOp.eq);
f.setValue("1");
spec.setFilters(java.util.List.of(f));
long count = read.count(modelCode, spec);

// read 没有 sum：先取数再本地汇总；limit 受全局硬上限 10000 约束，命中行更多会被静默截断、和会不准
// 命中行可能超过 10000 时，只能用 filters 缩小范围（不能边分页边累加，那样会重复计算）
var sumSpec = new com.open.loom.core.query.BizReadQuerySpec();
sumSpec.setLimit(10000);
var rows = read.query(modelCode, sumSpec);
var sum = java.math.BigDecimal.ZERO;
for (Object item : rows) {
    java.util.Map row = (java.util.Map) item;
    Object amount = row.get("amount");
    if (amount instanceof Number) {
        sum = sum.add(new java.math.BigDecimal(amount.toString()));
    }
}

var result = new java.util.LinkedHashMap();
result.put("count", count);
result.put("amountSum", sum);
return result;`
  },
  {
    title: "查询前钩子：保留原筛选并追加强制条件",
    code: `// 入参：filters / orders / keyword / pageNum / pageSize / params
// 只返回要覆盖的键，未返回的键保持原值；pageSize 会被夹到 1..500
var filters = new java.util.ArrayList();
var src = params.get("filters");
if (src instanceof java.util.List) {
    filters.addAll((java.util.List) src);
}
var statusFilter = new java.util.LinkedHashMap();
statusFilter.put("field", "status");
statusFilter.put("op", "eq");
statusFilter.put("value", "1");
filters.add(statusFilter);

var orders = new java.util.ArrayList();
var order = new java.util.LinkedHashMap();
order.put("field", "create_time");
order.put("dir", "desc");
orders.add(order);

var result = new java.util.LinkedHashMap();
result.put("filters", filters);
result.put("orders", orders);
result.put("pageSize", 100);
return result;`
  },
  {
    title: "查询后钩子：过滤行并改写字段值（注意总数不会跟着变）",
    code: `// 入参 rows 已做解密、人名/引用回填与字段裁剪；返回前平台仍按模型可见字段投影
// 导出场景（导出方案的钩子方式）按批调用：每批只有当前批 rows、没有 total，过滤行不会引起总数不符
// 注意：列表场景过滤掉行后 total 仍是模型直查总数，前端会出现「总数与行数不符」「末页空页」；
//       需要真正按条件过滤请优先用查询前钩子把条件写进 filters
java.util.List src = (java.util.List) params.get("rows");
var rows = new java.util.ArrayList();
for (Object item : src) {
    java.util.Map srcRow = (java.util.Map) item;
    if (!"1".equals(String.valueOf(srcRow.get("status")))) {
        continue;
    }
    var row = new java.util.LinkedHashMap(srcRow);
    // 键必须是模型字段编码，否则会被投影丢弃
    row.put("name", "【" + String.valueOf(row.get("name")) + "】");
    rows.add(row);
}
var result = new java.util.LinkedHashMap();
result.put("rows", rows);
return result;`
  },
  {
    title: "计算：空值安全的金额计算 + 跨模型读取",
    code: `// params 平铺当前业务行字段值（键=字段编码），另有 recordId / modelCode
// 值可能来自表单（字符串原值），统一按文本转 BigDecimal；空值按 0
var amount = params.get("amount");
var count = params.get("count");

var total = java.math.BigDecimal.ZERO;
if (amount != null && !String.valueOf(amount).isBlank()) {
    total = total.add(new java.math.BigDecimal(String.valueOf(amount)));
}
if (count != null && !String.valueOf(count).isBlank()) {
    total = total.multiply(new java.math.BigDecimal(String.valueOf(count)));
}

// 跨模型读取：编码需加入「可跨模型访问模型编码」
// Long recordId = Long.valueOf(String.valueOf(params.get("recordId")));
// var order = read.row("sys_order", recordId);

var result = new java.util.LinkedHashMap();
result.put("total", total);
return result;`
  }
];

/** 版本编译状态展示（后端枚举值未在契约中固定，按常见成功/失败取值兼容） */
export const compileStatusMeta = (status?: string): { label: string; type: "success" | "danger" | "info" } => {
  const value = (status ?? "").toUpperCase();
  if (["PASS", "SUCCESS", "OK", "1", "TRUE"].includes(value)) return { label: "编译通过", type: "success" };
  if (["FAIL", "FAILED", "ERROR", "0", "FALSE"].includes(value)) return { label: "编译失败", type: "danger" };
  return { label: status || "未校验", type: "info" };
};

/** 按脚本类型生成新建模板：脚本按方法体书写，必须用 return 交出查询结果
 *  模板 = 可直接运行的主线 + 注释中的进阶真实代码；注释不参与能力探测，取消注释后需勾选对应能力 */
export const buildScriptTemplate = (scene: BizQueryScriptScene): string => {
  switch (scene) {
    case "QUERY_PAGE":
      return `// 分页查询脚本：按查询方案取数据，方法体直接 return 结果
// 上下文：params = modelCode / pageNum / pageSize / filters / orders / 方案参数
//         read    = 只读门面（read.page 返回 {rows, total}）
//         log     = 日志器
// 返回：Map{rows, total} 或 List<Map>；每行必须带 id；返回 total 即视为精确总数（不返回则按估算）
// 分页：方案=服务端分页时拿到请求的 pageNum/pageSize，只返回这一页；平台不会替你截断行数，返回多少行前端就收多少行
//       方案=内存分页时拿到 pageNum=1、pageSize=maxRows+1，要求返回全部命中行，超 maxRows 直接失败（610）
// 排序：切页依赖稳定排序，排序键不唯一（如 create_time 重复）时必须把 id 追加为最后一个排序键，否则可能重复或漏行
// 结果列：平台只保留「声明返回列 ∩ 模型字段」+ id，多余列会被丢弃
String modelCode = (String) params.get("modelCode");

// 当前生效：方案下发的分页、筛选、排序原样透传（先跑通，再按需改写）
return read.page(modelCode, params);

/* ===== 进阶用法：需要时先删除上面那行 return，再取消整段注释 =====
// 代码里用到 filters / orders 就必须在右侧「能力勾选」里勾选「过滤」/「排序」，否则保存或运行会被拒绝

// 1) 复制上下文并追加固定筛选（不是改原始 params）
var query = new java.util.LinkedHashMap(params);
var filters = new java.util.ArrayList();
// 必须先把调用方下发的原 filters 全部加进来，否则 put("filters") 等于整体替换、丢弃调用方筛选
var srcFilters = params.get("filters");
if (srcFilters instanceof java.util.List) {
    filters.addAll((java.util.List) srcFilters);
}

// 等值：status = '1'（field 写数据模型「字段编码」列，不是字段名称；op 不写默认 eq）
var statusFilter = new java.util.LinkedHashMap();
statusFilter.put("field", "status");
statusFilter.put("op", "eq");
statusFilter.put("value", "1");
filters.add(statusFilter);

// 方案里声明的查询参数按参数名平铺在 params 中，可直接参与筛选
String bizType = (String) params.get("bizType");
if (bizType != null && !bizType.isEmpty()) {
    var bizTypeFilter = new java.util.LinkedHashMap();
    bizTypeFilter.put("field", "biz_type");
    bizTypeFilter.put("op", "eq");
    bizTypeFilter.put("value", bizType);
    filters.add(bizTypeFilter);
}

// 模糊：name like '关键字'（like 自带包含匹配，不用自己加 %；写了 %关键字% 也可以）
var likeFilter = new java.util.LinkedHashMap();
likeFilter.put("field", "name");
likeFilter.put("op", "like");
likeFilter.put("value", "关键字");
filters.add(likeFilter);

// 区间：create_time between 起止（value=起点，value2=终点）
var rangeFilter = new java.util.LinkedHashMap();
rangeFilter.put("field", "create_time");
rangeFilter.put("op", "between");
rangeFilter.put("value", "2026-01-01 00:00:00");
rangeFilter.put("value2", "2026-12-31 23:59:59");
filters.add(rangeFilter);

// 多值：id in (...)（value 必须是集合；notIn 写法相同。fset=逗号串列命中，jset=JSON 数组命中）
var inFilter = new java.util.LinkedHashMap();
inFilter.put("field", "id");
inFilter.put("op", "in");
inFilter.put("value", java.util.List.of(1L, 2L, 3L));
filters.add(inFilter);

// 其它算子：ne / gt / ge / lt / le / isNull（不填 value）/ isNotNull
query.put("filters", filters);

// 2) 覆盖排序：orders 每项 {field, dir}，dir 取 asc 或 desc
//    整体覆盖调用方排序；末尾追加 id 保证切页稳定（排序键不唯一时否则会重复/漏行）
var orders = new java.util.ArrayList();
var order = new java.util.LinkedHashMap();
order.put("field", "create_time");
order.put("dir", "desc");
orders.add(order);
var idOrder = new java.util.LinkedHashMap();
idOrder.put("field", "id");
idOrder.put("dir", "desc");
orders.add(idOrder);
query.put("orders", orders);

// 3) 分页参数一般不要改写：服务端分页时平台已按请求页码/每页行数注入，改写会让返回页与请求页错位；
//    内存分页时平台注入 pageNum=1、pageSize=maxRows+1，改写会少返回行，导致平台切页缺数据。
//    确实需要自定义窗口时用下一步的 read.query + setOffset/setLimit。

// 4) 自定义取数窗口：read.query 适合非标准偏移/取数上限，返回 List<Map>
// var spec = new com.open.loom.core.query.BizReadQuerySpec();
// spec.setOffset(0);
// spec.setLimit(200);
// var list = read.query(modelCode, spec);

return read.page(modelCode, query);

// 5) 跨模型取数：模型编码必须写进右侧「可跨模型访问模型编码」，否则运行时拒绝
// var deptRows = read.rows("sys_dept", java.util.List.of(1L, 2L));
// var firstDept = read.row("sys_dept", 1L);
// log.info("命中 {} 行", deptRows.size());
===== */
`;
    case "EXPORT":
      return `// 导出脚本：不分页，一次返回最终要导出的全部数据行，由平台按导出列投影后逐批写入文件
// 上下文：params = modelCode / filters / orders / 方案参数（没有 pageNum / pageSize；请求带关键字时另有 keyword）
// 返回：List<Map> 或 {rows: List<Map>}；平台不会再翻页或第二次调用，返回什么就导出什么
// 数据量：平台只做行数上限计数拦截（超过直接失败 610，不截断）；返回的数据常驻内存，必须自己控制量
String modelCode = (String) params.get("modelCode");

// 导出不分页：显式给一个一次性取数窗口（read 单次最多 10000 行）；命中更多时只能用 filters 缩小范围
var query = new java.util.LinkedHashMap(params);
query.put("pageNum", 1);
query.put("pageSize", 10000);
var page = read.page(modelCode, query);
return page.get("rows");

/* ===== 进阶用法：需要时先删除上面 return 那行，再取消整段注释 =====
// 用到 filters / orders 必须在右侧「能力勾选」里勾选「过滤」/「排序」，否则运行会被拒绝

// 1) 复制上下文并追加固定筛选（必须先保留调用方筛选，否则 put("filters") 是整体替换）
var query2 = new java.util.LinkedHashMap(params);
query2.put("pageNum", 1);
query2.put("pageSize", 10000);
var filters = new java.util.ArrayList();
var srcFilters = params.get("filters");
if (srcFilters instanceof java.util.List) {
    filters.addAll((java.util.List) srcFilters);
}
var statusFilter = new java.util.LinkedHashMap();
statusFilter.put("field", "status");
statusFilter.put("op", "eq");
statusFilter.put("value", "1");
filters.add(statusFilter);
query2.put("filters", filters);

// 2) 固定排序：排序键不唯一时追加 id，保证导出结果稳定
var orders = new java.util.ArrayList();
var order = new java.util.LinkedHashMap();
order.put("field", "create_time");
order.put("dir", "desc");
orders.add(order);
var idOrder = new java.util.LinkedHashMap();
idOrder.put("field", "id");
idOrder.put("dir", "desc");
orders.add(idOrder);
query2.put("orders", orders);

// 3) 分页读取后合并：命中行超过单次取数窗口时的通用做法（注意累计总量，避免 OOM）
var merged = new java.util.ArrayList();
int pageNo = 1;
while (true) {
    query2.put("pageNum", pageNo);
    query2.put("pageSize", 2000);
    var part = read.page(modelCode, query2);
    java.util.List rows = (java.util.List) part.get("rows");
    merged.addAll(rows);
    if (rows.size() < 2000) {
        break;
    }
    pageNo++;
}
return merged;
===== */
`;
    case "LOOKUP":
      return `// 选择器脚本：必须支持关键字搜索与分页；返回行必须有 value，label 缺失时平台用 value 兜底
// 上下文：params = modelCode / pageNum / pageSize / filters / orders / keyword
// 关键字为空时平台直接返回空集、不会执行本脚本
// 分页：平台不截断脚本返回的行数，必须自己按 pageNum/pageSize 取数（下面是 read.page，已自动按传入值取）
// 注意：本模板用到 filters / orders，需勾选「过滤」「排序」；「关键字搜索」是选择器必勾能力
String modelCode = (String) params.get("modelCode");
String keyword = (String) params.get("keyword");

// 合并方案下发的筛选 + 关键字模糊筛选
var query = new java.util.LinkedHashMap(params);
var filters = new java.util.ArrayList();
var src = params.get("filters");
if (src instanceof java.util.List) {
    filters.addAll((java.util.List) src);
}
if (keyword != null && !keyword.isBlank()) {
    var keywordFilter = new java.util.LinkedHashMap();
    keywordFilter.put("field", "name");   // 换成要参与搜索的字段编码
    keywordFilter.put("op", "like");
    keywordFilter.put("value", keyword.trim());   // like 自带包含匹配，不用拼 %
    filters.add(keywordFilter);
}
query.put("filters", filters);

// 排序：这里会整体覆盖调用方 orders；不需要固定排序时请保留 params 里的原值
// 多页选择器同样需要稳定排序：排序键不唯一时（如按 name 排）请再追加一条 id 排序
var orders = new java.util.ArrayList();
var order = new java.util.LinkedHashMap();
order.put("field", "name");
order.put("dir", "asc");
orders.add(order);
query.put("orders", orders);

var page = read.page(modelCode, query);

// 选项行：value=选项值（必填），label=展示文本（缺失时平台用 value 兜底）
var options = new java.util.ArrayList();
java.util.List rows = (java.util.List) page.get("rows");
for (Object item : rows) {
    java.util.Map row = (java.util.Map) item;
    var option = new java.util.LinkedHashMap();
    option.put("value", row.get("id"));
    option.put("label", row.get("name"));
    options.add(option);
}
var result = new java.util.LinkedHashMap();
result.put("rows", options);
result.put("total", page.get("total"));
return result;`;
    case "QUERY_BY_IDS":
      return `// 按标识批量脚本：params.ids 为主键集合（List<Long>，已去重，单次最多 10000 个）
// 返回：List<Map> 或 {rows: List<Map>}；每行必须带 id（缺 id 直接失败），总数恒等于返回行数
String modelCode = (String) params.get("modelCode");
java.util.List<Long> ids = (java.util.List<Long>) params.get("ids");

// 批量读取：自动去重，单次最多 10000 条，内部按 500 条分片
java.util.List<java.util.Map<String, Object>> rows = read.rows(modelCode, ids);

// 按入参顺序返回（read.rows 不保证顺序）；缺失的记录会被跳过
var byId = new java.util.HashMap();
for (Object item : rows) {
    java.util.Map row = (java.util.Map) item;
    byId.put(row.get("id"), row);
}
var ordered = new java.util.ArrayList();
for (Long id : ids) {
    Object row = byId.get(id);
    if (row != null) {
        ordered.add(row);
    }
}
return ordered;`;
    case "AGGREGATE":
      return `// 聚合脚本：返回 Map（键=指标名，值=标量），不能包含 rows / data
// 上下文：params = modelCode / filters / 方案参数
// 能力边界：read 没有 sum / avg / group by / join；求和需取数后本地汇总，单次最多 10000 行
//           命中行超过 10000 时无法在本脚本内完整汇总（不能边分页边累加，会重复计算），只能用 filters 缩小范围
// params.filters 是 Map 列表，要用于 read.count 需自己转成 BizDataFilter（见下方进阶段）
String modelCode = (String) params.get("modelCode");

// 1) 全量行数：规格传 null 表示不带条件
long total = read.count(modelCode, null);

// 2) 带条件统计：规格里的 filters 是 BizDataFilter 列表，op 用枚举
var spec = new com.open.loom.core.query.BizReadQuerySpec();
var statusFilter = new com.open.loom.core.domain.bizData.BizDataFilter();
statusFilter.setField("status");
statusFilter.setOp(com.open.loom.core.domain.bizData.BizDataFilterOp.eq);
statusFilter.setValue("1");
spec.setFilters(java.util.List.of(statusFilter));
long enabledCount = read.count(modelCode, spec);

// 3) 求和/平均等：门面没有 sum，先取数再本地汇总（limit 受全局硬上限约束，超 10000 会被静默截断，和会不准）
var sumSpec = new com.open.loom.core.query.BizReadQuerySpec();
sumSpec.setLimit(10000);
var rows = read.query(modelCode, sumSpec);
var amountSum = java.math.BigDecimal.ZERO;
for (Object item : rows) {
    java.util.Map row = (java.util.Map) item;
    Object amount = row.get("amount");   // 换成要汇总的字段编码
    if (amount instanceof Number) {
        amountSum = amountSum.add(new java.math.BigDecimal(amount.toString()));
    }
}

var result = new java.util.LinkedHashMap();
result.put("total", total);
result.put("enabledCount", enabledCount);
result.put("amountSum", amountSum);
return result;

/* ===== 进阶：把方案下发的 filters（Map 列表）转成带条件的统计规格 =====
// 用法：先删除上方从「// 2) 带条件统计」到「return result;」的整段，再取消本段注释（避免变量重名）
var spec = new com.open.loom.core.query.BizReadQuerySpec();
var converted = new java.util.ArrayList();
for (Object item : (java.util.List) params.get("filters")) {
    java.util.Map m = (java.util.Map) item;
    var bf = new com.open.loom.core.domain.bizData.BizDataFilter();
    bf.setField(String.valueOf(m.get("field")));
    Object op = m.get("op");
    bf.setOp(op == null ? com.open.loom.core.domain.bizData.BizDataFilterOp.eq
            : com.open.loom.core.domain.bizData.BizDataFilterOp.valueOf(String.valueOf(op)));
    bf.setValue(m.get("value"));
    bf.setValue2(m.get("value2"));
    converted.add(bf);
}
spec.setFilters(converted);
long matched = read.count(modelCode, spec);
var result = new java.util.LinkedHashMap();
result.put("matched", matched);
return result;
===== */`;
    case "HOOK_BEFORE":
      return `// 查询前钩子：读取入参，返回需要覆盖的键；未返回的键保持原值
// 入参：filters / orders / keyword / pageNum / pageSize / params（另补 modelCode）
// 导出场景（导出方案的钩子方式）：只执行一次，入参没有 pageNum / pageSize（导出不分页）
// 注意：方案参数是嵌套子 Map，读法 java.util.Map planParams = (java.util.Map) params.get("params");
// 可返回（仅这六个键生效，其它如 total 被忽略）：filters / orders / keyword / pageNum / pageSize / params
// 返回的筛选/排序字段必须在「模型字段 + id + flowState + flowCurrentNodeNames」内，算子必须合法，否则直接失败
// pageSize 会夹到 1..500；注意：本模板使用 filters / orders，需勾选「过滤」「排序」能力
var filters = new java.util.ArrayList();

// 保留调用方下发的筛选
var src = params.get("filters");
if (src instanceof java.util.List) {
    filters.addAll((java.util.List) src);
}

// 追加强制条件：只查启用数据
var statusFilter = new java.util.LinkedHashMap();
statusFilter.put("field", "status");
statusFilter.put("op", "eq");
statusFilter.put("value", "1");
filters.add(statusFilter);

// 覆盖排序
var orders = new java.util.ArrayList();
var order = new java.util.LinkedHashMap();
order.put("field", "create_time");
order.put("dir", "desc");
orders.add(order);

// 只返回要覆盖的键
var result = new java.util.LinkedHashMap();
result.put("filters", filters);
result.put("orders", orders);
result.put("pageSize", 100);
return result;`;
    case "HOOK_AFTER":
      return `// 查询后钩子：入参 rows 为平台取数结果（已解密、人名/引用回填、字段可见性裁剪），total 为总数
// 导出场景（导出方案的钩子方式）：按批调用，每批入参只有当前批 rows（不含 total），返回 rows 替换当前批
// 返回 Map：rows 为加工后的行集合（List<Map>，整体替换）；不返回 rows 或返回 null 表示不改变结果，空数组表示空页
// 修改 total 无效（结果仍用模型直查总数）：过滤掉行后前端总数不会跟着变小，会出现「总数与行数不符」「末页空页」
// 返回前平台还会再投影一次：只保留 id + 模型可见字段 + 五个展示列（createByName/updateByName/flowState/flowCurrentNodeNames/flow_title）
//   + 「可见字段$任意后缀」形式的键；不在这几类里的新列一律丢弃；要按条件过滤行，优先改用查询前钩子把条件写进 filters
java.util.List src = (java.util.List) params.get("rows");
var rows = new java.util.ArrayList();
for (Object item : src) {
    java.util.Map srcRow = (java.util.Map) item;
    // 过滤行：只保留启用数据
    if (!"1".equals(String.valueOf(srcRow.get("status")))) {
        continue;
    }
    var row = new java.util.LinkedHashMap(srcRow);
    // 改写已有字段值（键必须是模型字段编码）
    row.put("name", "【" + String.valueOf(row.get("name")) + "】");
    rows.add(row);
}

var result = new java.util.LinkedHashMap();
result.put("rows", rows);
return result;`;
    case "CALC":
      return `// 字段计算脚本：params 平铺当前业务行字段值（键=字段编码），另有 recordId / modelCode
// 返回 Map：键=要写回的字段编码，值=计算结果；未返回的字段本轮不更新
// 字段编码见数据模型「字段编码」列，不是字段名称；引用字段是 id，试算时值可能来自表单（字符串原值）
// 结果按目标字段类型转换（数值/布尔/日期时间），数值文本如 "100" 也能转换，非法数值报错；提交值与试算不一致时平台会要求确认（611）
var amount = params.get("amount");
var count = params.get("count");

// 空值安全：值可能是 Number 也可能是字符串，统一按文本转 BigDecimal（空值按 0）
var total = java.math.BigDecimal.ZERO;
if (amount != null && !String.valueOf(amount).isBlank()) {
    total = total.add(new java.math.BigDecimal(String.valueOf(amount)));
}
if (count != null && !String.valueOf(count).isBlank()) {
    total = total.multiply(new java.math.BigDecimal(String.valueOf(count)));   // 示例：金额 × 数量
}

// 跨模型读取：编码需加入「可跨模型访问模型编码」，否则运行时拒绝
// Long recordId = Long.valueOf(String.valueOf(params.get("recordId")));
// var order = read.row("sys_order", recordId);

var result = new java.util.LinkedHashMap();
result.put("total", total);   // total 换成要写回的字段编码
return result;`;
    default:
      return `// 未知脚本类型：请先选择脚本类型再编写内容
return null;`;
  }
};
