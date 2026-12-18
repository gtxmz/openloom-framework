<template>
  <div class="design-model">
    <!-- 左侧：数据模型列表 -->
    <div class="model-list card">
      <div class="list-header">
        <span class="title">数据模型</span>
        <el-button v-if="!viewOnly" type="primary" circle plain @click="openModelDialog">
          <Icon icon="ep:plus" width="20"/>
        </el-button>
      </div>
      <el-scrollbar class="list-scroll">
        <!-- 红点：needSync=true（存在未同步变更）时显示，同步成功后消失 -->
        <el-badge
            v-for="model in modelList"
            :key="model.id"
            is-dot
            type="danger"
            class="model-badge"
            :hidden="syncStateMap[model.id] !== true || model.storageType === 'EXTERNAL'"
        >
          <div
              class="model-item"
              :class="{ active: model.id === initParam.modelId }"
              @click="onSelectModel(model)"
          >
            <el-tag class="model-type" size="small" :type="model.modelType === 'main' ? 'warning' : 'info'">
              {{ model.modelType === "main" ? "主" : "子" }}
            </el-tag>
            <!-- 数据库视图模型：视图 tag 区分来源；手写态（viewConfig 已清空）再加小 tag 提示维护方式 -->
            <el-tag v-if="model.sourceType === 'dbView'" class="model-type" size="small" type="success">DB视图</el-tag>
            <el-tag v-if="model.sourceType === 'dbView' && !model.viewConfig" class="model-type" size="small"
                    type="danger">手写
            </el-tag>
            <!-- 外部只读模型：不建表、不可写，字段按外部列名映射 -->
            <el-tag v-if="model.storageType === 'EXTERNAL'" class="model-type" size="small" type="danger">外部只读</el-tag>
            <span class="model-name">{{ model.name }}</span>
            <span class="model-code">{{ model.code }}</span>
            <span v-if="!viewOnly" class="model-actions">
              <el-button icon="Edit" link type="primary" @click.stop="openEditModel(model)"/>
              <el-button icon="Delete" link type="danger" @click.stop="deleteModel(model)"/>
            </span>
          </div>
        </el-badge>
        <div v-if="!modelList.length" class="list-empty">暂无数据模型</div>
      </el-scrollbar>
    </div>

    <!-- 右侧：模型字段表格 -->
    <div class="field-table">
      <!-- 外部只读模型：不建表、不可写，字段按外部列名映射，建表类入口全部隐藏 -->
      <el-alert
          v-if="isExternalModel"
          class="external-model-tip"
          type="info"
          :closable="false"
          show-icon
          title="外部只读模型：数据来自外部数据源，不建表、不可写；字段须填写外部列名（extColumn）映射源对象列，无需同步表结构。"
      />
      <ProTable
          ref="proTableRef"
          :columns="columns"
          :init-param="initParam"
          :pagination="false"
          :request-api="getModelFieldListRequest"
          :show-search="false"
          :tool-button="['refresh']"
          @row-dblclick="onFieldDblClick"
      >
        <template #tableHeader>
          <el-button v-if="!viewOnly && !isSysTable && !isDbViewModel" type="primary" circle plain
                     :disabled="!initParam.modelId" @click="openFieldDialog()">
            <Icon icon="ep:plus" width="20"/>
          </el-button>
          <el-tooltip v-if="!viewOnly" :enterable="false" effect="dark" placement="top">
            <template #content>
              {{ isExternalModel ? "外部只读模型不支持索引配置" : isDbViewModel ? "数据库视图模型不支持索引配置" : "索引配置" }}
            </template>
            <span class="index-btn">
              <el-button type="primary" circle plain
                         :disabled="!initParam.modelId || isDbViewModel || isExternalModel"
                         @click="openIndexDialog">
                <Icon icon="ep:grid" width="20"/>
              </el-button>
            </span>
          </el-tooltip>
          <el-tooltip :enterable="false" content="引用查询" effect="dark" placement="top">
            <el-button type="info" circle plain :disabled="!initParam.modelId" @click="openRefDialog()">
              <Icon icon="ep:share" width="20"/>
            </el-button>
          </el-tooltip>
          <!-- EP 按钮 loading 态会与默认插槽内容并列渲染，故 loading 时隐藏业务图标只留 spinner -->
          <el-tooltip :enterable="false" effect="dark" placement="top">
            <template #content>
              <span style="display: inline-block; max-width: 260px">
                重建引用索引<br/>引用查询依赖预先解析好的视图引用索引，设计器的组件键名约定变更后需在此重建，否则引用查询会漏报
              </span>
            </template>
            <el-button type="warning" circle plain :loading="rebuildingRefs" @click="rebuildViewRefs">
              <Icon v-if="!rebuildingRefs" icon="ep:refresh" width="20"/>
            </el-button>
          </el-tooltip>
          <!-- 结构差异：只读展示模型定义与数据库实际结构的差异，红点与列表红点同源；外部只读模型不建表，无差异概念 -->
          <el-tooltip v-if="!isExternalModel" :enterable="false" content="结构差异" effect="dark" placement="top">
            <span>
              <el-badge is-dot type="danger" class="diff-badge" :hidden="syncStateMap[initParam.modelId] !== true">
                <el-button type="primary" circle plain :disabled="!initParam.modelId" @click="openDiffDialog">
                  <Icon icon="carbon:compare" width="20"/>
                </el-button>
              </el-badge>
            </span>
          </el-tooltip>
          <!-- 反向同步仅面向可写模型；系统平台表与外部只读模型隐藏该入口（外部模型不建表，无同步概念） -->
          <el-tooltip v-if="!viewOnly && !isSysTable && !isExternalModel" :enterable="false" effect="dark" placement="top">
            <template #content>
              {{ isDbViewModel ? "生成/更新视图" : "同步到数据库" }}
            </template>
            <span>
              <el-badge is-dot type="danger" class="sync-badge" :hidden="syncStateMap[initParam.modelId] !== true">
                <el-button type="success" circle plain :loading="syncing" :disabled="!initParam.modelId"
                           @click="syncModelTable">
                  <Icon v-if="!syncing" icon="ep:upload" width="20"/>
                </el-button>
              </el-badge>
            </span>
          </el-tooltip>
          <!-- 从表结构刷新：系统平台表只读模型字段配置的唯一变更途径（数据库 → 配置），与「同步到数据库」方向互逆 -->
          <el-tooltip v-if="!viewOnly && isSysTable" :enterable="false" content="从表结构刷新" effect="dark"
                      placement="top">
            <span>
              <el-badge is-dot type="danger" class="refresh-badge"
                        :hidden="syncStateMap[initParam.modelId] !== true">
                <el-button type="primary" circle plain :loading="refreshing" :disabled="!initParam.modelId"
                           @click="refreshFromTable">
                  <Icon v-if="!refreshing" icon="ep:download" width="20"/>
                </el-button>
              </el-badge>
            </span>
          </el-tooltip>
        </template>
      </ProTable>
    </div>

    <!-- 字段编辑对话框 -->
    <el-dialog
        v-model="state.dialog.show"
        class="field-edit-dialog"
        :title="state.dialog.title"
        append-to-body
        :width="fieldDialogWidth"
        destroy-on-close
        draggable
        :close-on-click-modal="false"
    >
      <el-form ref="fieldFormRef" :model="state.form" :rules="fieldRules" :disabled="state.dialog.readonly"
               label-width="140px">
        <!-- 数据库视图模型：仅开放字段名称/描述，其余属性由「生成/更新视图」按实际视图列对账维护 -->
        <el-alert
            v-if="state.dialog.dbView"
            class="db-view-tip"
            title="数据库视图模型的字段仅支持修改字段名称与描述（内置字段 ID/OBJECT 互转除外），其余属性由「生成/更新视图」按实际视图列对账维护"
            type="warning"
            :closable="false"
        />
        <el-alert
            v-if="isExternalModel && !state.dialog.dbView"
            class="db-view-tip"
            title="外部只读模型：字段须填写外部列名（extColumn）映射外部源对象列；外部模型不支持计算字段与加密存储，字段值恒只读"
            type="info"
            :closable="false"
        />
        <el-form-item label="字段名称" prop="name">
          <el-input v-model="state.form.name" placeholder="请输入字段名称"/>
        </el-form-item>
        <el-form-item :label="isExternalModel ? '字段标识' : '数据库字段名'" prop="fieldKey">
          <el-input v-model="state.form.fieldKey" :placeholder="isExternalModel ? '请输入字段标识' : '请输入数据库字段名'"
                    :disabled="state.dialog.builtin || state.dialog.dbView"/>
        </el-form-item>
        <el-form-item v-if="isExternalModel" label="外部列名" prop="extColumn">
          <el-input v-model="state.form.extColumn" placeholder="外部源对象中的列名"/>
          <span class="field-tip">必填：读取外部数据源时按该列取值；不建表，无需同步表结构</span>
        </el-form-item>
        <el-form-item prop="type">
          <template #label>
            <span class="icon-container">
              字段类型
              <IconHelp>
                <div v-for="item in fieldTypeMeta" :key="item.value" class="type-tip-line">
                  <b>{{ item.label }}</b
                  >：{{ item.tip }}
                </div>
              </IconHelp>
            </span>
          </template>
          <el-select v-model="state.form.type" placeholder="请选择字段类型" style="width: 100%"
                     :disabled="typeLocked" @change="onFieldTypeChange">
            <el-option v-for="item in editableTypeOptions" :key="item.value" :label="item.label" :value="item.value"/>
          </el-select>
        </el-form-item>
        <el-form-item v-if="state.form.type === 'CODE'" label="数据字典" prop="dictId">
          <el-select v-model="state.form.dictId" placeholder="请选择数据字典" style="width: 100%"
                     :disabled="state.dialog.builtin || state.dialog.dbView">
            <el-option v-for="item in dictList" :key="item.id" :label="item.name" :value="item.id"
                       :disabled="!item.enable"/>
          </el-select>
        </el-form-item>
        <template v-if="state.form.type === 'OBJECT'">
          <el-form-item label="数据模型来源" prop="objectSource">
            <el-select v-model="state.form.objectSource" placeholder="请选择数据模型来源" style="width: 100%"
                       :disabled="typeLocked">
              <el-option label="主表" value="main"/>
              <el-option label="其他模块" value="other_module"/>
            </el-select>
          </el-form-item>
          <template v-if="state.form.objectSource === 'other_module'">
            <el-form-item label="模块" prop="refModuleId">
              <el-select
                  v-model="state.form.refModuleId"
                  filterable
                  placeholder="请选择模块"
                  style="width: 100%"
                  :disabled="typeLocked"
                  @change="onRefModuleChange"
              >
                <el-option v-for="item in moduleList" :key="item.id" :label="item.name" :value="item.id">
                  {{ item.name }}
                  <el-tag v-if="item.system" type="warning" size="small" style="margin-left: 6px">系统</el-tag>
                </el-option>
              </el-select>
            </el-form-item>
            <el-form-item label="业务" prop="refBusinessId">
              <el-select
                  v-model="state.form.refBusinessId"
                  placeholder="请选择业务"
                  style="width: 100%"
                  :disabled="!state.form.refModuleId || typeLocked"
                  @change="onRefBusinessChange"
              >
                <el-option v-for="item in refBusinessList" :key="item.id" :label="item.name" :value="item.id"/>
              </el-select>
            </el-form-item>
            <el-form-item label="数据模型" prop="refModelId">
              <el-select
                  v-model="state.form.refModelId"
                  placeholder="请选择数据模型"
                  style="width: 100%"
                  :disabled="!state.form.refBusinessId || typeLocked"
                  @change="onRefModelChange"
              >
                <el-option v-for="item in refMainModelList" :key="item.id" :label="item.name" :value="item.id"/>
              </el-select>
              <div v-if="state.form.refModelId" class="field-tip">
                <el-tag :type="refByIdsStatus?.available === false ? 'danger' : 'success'" size="small">
                  引用解析状态：{{ refByIdsStatus ? (refByIdsStatus.available ? "正常" : "不可用") : "检查中…" }}
                </el-tag>
                <span v-if="refByIdsStatus?.reason" class="ref-status-reason">{{ refByIdsStatus.reason }}</span>
              </div>
            </el-form-item>
          </template>
        </template>
        <el-form-item v-if="state.form.type === 'TEXT' || state.form.type === 'CODE'" label="最大长度" prop="length">
          <el-input-number v-model="state.form.length" :min="1" :max="lengthFieldMax"
                           :disabled="state.dialog.builtin || state.dialog.dbView"/>
          <span v-if="lengthFieldTip" class="field-tip">{{ lengthFieldTip }}</span>
        </el-form-item>
        <template v-if="state.form.type === 'DECIMAL'">
          <el-form-item label="总长度" prop="length">
            <el-input-number v-model="state.form.length" :min="1" :max="38"
                             :disabled="state.dialog.builtin || state.dialog.dbView"/>
            <span class="field-tip">整数部分+小数部分的总位数</span>
          </el-form-item>
          <el-form-item label="小数位数" prop="scale">
            <el-input-number v-model="state.form.scale" :min="0" :max="state.form.length || 38"
                             :disabled="state.dialog.builtin || state.dialog.dbView"/>
            <span class="field-tip">小数部分的位数，不能超过总长度</span>
          </el-form-item>
        </template>
        <el-form-item label="是否必填" prop="required">
          <el-switch v-model="state.form.required" :disabled="state.dialog.dbView"/>
        </el-form-item>
        <el-form-item label="派生字段" prop="derived">
          <el-switch v-model="state.form.derived" :disabled="state.dialog.builtin || state.dialog.dbView"/>
          <span class="field-tip">值由联动脚本算出（如金额=数量×单价）。流程节点的字段权限不校验此类字段的改动</span>
        </el-form-item>
        <el-form-item v-if="calcConfigurable" label="计算字段" prop="calcEnabled">
          <el-switch v-model="state.form.calcEnabled" @change="onCalcEnabledChange"/>
          <span class="field-tip">值由服务端在保存时按配置算出，字段恒只读；页面填写的值不会生效，也不进提交载荷</span>
        </el-form-item>
        <template v-if="calcConfigurable && state.form.calcEnabled">
          <el-form-item prop="calcType">
            <template #label>
              <span class="icon-container">
                计算方式
                <IconHelp>
                  <div v-for="item in CALC_TYPE_META" :key="item.value" class="type-tip-line">
                    <b>{{ item.label }}</b>：{{ item.tip }}
                  </div>
                </IconHelp>
              </span>
            </template>
            <el-select v-model="state.form.calcType" placeholder="请选择计算方式" style="width: 100%"
                       @change="onCalcTypeChange">
              <el-option v-for="item in CALC_TYPE_META" :key="item.value" :label="item.label" :value="item.value"/>
            </el-select>
          </el-form-item>
          <el-form-item prop="calcStorage">
            <template #label>
              <span class="icon-container">
                计算存储
                <IconHelp>
                  <div v-for="item in CALC_STORAGE_META" :key="item.value" class="type-tip-line">
                    <b>{{ item.label }}</b>：{{ item.tip }}
                  </div>
                </IconHelp>
              </span>
            </template>
            <el-radio-group v-model="state.form.calcStorage">
              <el-radio v-for="item in CALC_STORAGE_META" :key="item.value" :value="item.value">
                {{ item.label }}
              </el-radio>
            </el-radio-group>
            <span class="field-tip">{{ calcStorageTip }}</span>
          </el-form-item>
          <!-- 公式：表达式 + 依赖（变量自动识别，依赖用于拓扑排序与试算入参） -->
          <template v-if="state.form.calcType === 'FORMULA'">
            <el-form-item label="公式表达式" prop="calcExpression">
              <ExpressionInput
                  v-model="calcForm.expression"
                  :fields="calcExpressionFields"
                  :operators="CALC_OPERATORS"
                  :rows="3"
                  placeholder="例：qty * price，或 amount > 1000 ? '大额' : '普通'（输入字段名自动出候选）"
              />
              <span class="field-tip">
                变量写字段键；可用 $user / $userName / $now。金额等参与查询的值建议选「落库（物化）」
              </span>
            </el-form-item>
            <el-form-item label="依赖字段">
              <el-select v-model="calcForm.deps" multiple filterable collapse-tags collapse-tags-tooltip
                         placeholder="留空则按表达式中的变量自动识别" style="width: 100%">
                <el-option v-for="f in calcSelfFields" :key="f.fieldKey"
                           :label="`${f.name}（${f.fieldKey}）`" :value="f.fieldKey"/>
              </el-select>
              <span class="field-tip">表达式里直接写了变量时可不填；脚本/外部入参等无法从表达式识别的依赖在此显式声明</span>
            </el-form-item>
          </template>
          <!-- 关联取值：本行字段 → 引用模型行 → 取回某列 -->
          <template v-if="state.form.calcType === 'LOOKUP'">
            <el-form-item label="引用模型" prop="calcRefModelId">
              <CalcRefModelSelect v-model="calcForm.refModelId" :data="calcRefTree" :loading="calcRefTreeLoading"
                                  @change="onCalcRefModelChange"/>
              <span class="field-tip">可选全平台任意模块/业务的主表模型；按匹配字段等值取引用模型首行，命中多行会计算失败</span>
            </el-form-item>
            <el-form-item label="本模型匹配字段" prop="calcMatchField">
              <el-select v-model="calcForm.matchField" filterable placeholder="用本行哪个字段去匹配" style="width: 100%">
                <el-option v-for="f in calcSelfFields" :key="f.fieldKey"
                           :label="`${f.name}（${f.fieldKey}）`" :value="f.fieldKey"/>
              </el-select>
            </el-form-item>
            <el-form-item label="引用模型匹配字段" prop="calcRefMatchField">
              <el-select v-model="calcForm.refMatchField" filterable placeholder="与上一项等值匹配的字段" style="width: 100%">
                <el-option v-for="f in calcRefFields" :key="f.fieldKey"
                           :label="`${f.name}（${f.fieldKey}）`" :value="f.fieldKey"/>
              </el-select>
            </el-form-item>
            <el-form-item label="取值字段" prop="calcValueField">
              <el-select v-model="calcForm.valueField" filterable placeholder="从匹配到的行里取哪个字段" style="width: 100%">
                <el-option v-for="f in calcRefFields" :key="f.fieldKey"
                           :label="`${f.name}（${f.fieldKey}）`" :value="f.fieldKey"/>
              </el-select>
            </el-form-item>
          </template>
          <!-- 外部取值：连接器 + 请求映射 + 响应取值路径 -->
          <template v-if="state.form.calcType === 'EXTERNAL'">
            <el-form-item label="外部接口" prop="calcApiId">
              <el-select v-model="calcForm.apiId" filterable placeholder="请选择接口配置" style="width: 100%">
                <el-option v-for="item in calcApiOptions" :key="item.value" :label="item.label" :value="item.value"/>
              </el-select>
              <span class="field-tip">接口由「接口配置」维护；请求体按下方映射组装，响应按取值路径解析</span>
            </el-form-item>
            <el-form-item label="请求字段映射">
              <div v-for="(row, index) in externalFieldRows" :key="index" class="calc-map-row">
                <el-input v-model="row.requestKey" placeholder="请求体字段名" style="width: 45%"/>
                <span class="calc-map-sep">←</span>
                <el-select v-model="row.fieldKey" filterable placeholder="取本行哪个字段" style="width: 45%">
                  <el-option v-for="f in calcSelfFields" :key="f.fieldKey"
                             :label="`${f.name}（${f.fieldKey}）`" :value="f.fieldKey"/>
                </el-select>
                <el-button class="minBtn" icon="Delete" link type="danger" @click="removeExternalFieldRow(index)"/>
              </div>
              <el-button link type="primary" icon="Plus" @click="addExternalFieldRow">添加请求字段</el-button>
            </el-form-item>
            <el-form-item label="响应取值路径">
              <el-input v-model="calcForm.outputPath" placeholder="点分路径，例：data.amount；留空表示直接取响应根"/>
            </el-form-item>
          </template>
          <!-- 脚本取值：CALC 类型脚本，返回 Map（键=输出字段键） -->
          <template v-if="state.form.calcType === 'SCRIPT'">
            <el-form-item label="取值脚本" prop="calcScriptId">
              <el-select v-model="calcForm.scriptId" filterable placeholder="请选择已发布的「计算」脚本"
                         style="width: 100%">
                <el-option v-for="s in calcScriptOptions" :key="s.id" :label="`${s.name}（v${s.currentVersion}）`"
                           :value="s.id"/>
              </el-select>
              <span class="field-tip">只列出已发布的计算脚本；脚本发布/回滚对所有绑定字段即时生效</span>
            </el-form-item>
            <el-form-item label="输出字段键">
              <el-input v-model="calcForm.outputField" placeholder="留空=脚本返回 Map 的唯一键或本字段键"/>
            </el-form-item>
            <el-form-item label="依赖字段">
              <el-select v-model="calcForm.deps" multiple filterable collapse-tags collapse-tags-tooltip
                         placeholder="脚本入参依赖的本模型字段" style="width: 100%">
                <el-option v-for="f in calcSelfFields" :key="f.fieldKey"
                           :label="`${f.name}（${f.fieldKey}）`" :value="f.fieldKey"/>
              </el-select>
            </el-form-item>
          </template>
          <!-- 公共项 -->
          <el-form-item prop="calcOnFail">
            <template #label>
              <span class="icon-container">
                失败策略
                <IconHelp>
                  <div v-for="item in CALC_ON_FAIL_META" :key="item.value" class="type-tip-line">
                    <b>{{ item.label }}</b>：{{ item.tip }}
                  </div>
                </IconHelp>
              </span>
            </template>
            <el-radio-group v-model="calcForm.onFail">
              <el-radio v-for="item in CALC_ON_FAIL_META" :key="item.value" :value="item.value">
                {{ item.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <template v-if="calcNumericField">
            <el-form-item label="小数位">
              <el-input-number v-model="calcForm.precision" :min="0" :max="18" placeholder="按字段小数位"/>
              <span class="field-tip">留空按字段自身小数位；仅影响写回的数值精度</span>
            </el-form-item>
            <el-form-item label="舍入方式">
              <el-select v-model="calcForm.rounding" style="width: 160px">
                <el-option v-for="item in CALC_ROUNDING_META" :key="item.value" :label="item.label"
                           :value="item.value"/>
              </el-select>
              <el-select v-model="calcForm.emptyPolicy" style="width: 160px; margin-left: 12px">
                <el-option v-for="item in CALC_EMPTY_POLICY_META" :key="item.value" :label="item.label"
                           :value="item.value"/>
              </el-select>
              <span class="field-tip">右侧为「参与字段为空时」的处理方式</span>
            </el-form-item>
          </template>
          <el-form-item label="单条重算">
            <el-switch v-model="calcForm.recalcable" :disabled="state.form.calcStorage === 'READ_TIME'"/>
            <span class="field-tip">开启后表单页提供「重算」入口（仅物化字段）；不做历史单据批量重算</span>
          </el-form-item>
          <el-form-item label="实时试算">
            <el-switch v-model="calcForm.trialEnabled"/>
            <span class="field-tip">表单页边填边算（仅展示，不落库），提交时服务端会重算并以最终值为准</span>
          </el-form-item>
          <el-form-item v-if="calcForm.trialEnabled" label="防抖/超时">
            <el-input-number v-model="calcForm.trialDebounce" :min="100" :max="5000" :step="100"/>
            <span class="unit-text">毫秒防抖</span>
            <el-input-number v-model="calcForm.trialTimeout" :min="500" :max="10000" :step="500"
                             style="margin-left: 12px"/>
            <span class="unit-text">毫秒超时</span>
          </el-form-item>
          <el-form-item v-if="state.form.id" label="试算">
            <el-button icon="MagicStick" @click="openCalcTrial">按依赖字段试算</el-button>
            <span class="field-tip">只读试算，不落库；保存配置后按新规则计算</span>
          </el-form-item>
        </template>
        <el-form-item label="隐藏" prop="hidden">
          <el-switch v-model="state.form.hidden" :disabled="state.dialog.dbView"/>
          <span class="field-tip">开启后在设计器/流程编辑器/自动表单等配置界面不可见，已有引用与历史数据不受影响</span>
        </el-form-item>
        <el-form-item prop="encryptType">
          <template #label>
            <span class="icon-container">
              加密存储
              <IconHelp>
                <div v-if="state.form.platformEncryptType" class="type-tip-line">
                  该字段为<b>平台加密列</b>：平台自身以 {{ platformEncryptLabel }} 方式读写，仅支持同源加密或不加密
                </div>
                <div v-for="item in encryptTypeMeta" :key="item.value" class="type-tip-line">
                  <b>{{ item.label }}</b>：{{ item.tip }}
                </div>
              </IconHelp>
            </span>
          </template>
          <el-select v-model="state.form.encryptType" placeholder="请选择加密方式" style="width: 100%"
                     @change="onEncryptTypeChange">
            <el-option v-for="item in encryptTypeMeta" :key="item.value" :label="item.label" :value="item.value"
                       :disabled="isEncryptOptionDisabled(item.value)"/>
          </el-select>
          <span class="field-tip">{{ encryptTypeTip }}</span>
        </el-form-item>
        <el-form-item label="默认值" prop="defaultValue">
          <el-input v-model="state.form.defaultValue" placeholder="请输入默认值"
                    :disabled="noDefaultValue || state.dialog.dbView"/>
        </el-form-item>
        <el-form-item label="排序" prop="sort">
          <el-input-number v-model="state.form.sort" :min="0" :max="9999" :disabled="state.dialog.dbView"/>
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input v-model="state.form.description" type="textarea" :rows="2" placeholder="请输入描述"/>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="state.dialog.show = false">{{ state.dialog.readonly ? "关闭" : "取消" }}</el-button>
        <el-button v-if="!state.dialog.readonly" :loading="saving" type="primary" @click="saveField">确定</el-button>
      </template>
    </el-dialog>

    <!-- 计算字段试算对话框（只读，不落库；仅按依赖字段做单字段试算） -->
    <el-dialog v-model="calcTrial.show" title="计算试算" append-to-body width="620px" destroy-on-close draggable>
      <el-form label-width="150px">
        <el-form-item v-for="key in calcTrialInputKeys" :key="key" :label="calcFieldLabel(key)">
          <el-input v-model="calcTrial.inputs[key]" :placeholder="`请输入 ${key} 的值`"/>
        </el-form-item>
        <el-form-item label="计算结果">
          <div class="calc-trial-result">
            <div v-if="calcTrial.loading" class="field-tip">计算中…</div>
            <el-alert v-else-if="calcTrial.error" :title="calcTrial.error" type="error" :closable="false"/>
            <template v-else-if="calcTrial.values.length">
              <div v-for="item in calcTrial.values" :key="item.fieldKey" class="calc-trial-item">
                <span class="calc-trial-name">{{ item.name }}</span>
                <el-tag :type="item.status === 'SUCCESS' ? 'success' : 'danger'" size="small">
                  {{ item.status === 'SUCCESS' ? formatCalcValue(item.value) : item.message || "计算失败" }}
                </el-tag>
              </div>
              <div class="field-tip">耗时 {{ calcTrial.costMs }} ms（只读试算，不落库）</div>
            </template>
            <div v-else class="field-tip">填写依赖字段后点击「开始试算」</div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="calcTrial.show = false">关闭</el-button>
        <el-button type="primary" :loading="calcTrial.loading" @click="runCalcTrial">开始试算</el-button>
      </template>
    </el-dialog>

    <!-- 新增模型对话框 -->
    <el-dialog
        v-model="modelDialog.show"
        :title="modelForm.id ? '编辑模型' : '新增模型'"
        append-to-body
        width="560px"
        destroy-on-close
        draggable
        :close-on-click-modal="false"
    >
      <el-form ref="modelFormRef" :model="modelForm" :rules="modelRules" label-width="100px">
        <el-form-item label="模型名称" prop="name">
          <el-input v-model="modelForm.name" placeholder="请输入模型名称">
            <template v-if="!modelForm.id && modelForm.storageType !== 'EXTERNAL' && modelForm.sourceType !== 'dbView'"
                      #append>
              <el-button icon="Upload" @click="openImportDialog">从数据表导入</el-button>
            </template>
          </el-input>
        </el-form-item>
        <!-- 存储类型创建后不可变更：EXTERNAL 模型只读外部数据源，不建表、不可写 -->
        <el-form-item label="存储类型" prop="storageType">
          <el-radio-group v-model="modelForm.storageType" :disabled="!!modelForm.id" @change="onStorageTypeChange">
            <el-radio value="LOCAL">平台库</el-radio>
            <el-radio value="EXTERNAL">外部只读数据源</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-alert
            v-if="isExternalModelForm"
            class="dialog-alert"
            type="info"
            :closable="false"
            show-icon
            title="外部只读模型不建表、不可写：读取走所选动态数据源，字段须填写外部列名（extColumn）映射源对象列，保存后不能绑定可编辑工作流"
        />
        <!-- 外部模型没有平台表/视图概念，数据来源与建表配置全部隐藏，只保留模型编码 -->
        <template v-if="!isExternalModelForm">
          <!-- 数据来源创建后不可变更（后端同口径），编辑时锁定 -->
          <el-form-item label="数据来源" prop="sourceType">
            <el-radio-group v-model="modelForm.sourceType" :disabled="!!modelForm.id" @change="onSourceTypeChange">
              <el-radio value="table">物理表</el-radio>
              <el-radio value="dbView">数据库视图</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item :label="isViewSource ? '视图名' : '数据库表名'" prop="code">
            <el-input v-model="modelForm.code" :placeholder="isViewSource ? '请输入视图名' : '请输入数据库表名'"/>
          </el-form-item>
        </template>
        <el-form-item v-else label="模型编码" prop="code">
          <el-input v-model="modelForm.code" placeholder="请输入模型编码"/>
        </el-form-item>
        <el-form-item label="模型类型" prop="modelType">
          <el-select v-model="modelForm.modelType" placeholder="请选择模型类型" style="width: 100%">
            <el-option label="主表" value="main" :disabled="hasMainModel"/>
            <el-option label="子表" value="sub" :disabled="!hasMainModel"/>
          </el-select>
        </el-form-item>
        <!-- 外部源配置：数据源/对象类型/对象名必填，租户隔离列选填 -->
        <template v-if="isExternalModelForm">
          <el-form-item label="数据源" prop="extSource.datasourceId">
            <el-select v-model="modelForm.extSource.datasourceId" filterable placeholder="请选择外部动态数据源"
                       style="width: 100%">
              <el-option v-for="item in datasourceSelectOptions" :key="item.id" :value="item.id" :label="item.label"
                         :disabled="!item.enable"/>
            </el-select>
            <span class="field-tip">复用数据源管理中的动态数据源；停用的数据源不可选</span>
          </el-form-item>
          <el-form-item label="对象类型" prop="extSource.objectType">
            <el-radio-group v-model="modelForm.extSource.objectType">
              <el-radio value="TABLE">表</el-radio>
              <el-radio value="VIEW">视图</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="对象名" prop="extSource.objectName">
            <el-input v-model="modelForm.extSource.objectName" placeholder="请输入外部数据源中的表名/视图名"/>
          </el-form-item>
          <el-form-item label="租户隔离列" prop="extSource.tenantColumn">
            <el-input v-model="modelForm.extSource.tenantColumn" placeholder="选填：填写后平台按当前租户过滤该列"/>
          </el-form-item>
        </template>
        <el-form-item v-if="!isExternalModelForm && !isViewSource" prop="tableTypes">
          <template #label>
            <span class="icon-container">
              表类型
              <IconHelp>
                <div v-for="item in TABLE_TYPE_OPTIONS" :key="item.value" class="type-tip-line">
                  <b>{{ item.label }}</b
                  >：{{ item.tip }}
                </div>
              </IconHelp>
            </span>
          </template>
          <el-select
              v-model="modelForm.tableTypes"
              multiple
              collapse-tags
              collapse-tags-tooltip
              placeholder="请选择表类型（可多选）"
              style="width: 100%"
          >
            <el-option v-for="item in TABLE_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value"/>
          </el-select>
        </el-form-item>
        <template v-if="!isExternalModelForm && isViewSource">
          <!-- 视图定义对话框承担 配置生成/手写 SQL 两种维护方式，模型弹窗只显示当前模式 -->
          <el-form-item label="视图定义">
            <el-button type="primary" plain @click="openViewConfigDialog">配置视图定义</el-button>
            <span class="view-mode-tip" :class="{ 'is-empty': !modelForm.viewConfig && !modelForm.viewSql }">
              {{ modelForm.viewConfig ? "配置生成模式" : modelForm.viewSql ? "手写 SQL 模式" : "尚未定义" }}
            </span>
          </el-form-item>
          <el-form-item v-if="businessCrossCompany" prop="sharedRowVisible">
            <template #label>
              <span class="icon-container">
                平台共享行
                <IconHelp>
                  <div class="type-tip-line">
                    租户/公司隔离的业务开启后，视图输出 comp_id 为空的行视为平台共享行，对所有公司可见（如平台管理员）
                  </div>
                </IconHelp>
              </span>
            </template>
            <el-switch v-model="modelForm.sharedRowVisible"/>
          </el-form-item>
        </template>
        <template v-if="modelForm.modelType === 'sub'">
          <!-- 主表全局唯一且必有（无主表时子表选项已禁选），保存时自动挂接，无需用户指定 -->
          <el-form-item label="关联关系" prop="relation">
            <el-select v-model="modelForm.relation" placeholder="请选择主表与子表的关联关系" style="width: 100%">
              <el-option label="一对一" value="ONE_TO_ONE"/>
              <el-option label="一对多" value="ONE_TO_MANY"/>
            </el-select>
          </el-form-item>
        </template>
        <el-form-item label="描述" prop="description">
          <el-input v-model="modelForm.description" type="textarea" :rows="2" placeholder="请输入描述"/>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="modelDialog.show = false">取消</el-button>
        <el-button :loading="modelSaving" type="primary" @click="saveModel">确定</el-button>
      </template>
    </el-dialog>

    <!-- 从已有数据库表导入对话框（仅默认数据源） -->
    <el-dialog
        v-model="importDialog.show"
        title="从已有数据库表导入"
        append-to-body
        width="680px"
        destroy-on-close
        draggable
        :close-on-click-modal="false"
    >
      <el-alert
          class="dialog-alert"
          type="info"
          :closable="false"
          show-icon
          title="导入只登记模型与字段定义，不改动物理表；导入后请检查字段并点击「同步到数据库」补齐平台必需列。系统平台表（sys_ 前缀）导入后只读，字段配置仅可「从表结构刷新」，不允许反向同步。"
      />
      <el-input v-model="importFilter" placeholder="按表名/说明过滤" clearable style="margin-bottom: 8px"/>
      <el-table
          v-loading="importDialog.loading"
          :data="importTableRows"
          :row-class-name="importRowClassName"
          size="small"
          border
          max-height="260"
          highlight-current-row
          @current-change="onImportTableSelect"
      >
        <el-table-column prop="tableName" label="表名" min-width="180" show-overflow-tooltip/>
        <el-table-column prop="tableComment" label="说明" min-width="150" show-overflow-tooltip/>
        <el-table-column label="状态" width="170">
          <template #default="{ row }">
            <el-tag v-if="toImportRow(row).bound" size="small" type="info" disable-transitions>
              已绑定：{{ toImportRow(row).boundModelName }}
            </el-tag>
            <el-tag v-else size="small" type="success" disable-transitions>可导入</el-tag>
          </template>
        </el-table-column>
      </el-table>
      <el-form
          v-if="importForm.tableName"
          ref="importFormRef"
          :model="importForm"
          :rules="importRules"
          label-width="100px"
          style="margin-top: 12px"
      >
        <el-form-item label="物理表名">
          <el-input :model-value="importForm.tableName" disabled/>
        </el-form-item>
        <el-form-item label="模型名称" prop="modelName">
          <el-input v-model="importForm.modelName" placeholder="请输入模型名称"/>
        </el-form-item>
        <el-form-item label="模型类型" prop="modelType">
          <el-select v-model="importForm.modelType" placeholder="请选择模型类型" style="width: 100%">
            <el-option label="主表" value="main" :disabled="hasMainModel"/>
            <el-option label="子表" value="sub" :disabled="!hasMainModel"/>
          </el-select>
        </el-form-item>
        <el-form-item v-if="importForm.modelType === 'sub'" label="关联关系" prop="relation">
          <el-select v-model="importForm.relation" placeholder="请选择主表与子表的关联关系" style="width: 100%">
            <el-option label="一对一" value="ONE_TO_ONE"/>
            <el-option label="一对多" value="ONE_TO_MANY"/>
          </el-select>
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input v-model="importForm.description" type="textarea" :rows="2" placeholder="请输入描述"/>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="importDialog.show = false">取消</el-button>
        <el-button :disabled="!importForm.tableName" :loading="importSaving" type="primary" @click="confirmImport">
          确定导入
        </el-button>
      </template>
    </el-dialog>

    <!-- 视图定义对话框（配置生成 / 手写 SQL 两种维护方式） -->
    <ViewConfigDialog ref="viewConfigDialogRef" @confirm="onViewConfigConfirm"/>

    <!-- 索引配置对话框 -->
    <el-dialog
        v-model="indexDialog.show"
        :title="`索引配置【${currentModel?.name ?? ''} / ${currentModel?.code ?? ''}】`"
        append-to-body
        width="900px"
        destroy-on-close
        draggable
        :close-on-click-modal="false"
    >
      <el-alert
          class="dialog-alert"
          type="info"
          :closable="false"
          show-icon
          title="索引配置只保存定义，需点击「同步到数据库」才落到物理表；表已存在时索引不会自动变更，同步结果中会给出比对结论与 SQL。"
      />
      <el-alert
          v-if="dialectSummary"
          class="dialog-alert"
          :type="dialectAlertType"
          :closable="false"
          show-icon
          :title="dialectSummary"
          :description="dialectEstimateTip"
      />
      <div v-loading="indexDialog.loading">
        <el-table :data="indexRows" size="small" border>
          <el-table-column label="索引名" min-width="200">
            <template #default="{ row }">
              <el-input v-model="row.name" placeholder="字母开头，仅字母/数字/下划线" maxlength="63"/>
            </template>
          </el-table-column>
          <el-table-column label="唯一" width="70" align="center">
            <template #default="{ row }">
              <el-switch v-model="row.unique"/>
            </template>
          </el-table-column>
          <el-table-column label="索引列（选择顺序即索引列顺序）" min-width="300">
            <template #default="{ row }">
              <el-select
                  v-model="row.columns"
                  multiple
                  filterable
                  collapse-tags
                  collapse-tags-tooltip
                  placeholder="请选择索引列"
                  style="width: 100%"
                  @change="onIndexColumnsChange(toIndexRow(row))"
              >
                <el-option
                    v-for="col in columnOptions"
                    :key="col.column"
                    :label="`${col.label}（${col.column}）`"
                    :value="col.column"
                    :disabled="col.indexable === false"
                >
                  <span>{{ col.label }}</span>
                  <span class="col-code">{{ col.column }}</span>
                  <span v-if="col.reason" class="col-reason">{{ col.reason }}</span>
                  <!-- 第三态：能建索引但按保守估算超出键长上限，不禁用，完整原因走原生 title 悬停展示 -->
                  <span v-else-if="col.warning" class="col-warn" :title="col.warning">键长超限(保守估算)</span>
                </el-option>
              </el-select>
              <div v-if="rowBytesText(toIndexRow(row))" class="col-bytes"
                   :class="{ 'col-bytes-over': rowBytesOver(toIndexRow(row)) }">
                {{ rowBytesText(toIndexRow(row)) }}
              </div>
            </template>
          </el-table-column>
          <el-table-column label="说明" min-width="140">
            <template #default="{ row }">
              <el-input v-model="row.description" placeholder="选填，写入索引注释" maxlength="200"/>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="60" align="center">
            <template #default="{ $index }">
              <el-button icon="Delete" link type="danger" @click="indexRows.splice($index, 1)"/>
            </template>
          </el-table-column>
        </el-table>
        <el-button class="add-index-btn" icon="Plus" plain :disabled="indexRows.length >= MAX_INDEX_COUNT"
                   @click="addIndexRow">
          新增索引
        </el-button>
      </div>
      <template #footer>
        <el-button @click="indexDialog.show = false">取消</el-button>
        <el-button :loading="indexSaving" type="primary" @click="saveIndexes">保存</el-button>
      </template>
    </el-dialog>

    <!-- 同步/生成视图结果对话框 -->
    <el-dialog v-model="syncDialog.show" :title="currentModel?.sourceType === 'dbView' ? '生成/更新视图' : '同步到数据库'"
               append-to-body width="760px" destroy-on-close draggable>
      <template v-if="syncResult">
        <el-alert
            class="dialog-alert"
            :type="syncResult.tableCreated ? 'success' : 'warning'"
            :closable="false"
            show-icon
            :title="syncAlertTitle"
        />
        <div v-if="syncResult.messages.length" class="sync-section">
          <div class="sync-section-title">同步说明</div>
          <ul class="sync-list">
            <li v-for="(msg, i) in syncResult.messages" :key="i">{{ msg }}</li>
          </ul>
        </div>
        <div v-if="syncResult.columnMessages?.length" class="sync-section">
          <div class="sync-section-title">列结构比对结论</div>
          <el-alert
              class="dialog-alert"
              type="warning"
              :closable="false"
              show-icon
              title="物理列结构与模型声明不一致，或必填列收紧 NOT NULL 被跳过。不一致可能来自手工改库，也可能模型改过定义后未执行同步，请逐条核对。"
          />
          <ul class="sync-list">
            <li v-for="(msg, i) in syncResult.columnMessages" :key="i">{{ msg }}</li>
          </ul>
        </div>
        <div v-if="columnSqlText" class="sync-section">
          <div class="sync-section-title">
            待执行列改型 SQL（已与数据库现状核对）
            <el-button link type="primary" icon="CopyDocument" @click="copy2Clipboard(columnSqlText)">复制</el-button>
          </div>
          <el-alert
              class="dialog-alert"
              type="error"
              :closable="false"
              show-icon
              title="以下 SQL 不会自动执行（字符串扩容已自动执行，此处为缩减、类型变更或自动执行失败的列），请由管理员评估后手工执行。改型可能导致数据截断或精度丢失，执行前先确认数据可迁移，并安排业务低峰期。"
          />
          <pre class="sync-sql">{{ columnSqlText }}</pre>
        </div>
        <div v-if="syncResult.indexMessages.length" class="sync-section">
          <div class="sync-section-title">索引比对结论</div>
          <ul class="sync-list">
            <li v-for="(msg, i) in syncResult.indexMessages" :key="i">{{ msg }}</li>
          </ul>
        </div>
        <div v-if="syncResult.indexSqls.length" class="sync-section">
          <div class="sync-section-title">
            待执行索引 SQL（已与数据库现状核对）
            <el-button link type="primary" icon="CopyDocument" @click="copy2Clipboard(indexSqlText)">复制</el-button>
          </div>
          <el-alert
              class="dialog-alert"
              type="error"
              :closable="false"
              show-icon
              title="以下 SQL 不会自动执行，请由管理员评估后手工执行。生产环境在大表上增删索引可能长时间锁表，务必安排业务低峰期并做好回滚准备。"
          />
          <pre class="sync-sql">{{ indexSqlText }}</pre>
        </div>
        <div v-if="unverifiedIndexSqlText" class="sync-section">
          <div class="sync-section-title">
            待执行索引 SQL（未核对，请先人工确认）
            <el-button link type="primary" icon="CopyDocument" @click="copy2Clipboard(unverifiedIndexSqlText)">复制
            </el-button>
          </div>
          <el-alert
              class="dialog-alert"
              type="warning"
              :closable="false"
              show-icon
              title="读不到当前数据库的索引清单，以下 SQL 未经核对：其中的索引可能早已存在，直接执行会报名称冲突。请先在数据库里确认索引是否存在、定义是否一致，再决定是否执行。"
          />
          <pre class="sync-sql">{{ unverifiedIndexSqlText }}</pre>
        </div>
      </template>
      <template #footer>
        <el-button type="primary" @click="syncDialog.show = false">知道了</el-button>
      </template>
    </el-dialog>

    <!-- 结构差异对话框：只读展示「模型定义 vs 数据库实际结构」，修复仍走同步/生成视图 -->
    <el-dialog v-model="diffDialog.show" :title="diffDialog.title" append-to-body width="1200px" destroy-on-close
               draggable>
      <div v-loading="diffDialog.loading" class="diff-body">
        <el-alert
            v-if="diffDialog.error"
            class="dialog-alert"
            type="error"
            :closable="false"
            show-icon
            :title="diffDialog.error"
        >
          <template #default>
            <el-button link type="primary" @click="loadStructureDiff">重试</el-button>
          </template>
        </el-alert>
        <template v-else-if="structureDiff">
          <el-alert
              class="dialog-alert"
              :type="diffAlert.type"
              :closable="false"
              show-icon
              :title="diffAlert.title"
          >
            <template #default>
              <span class="diff-alert-desc">{{ diffAlert.desc }}</span>
            </template>
          </el-alert>
          <el-alert
              v-if="structureDiff.readonlyModel"
              class="dialog-alert"
              type="info"
              :closable="false"
              show-icon
              title="系统平台表为只读模型：字段配置只能通过「从表结构刷新」按数据库结构对齐，本弹窗仅作差异查看"
          />
          <ul v-if="structureDiff.messages.length" class="sync-list diff-messages">
            <li v-for="(msg, i) in structureDiff.messages" :key="i">{{ msg }}</li>
          </ul>
          <template v-for="group in DIFF_GROUPS" :key="group.category">
            <div v-if="diffItemsOf(group.category).length" class="sync-section">
              <div class="sync-section-title">
                {{ group.title }}（{{ diffItemsOf(group.category).length }}）
                <span v-if="group.category === 'INDEX'" class="diff-group-note">索引差异不计入红点</span>
              </div>
              <el-table :data="diffItemsOf(group.category)" size="small" border max-height="320">
                <el-table-column label="对象" width="230">
                  <template #default="{ row }">
                    <el-tag size="small" :type="diffKindTagType(row.kind)">{{ diffKindLabel(row.kind) }}</el-tag>
                    <span class="diff-object-name">{{ row.objectName }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="模型定义" min-width="200">
                  <template #default="{ row }">
                    <pre v-if="row.declared" class="diff-code">{{ row.declared }}</pre>
                    <span v-else class="diff-empty-text">—</span>
                  </template>
                </el-table-column>
                <el-table-column label="数据库实际" min-width="200">
                  <template #default="{ row }">
                    <pre v-if="row.actual" class="diff-code">{{ row.actual }}</pre>
                    <span v-else class="diff-empty-text">—</span>
                  </template>
                </el-table-column>
                <el-table-column label="说明" min-width="260">
                  <template #default="{ row }">
                    <div v-for="(msg, i) in row.messages" :key="i" class="diff-message">{{ msg }}</div>
                  </template>
                </el-table-column>
                <el-table-column label="影响红点" width="86" align="center">
                  <template #default="{ row }">
                    <el-tag size="small" :type="row.affectsNeedSync ? 'danger' : 'info'">
                      {{ row.affectsNeedSync ? "是" : "否" }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="处理建议" width="86" align="center">
                  <template #default="{ row }">
                    <el-tooltip v-if="row.hint" :content="row.hint" popper-class="diff-tip-popper" effect="dark"
                                placement="top">
                      <span class="diff-hint-link">查看</span>
                    </el-tooltip>
                    <span v-else class="diff-empty-text">—</span>
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </template>
          <el-empty v-if="structureDiff.applicable && !structureDiff.items.length" description="未检出结构差异"/>
          <div v-if="diffSqlText" class="sync-section">
            <div class="sync-section-title">
              待执行 SQL（已与数据库现状核对）
              <el-button link type="primary" icon="CopyDocument" @click="copy2Clipboard(diffSqlText)">复制</el-button>
            </div>
            <el-alert
                class="dialog-alert"
                type="error"
                :closable="false"
                show-icon
                title="以下 SQL 不会自动执行，请由管理员评估后手工执行。改型可能截断数据、索引与视图变更可能长时间锁表，务必安排业务低峰期并做好回滚准备。"
            />
            <pre class="sync-sql">{{ diffSqlText }}</pre>
          </div>
          <div v-if="diffUnverifiedSqlText" class="sync-section">
            <div class="sync-section-title">
              待执行 SQL（未核对，请先人工确认）
              <el-button link type="primary" icon="CopyDocument" @click="copy2Clipboard(diffUnverifiedSqlText)">复制
              </el-button>
            </div>
            <el-alert
                class="dialog-alert"
                type="warning"
                :closable="false"
                show-icon
                title="读不到当前数据库的对象现状，以下 SQL 未经核对：其中的对象可能早已存在，直接执行会报名称冲突。请先在数据库里确认后再决定是否执行。"
            />
            <pre class="sync-sql">{{ diffUnverifiedSqlText }}</pre>
          </div>
          <div v-if="diffSuggestedSqlText" class="sync-section">
            <div class="sync-section-title">
              建议执行 SQL（仅供参考，不入待执行清单）
              <el-button link type="primary" icon="CopyDocument" @click="copy2Clipboard(diffSuggestedSqlText)">复制
              </el-button>
            </div>
            <el-alert
                class="dialog-alert"
                type="warning"
                :closable="false"
                show-icon
                title="数据库中存在模型未配置的索引。平台不自动删除手工索引（可能是 DBA 为性能加的），如需清理请先确认用途。"
            />
            <pre class="sync-sql">{{ diffSuggestedSqlText }}</pre>
          </div>
          <div v-if="structureDiff.actionHint" class="diff-action-hint">
            修复指引：{{ structureDiff.actionHint }}
          </div>
        </template>
      </div>
      <template #footer>
        <el-button type="primary" @click="diffDialog.show = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 引用查询结果对话框 -->
    <el-dialog v-model="refDialog.show" :title="refDialog.title" append-to-body width="1000px" destroy-on-close
               draggable>
      <div v-loading="refDialog.loading">
        <el-alert
            class="dialog-alert"
            :type="refRows.length ? 'warning' : 'success'"
            :closable="false"
            show-icon
            :title="refAlertTitle"
        />
        <div v-if="viewRefs.length" class="sync-section">
          <div class="sync-section-title">引用{{ refDialog.target }}的视图（{{ viewRefs.length }}）</div>
          <el-table :data="viewRefs" size="small" border max-height="420">
            <el-table-column prop="moduleName" label="模块" min-width="150" show-overflow-tooltip/>
            <el-table-column prop="businessName" label="业务" min-width="110" show-overflow-tooltip/>
            <el-table-column prop="viewName" label="视图名称" min-width="130" show-overflow-tooltip/>
            <el-table-column prop="viewCode" label="视图编码" min-width="120" show-overflow-tooltip/>
            <el-table-column label="版本" min-width="80" show-overflow-tooltip>
              <template #default="{ row }">{{ refVersionsText(toRefRow(row)) }}</template>
            </el-table-column>
            <el-table-column label="类型" width="130">
              <template #default="{ row }">{{ viewTypeLabel(row.viewType) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="70" align="center">
              <template #default="{ row }">
                <el-tag size="small" :type="row.viewEnable === false ? 'info' : 'success'">
                  {{ row.viewEnable === false ? "停用" : "启用" }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="refType" label="引用方式" width="130"/>
            <el-table-column prop="refDetail" label="命中明细" min-width="220" show-overflow-tooltip/>
          </el-table>
        </div>
        <div v-if="workflowRefs.length" class="sync-section">
          <div class="sync-section-title">引用{{ refDialog.target }}的工作流（{{ workflowRefs.length }}）</div>
          <el-table :data="workflowRefs" size="small" border max-height="320">
            <el-table-column prop="moduleName" label="模块" min-width="150" show-overflow-tooltip/>
            <el-table-column prop="businessName" label="业务" min-width="110" show-overflow-tooltip/>
            <el-table-column prop="viewName" label="工作流名称" min-width="130" show-overflow-tooltip/>
            <el-table-column label="版本" min-width="90" show-overflow-tooltip>
              <template #default="{ row }">{{ workflowVersionsText(toRefRow(row)) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="70" align="center">
              <template #default="{ row }">
                <el-tag size="small" :type="row.viewEnable === false ? 'info' : 'success'">
                  {{ row.viewEnable === false ? "停用" : "启用" }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="refType" label="引用方式" width="160"/>
            <el-table-column prop="refDetail" label="命中明细" min-width="280" show-overflow-tooltip/>
          </el-table>
        </div>
        <div v-if="calcRefs.length" class="sync-section">
          <div class="sync-section-title">引用{{ refDialog.target }}的字段计算配置（{{ calcRefs.length }}）</div>
          <el-table :data="calcRefs" size="small" border max-height="320">
            <el-table-column prop="moduleName" label="模块" min-width="150" show-overflow-tooltip/>
            <el-table-column prop="businessName" label="业务" min-width="110" show-overflow-tooltip/>
            <el-table-column label="引用方模型" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">{{ row.sourceModelName }}（{{ row.sourceModelCode }}）</template>
            </el-table-column>
            <el-table-column label="引用方字段" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">{{ row.sourceFieldName }}（{{ row.sourceFieldKey }}）</template>
            </el-table-column>
            <el-table-column prop="refType" label="引用方式" width="170"/>
            <el-table-column prop="refDetail" label="命中明细" min-width="260" show-overflow-tooltip/>
          </el-table>
        </div>
        <div class="ref-tip">
          视图：「组件直接绑定」「字段ID精确绑定」按ID命中，可直接采信；「对象字段引用」「同业务视图」「字段名匹配」按名字扫描得出，可能是同名的自定义字段，请人工复核。
          <br/>
          工作流：「流程节点绑定字段」按字段ID命中，可直接采信；其余四档均按字段名匹配，流程绑定的是业务而非数据模型，同名不代表同字段。其中「流程条件表达式（文本匹配）」可信度最低——它是词边界文本匹配而非表达式解析，字符串字面量里的同名词也会命中。
          <br/>
          工作流只扫与本模型同业务的流程：跨业务的流程即便写了同名字段也不会出现在上表中，评估跨业务改名的影响面时不能只看这里。
          <br/>
          引用判定覆盖全部历史版本快照与工作流草稿：版本列列出命中版本（草稿有未发布修改时才列出草稿，与生效版本一致的草稿不重复提示），仅历史版本命中的引用同样会出现在删表/删字段的预检里。
          <br/>
          上表依据的是预先解析好的视图引用索引。若这里显示没有引用、而你确信某个视图用到了它，请先点工具栏的「重建引用索引」再查一次。
          <br/>
          字段计算：「关联取值」按引用模型ID与字段键精确匹配，可直接采信；被引用的模型删除、或匹配/取值字段改名后，这些计算字段会算不出值。
        </div>
      </div>
      <template #footer>
        <el-button type="primary" @click="refDialog.show = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="tsx" setup>
import {computed, h, onMounted, reactive, ref, watch} from "vue";
import {
  ElCheckbox,
  ElMessage,
  ElMessageBox,
  ElRadio,
  ElRadioGroup,
  type FormInstance,
  type FormRules
} from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import {ColumnProps, ProTableInstance} from "@/components/ProTable/interface";
import {bizDesignApi, TABLE_TYPE_FIELDS} from "@/api/modules/system/bizDesign";
import {bizModuleApi} from "@/api/modules/system/bizModule";
import {bizQueryPlanApi} from "@/api/modules/system/bizQueryPlan";
import {bizCalcApi} from "@/api/modules/system/bizCalc";
import {bizQueryScriptApi} from "@/api/modules/system/bizQueryScript";
import {apiConfig} from "@/api/modules/system/apiconfig";
import {datasourceApi} from "@/api/modules/system/datasource";
import {bizExtSourceApi} from "@/api/modules/system/bizExtSource";
import {
  CALC_EMPTY_POLICY_META,
  CALC_NUMERIC_FIELD_TYPES,
  CALC_ON_FAIL_META,
  CALC_ROUNDING_META,
  CALC_STORAGE_META,
  CALC_SUPPORTED_FIELD_TYPES,
  CALC_TYPE_META,
  calcDependencyKeys,
  compactCalcConfig,
  defaultCalcConfig,
  parseCalcConfig,
  serializeCalcConfig
} from "@/utils/bizCalcConfig";
import {deepClone} from "@/utils/dataUtil";
import {copy2Clipboard} from "@/utils/clipboard";
import {Icon} from "@iconify/vue/offline";
import IconHelp from "@/components/IconHelp/index.vue";
import ExpressionInput from "@/components/ExpressionInput/ExpressionInput.vue";
import { buildCalcFields, CALC_OPERATORS } from "@/utils/bizCalcExpression";
import type {DataModel} from "@/components/WorkflowEditor/types";
import {dyDictApi} from "@/api/modules/system/dict";
import ViewConfigDialog from "./viewConfigDialog.vue";
import CalcRefModelSelect, {type CalcRefModelNode} from "./CalcRefModelSelect.vue";

defineOptions({name: "BizDesignModel"});

const props = defineProps<{ businessId: string; moduleSystem?: boolean }>();

// 系统模块内数据模型只读：新增/编辑/删除/索引配置/同步数据库入口隐藏，引用查询与字段查看保留
const viewOnly = computed(() => props.moduleSystem === true);

const proTableRef = ref<ProTableInstance>();
const fieldFormRef = ref<FormInstance>();
const saving = ref(false);

// 模型列表
const modelList = ref<BizDataModel[]>([]);
// 字段表格查询参数（当前选中模型ID）
const initParam = reactive({modelId: ""});

// 选中模型变化同步给父级（「读取设置」分区需要当前模型ID）
const emits = defineEmits<{(e: "onModelChange", modelId: string): void}>();
watch(() => initParam.modelId, modelId => emits("onModelChange", modelId), {immediate: true});

// 字段表格请求：未选中模型时不请求后端（后端 modelId 为 Long，空字符串会绑定报错）
const getModelFieldListRequest = (params: any) => {
  if (!initParam.modelId) {
    return Promise.resolve({code: 200, msg: "success", title: undefined, data: []});
  }
  return bizDesignApi().getModelFieldList(params);
};

// 字段类型元数据（存储用英文值，显示用中文标签，类型定义见 @/components/WorkflowEditor/types.ts DataModel）
const fieldTypeMeta: { value: DataModel["type"]; label: string; tip: string }[] = [
  {value: "TEXT", label: "文本", tip: "需要设置最大长度，对应数据库varchar"},
  {
    value: "LONG_TEXT",
    label: "长文本",
    tip: "不需要设置长度，可存大量的文本内容，但是不能搜索该字段，对应数据库longtext、cblob等类型（不同数据库不一样）"
  },
  {value: "CODE", label: "编码", tip: "编码|数据字典，存的是JSON内容，数据库不支持JSON的则用长文本的类型"},
  {value: "BILL_NO", label: "单据号", tip: "系统自动生成的单据唯一编号"},
  {value: "INTEGER", label: "整数", tip: "后端对应的是int，不支持过大的数"},
  {value: "DECIMAL", label: "小数", tip: "需要设置小数位数"},
  {value: "DATE", label: "日期", tip: "对应后端LocalDate，不含时间"},
  {value: "TIME", label: "时间", tip: "对应后端LocalTime，不含日期"},
  {value: "DATETIME", label: "日期时间", tip: "对应后端LocalDateTime"},
  {value: "BOOLEAN", label: "布尔值", tip: "数据库中可用bit或者整数存储，非0表示true"},
  {value: "ID", label: "ID", tip: "数据库中表的主键，对应后端的Long"},
  {
    value: "ARRAY_MAX",
    label: "数组(max)",
    tip: "按JSON解析处理——写入自动序列化为JSON数组、读取自动反序列化为数组（不是按文本存取）；不限长度，但不可查询、不可建索引；数据量大时不要用数组(max)硬存，建议优先改用一对多的子表"
  },
  {
    value: "ARRAY_1000",
    label: "数组(1000)",
    tip: "按JSON解析处理——写入自动序列化为JSON数组、读取自动反序列化为数组（不是按文本存取）；固定长度1000个字符（约存45个19位ID），可查询；数据量大时建议改用一对多的子表"
  },
  {value: "OBJECT", label: "对象", tip: "其他表"}
];

// 不支持默认值的类型（默认值置空且不可编辑）
const NO_DEFAULT_VALUE_TYPES = ["BILL_NO", "ID", "ARRAY_MAX", "ARRAY_1000", "OBJECT"];
const noDefaultValue = computed(() => NO_DEFAULT_VALUE_TYPES.includes(state.form.type));

// 可加密存储的类型（与后端 BizDesignFieldConstants.ENCRYPTABLE_FIELD_TYPES 同口径）：仅文本族
const ENCRYPTABLE_TYPES = ["TEXT", "LONG_TEXT", "CODE"];

// 加密方式元数据（与后端 EncryptType 枚举同口径；tip 供 IconHelp 展示三种方式的能力差异）
const encryptTypeMeta: { value: "NONE" | "AES" | "TOKEN"; label: string; tip: string }[] = [
  {value: "NONE", label: "不加密", tip: "明文存储（默认），搜索与排序能力不受影响"},
  {value: "AES", label: "AES", tip: "密文约为明文4倍长；仅支持加密读写——不支持任何搜索条件与排序"},
  {value: "TOKEN", label: "Token", tip: "密文约为明文6倍长；支持等值查询与任意长度包含搜索，不支持排序与范围查询"}
];

// 平台加密列的方式显示名（AES / Token）
const platformEncryptLabel = computed(() => (state.form.platformEncryptType === "TOKEN" ? "Token" : "AES"));

// 加密方式说明（随当前选择切换，保存前告知能力边界；平台加密列走专用说明）
const encryptTypeTip = computed(() => {
  const platformType = state.form.platformEncryptType;
  if (platformType) {
    return platformType === "TOKEN"
        ? "平台加密列：平台自身以 Token 方式读写该列，仅支持 Token 加密或不加密；低代码读写自动加解密（展示明文），不支持排序与范围查询"
        : "平台加密列：平台自身以 AES 方式读写该列，仅支持 AES 加密或不加密；低代码读写自动加解密（展示明文），不支持搜索条件与排序";
  }
  switch (state.form.encryptType) {
    case "AES":
      return "AES 加密：仅支持加密读写，不支持任何搜索条件（含等值/包含/为空/不为空）与排序；密文约为明文4倍长，切换不处理存量数据";
    case "TOKEN":
      return "Token 加密：支持等值查询与任意长度包含搜索，不支持排序与范围查询；密文约为明文6倍长，切换不处理存量数据";
    default:
      return "写入自动加密、读取自动解密（变更日志保持明文）；加密密钥不可更换，切换方式不处理存量数据（需人工处理历史数据）";
  }
});

// 加密方式选项禁用判定（NONE 恒可选，与后端校验顺序同口径）：
// 平台加密列仅同源方式可选（异源会使低代码读写与平台自身口径分叉）；系统平台表模型未命中平台加密列的列禁止加密
// （列结构以真实表为准）；数据库视图未命中列放开人工选择（手写态无法自动识别，由配置者负责）
const isEncryptOptionDisabled = (value: string) => {
  if (value === "NONE") {
    return false;
  }
  // 外部只读模型不落平台库，加密由外部数据源自行负责
  if (isExternalModel.value) {
    return true;
  }
  if (!ENCRYPTABLE_TYPES.includes(state.form.type) || state.dialog.builtin) {
    return true;
  }
  if (state.form.platformEncryptType) {
    return value !== state.form.platformEncryptType;
  }
  return isSysTable.value;
};

// 下拉数据：数据字典 / 模块树 / 引用业务列表 / 引用主表模型列表
const dictList = ref<DictVO[]>([]);
const moduleList = ref<BizModule[]>([]);
const refBusinessList = ref<Business[]>([]);
const refMainModelList = ref<BizDataModel[]>([]);
// 被引用模型的按标识取数解析状态：不可用时禁止保存引用字段（与读取设置页的停用/未发布保持一致）
const refByIdsStatus = ref<BizQueryByIdsStatus | null>(null);
let refStatusSeq = 0;

// 全局强制不可删除的基础内置 fieldKey（与后端 BizDesignFieldConstants.BASIC_FIELD_KEYS 同口径：
// 物理表无条件内置列的字段行，其 fieldKey/类型被锁死防止列对应关系失效；名称/必填/默认值/排序/描述/隐藏仍可编辑）
const BASIC_FIELD_KEYS = [
  "id",
  "bill_no",
  "master_id",
  "comp_id",
  "create_time",
  "create_by",
  "create_ip",
  "update_time",
  "update_by",
  "update_ip",
  "deleted",
  "version",
  "sort_no"
];

// 当前选中的模型对象
const currentModel = computed(() => modelList.value.find(m => m.id === initParam.modelId));

// 导入自系统平台表的模型：可编辑既有列配置，但禁止新增/删除列、禁止反向同步表结构（结构对账唯一途径为「从表结构刷新」）
const isSysTable = computed(() => currentModel.value?.sysTable === true);

// 数据库视图模型判定：字段行由「生成/更新视图」按实际视图列对账维护，字段配置与索引均不可手动编辑
const isDbViewModel = computed(() => currentModel.value?.sourceType === "dbView");

// 外部只读模型判定：不建表、不可写，字段须填写外部列名映射外部源对象列；索引/同步/刷新等建表类入口全部不适用
const isExternalModel = computed(() => currentModel.value?.storageType === "EXTERNAL");

// 基础内置字段判定（用于删除保护）
const isBasicField = (fieldKey?: string) => BASIC_FIELD_KEYS.includes(fieldKey ?? "");

// 内置字段判定：模板播种的字段行带 builtIn 标记，物理无条件内置列（BASIC_FIELD_KEYS）没有标记但同属内置——
// 两者均不可删除，且除名称/必填/默认值/排序/描述/隐藏外的属性不可修改
const isBuiltinField = (row?: BizDataModelField) => row?.builtIn === true || isBasicField(row?.fieldKey);

// 内置字段 ID↔OBJECT 允许互转（后端同口径：物理列同为 bigint，转换伴随引用属性变化一并放行）：
// 当前类型为二者之一时类型下拉可编辑且选项仅此两项，OBJECT 引用属性同步放开，其余内置属性仍锁定
const builtinIdObjectSwap = computed(
    () => state.dialog.builtin && (state.form.type === "ID" || state.form.type === "OBJECT")
);
const builtinTypeLocked = computed(() => state.dialog.builtin && !builtinIdObjectSwap.value);
// 数据库视图模型字段行整体锁定类型及结构属性：仅字段名称/描述开放编辑（后端同口径校验）；
// 内置 ID↔OBJECT 互转沿用现有逻辑，不受视图锁影响
const typeLocked = computed(() => builtinTypeLocked.value || (state.dialog.dbView && !builtinIdObjectSwap.value));
const editableTypeOptions = computed(() =>
    builtinIdObjectSwap.value ? fieldTypeMeta.filter(item => item.value === "ID" || item.value === "OBJECT") : fieldTypeMeta
);

// 动态计算不可删除的 fieldKey 集合：基础字段 + 当前模型已勾选表类型所包含的字段
const protectedFieldKeys = computed(() => {
  const keys = new Set<string>(BASIC_FIELD_KEYS);
  for (const tableType of currentModel.value?.tableTypes ?? []) {
    for (const tpl of TABLE_TYPE_FIELDS[tableType] ?? []) {
      keys.add(tpl.fieldKey);
    }
  }
  return keys;
});

// 全部表类型模板字段名并集（与后端 ALL_TEMPLATE_FIELD_KEYS 同口径）
const ALL_TEMPLATE_FIELD_KEYS = new Set(
    Object.values(TABLE_TYPE_FIELDS).flatMap(tpls => tpls.map(tpl => tpl.fieldKey))
);

// 删除保护（与后端 isFieldDeletionProtected 同口径）：基础字段与当前勾选表类型的模板字段不可删；
// 模板字段在取消对应表类型后释放删除；其他来源的内置字段（如历史 compId 行）不随表类型释放
const isUndeletableField = (row: BizDataModelField) =>
    protectedFieldKeys.value.has(row.fieldKey) ||
    (row.builtIn === true && !ALL_TEMPLATE_FIELD_KEYS.has(row.fieldKey));

// 表类型可选项
const TABLE_TYPE_OPTIONS: { value: BizTableType; label: string; tip: string }[] = [
  {value: "BASE_ENTITY", label: "基础实体", tip: "对标后端的Entity类，会自动赋值相关辅助字段"},
  {value: "RESOURCE", label: "资源", tip: "增加了资源字段，查询数据时会自动根据用户的资源权限对数据进行筛选"},
  {
    value: "VERSION",
    label: "版本",
    tip: "增加了版本字段，一般用于乐观锁，后端不加锁，通过版本号来控制并发更新，更新数据时需要带上版本号，更新完后版本号会自动加1；勾选后工作流办理的并发修改会按版本号拦截冲突，未勾选也能新增工作流（并发修改以最后提交为准）"
  },
  {
    value: "TREE",
    label: "树型",
    tip: "增加了树形结构的相关字段（id、name、parent_id、sort、ancestors、enable），可自动将数据库中的列表型数据构建成前端需要的带children字段的树形数据"
  }
];

// 字段表格列配置：外部只读模型在字段标识后插入「外部列名」，明确与外部源对象列的映射关系
const columns = computed<ColumnProps<BizDataModelField>[]>(() => {
  const list: ColumnProps<BizDataModelField>[] = [
  {prop: "sort", label: "排序", width: 70},
  {prop: "name", label: "字段名称", minWidth: 120},
  {prop: "fieldKey", label: isExternalModel.value ? "字段标识" : "数据库字段名", minWidth: 120},
  {
    prop: "type",
    label: "字段类型",
    minWidth: 110,
    render: scope => <el-tag
        type="info">{fieldTypeMeta.find(m => m.value === scope.row.type)?.label ?? scope.row.type}</el-tag>
  },
  {
    prop: "length",
    label: "长度",
    width: 80,
    render: scope => (scope.row.type === "DECIMAL" ? `${scope.row.length ?? ""},${scope.row.scale ?? ""}` : String(scope.row.length ?? ""))
  },
  {
    prop: "required",
    label: "是否必填",
    width: 90,
    render: scope => <el-tag type={scope.row.required ? "danger" : "info"}>{scope.row.required ? "是" : "否"}</el-tag>
  },
  {
    prop: "hidden",
    label: "隐藏",
    width: 70,
    render: scope => <el-tag type={scope.row.hidden ? "warning" : "info"}>{scope.row.hidden ? "是" : "否"}</el-tag>
  },
  {
    prop: "encryptType",
    label: "加密",
    width: 80,
    render: scope => {
      if (scope.row.encryptType === "AES") {
        return <el-tag type="warning">AES</el-tag>;
      }
      if (scope.row.encryptType === "TOKEN") {
        return <el-tag type="success">Token</el-tag>;
      }
      return <el-tag type="info">否</el-tag>;
    }
  },
  {
    prop: "calcType",
    label: "计算",
    width: 80,
    render: scope => {
      if (!scope.row.calcEnabled) return <el-tag type="info">否</el-tag>;
      // 落库物化可参与筛选/排序/导出；读时计算仅展示，tag 色区分避免误配
      return scope.row.calcStorage === "READ_TIME"
          ? <el-tag type="warning">读时</el-tag>
          : <el-tag type="success">落库</el-tag>;
    }
  },
  {prop: "defaultValue", label: "默认值", minWidth: 100},
  {prop: "description", label: "描述", minWidth: 150, showOverflowTooltip: true},
  {
    prop: "operation",
    label: "操作",
    width: 120,
    fixed: "right",
    render: scope => (
        <>
          {/* 系统模块：编辑入口降级为只读查看（同一弹窗）；数据库视图模型：仅字段名称/描述可编辑；
              系统平台表模型放开列编辑但无删除入口 */}
          {viewOnly.value ? (
              <el-button class="minBtn" icon="View" link type="info" onClick={() => openFieldDialog(scope.row)}/>
          ) : (
              <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => openFieldDialog(scope.row)}/>
          )}
          {!isUndeletableField(scope.row) && !viewOnly.value && !isSysTable.value && !isDbViewModel.value && (
              <el-button class="minBtn" icon="Delete" link type="danger" onClick={() => deleteField(scope.row)}/>
          )}
          <el-tooltip content="查询该字段被哪些视图引用" effect="dark" placement="top">
            <el-button class="minBtn" icon="Share" link type="info" onClick={() => openRefDialog(scope.row)}/>
          </el-tooltip>
        </>
    )
  }
];
  if (isExternalModel.value) {
    list.splice(3, 0, {prop: "extColumn", label: "外部列名", minWidth: 120});
  }
  return list;
});

// 字段编辑对话框状态（readonly：系统模块内只读查看；builtin：内置字段，锁定属性禁用但限定属性可编辑；
// dbView：数据库视图模型字段，仅字段名称/描述可编辑）
const state = reactive<{ form: BizDataModelField; dialog: { show: boolean; title: string; readonly: boolean; builtin: boolean; dbView: boolean } }>({
  form: emptyField(),
  dialog: {show: false, title: "编辑字段", readonly: false, builtin: false, dbView: false}
});

// 编辑前的字段快照：保存时对比 hidden 是否由否变是，命中则弹引用提示（非阻断）
let editingOriginal: BizDataModelField | undefined;

// 加密方式基线：打开弹窗时记录当前值，每次确认切换后更新；取消时回滚到此值
let encryptTypeBaseline: "NONE" | "AES" | "TOKEN" = "NONE";

// 加密方式归一：存量行缺失或未知值按 NONE 读取（与后端 EncryptType.from 的容错口径一致）
const normalizeEncryptType = (value?: string): "NONE" | "AES" | "TOKEN" =>
    value === "AES" || value === "TOKEN" ? value : "NONE";

// 当前默认数据源允许的文本字段最大长度（随连接的数据库变化实时查询；查询失败不做前端限制，保存时后端仍会拦）
const textFieldLimit = ref<DialectTextFieldLimit>();

// 明文可填的最大长度：把方言上限按当前加密方式逆算回明文字符数，与后端 FieldEncryptor.columnLength 的膨胀口径同源
const textLengthMax = computed<number | undefined>(() => {
  const max = textFieldLimit.value?.maxLength;
  if (!max || max <= 0) return undefined;
  switch (normalizeEncryptType(state.form.encryptType)) {
    case "TOKEN":
      //密文 = 6 × 明文
      return Math.max(1, Math.floor(max / 6));
    case "AES": {
      //密文 = 4 × ceil((4 × 明文 + 28) / 3)，逆算后回验，避免边界舍入多放一位
      const limit = Math.floor((3 * Math.floor(max / 4) - 28) / 4);
      return limit >= 1 ? limit : 1;
    }
    default:
      return max;
  }
});

const textLimitTip = computed(() => {
  const limit = textFieldLimit.value;
  if (!limit) return "";
  const max = textLengthMax.value;
  if (!max) return limit.note ?? "";
  const unitName = limit.unit === "BYTE" ? "字节" : "字符";
  const base = `当前数据库：${limit.dialectName ?? "未识别"}，文本最大 ${limit.maxLength} ${unitName}`;
  return max === limit.maxLength ? base : `${base}；已按加密膨胀折算，明文最多可填 ${max} 字符`;
});

// 编码类型后端固定 500 字符封顶（先截断再折算加密膨胀，见 BizDataService.toColumn）
const CODE_LENGTH_MAX = 500;

// 最大长度输入框上限：编码取「500 与数据库/加密折算上限」的较小值，文本受数据库上限约束
const lengthFieldMax = computed<number | undefined>(() => {
  if (state.form.type !== "CODE") return textLengthMax.value;
  return textLengthMax.value ? Math.min(CODE_LENGTH_MAX, textLengthMax.value) : CODE_LENGTH_MAX;
});

// 最大长度说明：编码类型不填时按后端缺省 100 字符落库
const lengthFieldTip = computed(() => {
  if (state.form.type !== "CODE") return textLimitTip.value;
  const max = lengthFieldMax.value ?? CODE_LENGTH_MAX;
  const database = textLengthMax.value && textLengthMax.value < CODE_LENGTH_MAX
      ? `当前数据库/加密方式折算后最多 ${max} 字符`
      : `最多 ${max} 字符`;
  return `不填默认 100 字符；${database}`;
});

// 字段表单校验规则（根据当前字段类型动态追加条件必填项）
const fieldRules = computed<FormRules>(() => {
  const base: FormRules = {
    name: [{required: true, message: "请输入字段名称", trigger: "change"}],
    //与后端保存校验同口径（FIELD_KEY_PATTERN）：数据库字段名会直接落成物理列名，不合规则的值后端会拒，提前在前端拦下
    fieldKey: [
      {required: true, message: "请输入数据库字段名", trigger: "change"},
      {pattern: /^[A-Za-z][A-Za-z0-9_]{0,49}$/, message: "需字母开头，仅含字母/数字/下划线，最长50", trigger: "change"}
    ],
    type: [{required: true, message: "请选择字段类型", trigger: "change"}]
  };
  // 外部只读模型：字段必须填写外部列名，否则读取时无法定位源对象列（后端同口径拦截）
  if (isExternalModel.value) {
    base.extColumn = [{required: true, message: "请输入外部列名", trigger: "change"}];
  }
  if (state.form.type === "CODE") {
    base.dictId = [{required: true, message: "请选择数据字典", trigger: "change"}];
    //长度可选：不填按后端缺省 100 字符；上限与输入框同源（500 与数据库/加密折算上限取小）
    const max = lengthFieldMax.value;
    if (max) {
      base.length = [{max, message: `编码类型最多 ${max} 字符`, type: "number", trigger: "change"}];
    }
  }
  if (state.form.type === "TEXT") {
    base.length = [{required: true, message: "文本类型必须指定最大长度", type: "number", trigger: "change"}];
    //与后端保存校验同口径：上限取自当前数据库，加密字段先按膨胀口径折算成明文上限
    const max = textLengthMax.value;
    if (max) {
      base.length.push({max, message: `超出当前数据库允许的最大长度，明文最多 ${max} 字符`, type: "number", trigger: "change"});
    }
  }
  if (state.form.type === "DECIMAL") {
    base.length = [{required: true, message: "小数类型必须指定总长度", type: "number", trigger: "change"}];
    base.scale = [{required: true, message: "小数类型必须指定小数位数", type: "number", trigger: "change"}];
  }
  if (state.form.type === "OBJECT") {
    base.objectSource = [{required: true, message: "请选择数据模型来源", trigger: "change"}];
    if (state.form.objectSource === "other_module") {
      base.refModuleId = [{required: true, message: "请选择模块", trigger: "change"}];
      base.refBusinessId = [{required: true, message: "请选择业务", trigger: "change"}];
      base.refModelId = [{required: true, message: "请选择数据模型", trigger: "change"}];
    }
  }
  return base;
});

function emptyField(): BizDataModelField {
  return {
    id: "",
    modelId: "",
    name: "",
    fieldKey: "",
    extColumn: "",
    type: "TEXT",
    length: undefined,
    scale: undefined,
    required: false,
    derived: false,
    hidden: false,
    encryptType: "NONE",
    sort: 0,
    defaultValue: "",
    description: "",
    dictId: "",
    objectSource: "main",
    refModuleId: "",
    refBusinessId: "",
    refModelId: "",
    calcEnabled: false,
    calcType: "FORMULA",
    calcStorage: "MATERIALIZED",
    calcConfig: ""
  };
}

// ==================== 字段计算配置 ====================

/** 字段对话框宽度：开启计算后配置项较多，加宽避免标签与说明反复换行 */
const fieldDialogWidth = computed(() => (state.form.calcEnabled ? "820px" : "560px"));

/** 当前字段是否可配置计算：内置字段/数据库视图字段/外部只读模型由后端拒绝，类型须在可计算范围内 */
const calcConfigurable = computed(() => {
  if (state.dialog.builtin || state.dialog.dbView || isExternalModel.value) return false;
  return CALC_SUPPORTED_FIELD_TYPES.includes(state.form.type);
});

/** 数值型字段才配置精度/舍入/空值策略 */
const calcNumericField = computed(() => CALC_NUMERIC_FIELD_TYPES.includes(state.form.type));

/** 计算存储说明（随当前选择切换） */
const calcStorageTip = computed(() => CALC_STORAGE_META.find(item => item.value === state.form.calcStorage)?.tip ?? "");

/** 计算配置编辑态：字段行上是 JSON 文本，编辑时用对象，保存时序列化回写 */
const calcForm = reactive<BizCalcConfig>(defaultCalcConfig());
/** 本模型字段（依赖/匹配字段/请求映射的选项源，按需加载） */
const calcSelfFields = ref<BizDataModelField[]>([]);
/** 计算字段公式的字段候选：本模型字段（排除自身）+ $user/$userName/$now */
const calcExpressionFields = computed(() => buildCalcFields(calcSelfFields.value, state.form.fieldKey));
/** 引用模型字段（关联取值的匹配/取值字段选项源） */
const calcRefFields = ref<BizDataModelField[]>([]);
/** 已发布的计算脚本 */
const calcScriptOptions = ref<QueryScriptVO[]>([]);
let calcScriptLoaded = false;
/** 接口配置选项 */
const calcApiOptions = ref<LabelValue[]>([]);
let calcApiLoaded = false;
/** 外部取值的请求映射（编辑态行，保存时回写 requestFields） */
const externalFieldRows = ref<{ requestKey: string; fieldKey: string }[]>([]);

// ==================== 关联取值的引用模型候选树（全平台：模块 → 业务 → 模型） ====================

/** 引用模型候选树：只列主表模型，无模型的业务、无业务的模块剔除 */
const calcRefTree = ref<CalcRefModelNode[]>([]);
const calcRefTreeLoading = ref(false);
/** 树已加载（失败不置位，下次触发重拉） */
const calcRefTreeLoaded = ref(false);
/** 拉取中的任务：并发触发共用同一次请求 */
let calcRefTreeTask: Promise<void> | null = null;

/** 排序：先排序号后名称 */
const sortBySortAndName = (a: {sort?: number; name: string}, b: {sort?: number; name: string}) =>
    (a.sort ?? 0) - (b.sort ?? 0) || a.name.localeCompare(b.name, "zh-CN");

/** 拉取模块/业务/模型三个平面数据源并拼成树 */
const buildCalcRefTree = async () => {
  const [moduleRes, businessRes, modelRes] = await Promise.all([
    bizModuleApi().getModuleList(),
    bizModuleApi().getBusinessList({}),
    bizDesignApi().getAllDataModelList()
  ]);
  const models = (modelRes.data ?? []).filter(m => m.modelType === "main");
  const modelsByBusiness = new Map<string, BizDataModelListItem[]>();
  models.forEach(model => {
    const list = modelsByBusiness.get(model.businessId) ?? [];
    list.push(model);
    modelsByBusiness.set(model.businessId, list);
  });
  const businessesByModule = new Map<string, Business[]>();
  (businessRes.data ?? []).forEach(business => {
    if (!modelsByBusiness.get(business.id)?.length) return;
    const list = businessesByModule.get(business.moduleId) ?? [];
    list.push(business);
    businessesByModule.set(business.moduleId, list);
  });
  calcRefTree.value = (moduleRes.data ?? [])
      .filter(module => businessesByModule.has(module.id))
      .sort(sortBySortAndName)
      .map(module => ({
        value: `m:${module.id}`,
        nodeType: "module" as const,
        label: module.name,
        disabled: true,
        searchText: module.name.toLowerCase(),
        children: (businessesByModule.get(module.id) ?? [])
            .sort(sortBySortAndName)
            .map(business => ({
              value: `b:${business.id}`,
              nodeType: "business" as const,
              label: business.name,
              disabled: true,
              searchText: `${module.name}${business.name}`.toLowerCase(),
              children: [...(modelsByBusiness.get(business.id) ?? [])]
                  .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))
                  .map(model => ({
                    value: model.id,
                    nodeType: "model" as const,
                    label: `${model.name}（${business.name}）`,
                    searchText: `${module.name}${business.name}${model.name}${model.code}`.toLowerCase()
                  }))
            }))
      }));
};

/** 按需加载引用模型候选树 */
const ensureCalcRefTree = () => {
  if (calcRefTreeLoaded.value) return Promise.resolve();
  if (calcRefTreeTask) return calcRefTreeTask;
  calcRefTreeLoading.value = true;
  calcRefTreeTask = buildCalcRefTree()
      .then(() => {
        calcRefTreeLoaded.value = true;
      })
      // 失败提示由全局拦截器统一弹出；不置缓存标记，下次触发重试
      .catch(() => {
      })
      .finally(() => {
        calcRefTreeLoading.value = false;
        calcRefTreeTask = null;
      });
  return calcRefTreeTask;
};

/** 模型增删改后让候选树下次按需重拉 */
const invalidateCalcRefTree = () => (calcRefTreeLoaded.value = false);

/** 引用模型是否仍在候选树中（候选树未加载时不判定，避免误拦） */
const isCalcRefModelAvailable = (modelId: string) => {
  if (!calcRefTreeLoaded.value) return true;
  return calcRefTree.value.some(module =>
      (module.children ?? []).some(business =>
          (business.children ?? []).some(model => model.value === modelId)
      )
  );
};

/** 按需加载本模型字段 */
const ensureCalcSelfFields = () => {
  if (calcSelfFields.value.length || !state.form.modelId) return;
  bizDesignApi()
      .getModelFieldList({modelId: state.form.modelId})
      .then(res => (calcSelfFields.value = res.data ?? []));
};

/** 按需加载引用模型字段 */
const loadCalcRefFields = () => {
  const modelId = calcForm.refModelId;
  if (!modelId) {
    calcRefFields.value = [];
    return;
  }
  bizDesignApi()
      .getModelFieldList({modelId})
      .then(res => (calcRefFields.value = res.data ?? []));
};

/** 按需加载计算脚本选项：只保留已发布过版本的脚本（未发布的字段绑定会被后端拒绝） */
const ensureCalcScriptOptions = () => {
  if (calcScriptLoaded) return;
  calcScriptLoaded = true;
  bizQueryScriptApi()
      .getPageList({pageNum: 1, pageSize: 200, scene: "CALC"})
      .then(res => (calcScriptOptions.value = (res.data?.data ?? []).filter(s => (s.currentVersion ?? 0) > 0)))
      .catch(() => (calcScriptLoaded = false));
};

/** 按需加载接口配置选项 */
const ensureCalcApiOptions = () => {
  if (calcApiLoaded) return;
  calcApiLoaded = true;
  apiConfig()
      .getLabelValueList()
      .then(res => (calcApiOptions.value = res.data ?? []))
      .catch(() => (calcApiLoaded = false));
};

/** 回写外部取值的请求映射行 → calcForm.requestFields */
const syncExternalFieldRows = () => {
  const map: Record<string, string> = {};
  for (const row of externalFieldRows.value) {
    if (row.requestKey && row.fieldKey) map[row.requestKey] = row.fieldKey;
  }
  calcForm.requestFields = Object.keys(map).length ? map : undefined;
};

/** 载入字段的计算配置到编辑态（新增字段用默认值） */
const resetCalcEditor = (row?: BizDataModelField) => {
  calcSelfFields.value = [];
  calcRefFields.value = [];
  externalFieldRows.value = [];
  // reactive 对象不会被整体替换：先清空旧键，避免上一个字段的配置残留
  Object.keys(calcForm).forEach(key => delete (calcForm as Record<string, unknown>)[key]);
  Object.assign(calcForm, row?.calcEnabled ? parseCalcConfig(row.calcConfig) : defaultCalcConfig());
  externalFieldRows.value = Object.entries(calcForm.requestFields ?? {}).map(([requestKey, fieldKey]) => ({
    requestKey,
    fieldKey
  }));
  if (row?.calcEnabled) {
    ensureCalcSelfFields();
    if (row.calcType === "LOOKUP") {
      ensureCalcRefTree();
      loadCalcRefFields();
    }
    if (row.calcType === "SCRIPT") ensureCalcScriptOptions();
    if (row.calcType === "EXTERNAL") ensureCalcApiOptions();
  }
};

/** 开启计算时补齐默认值与选项 */
const onCalcEnabledChange = (enabled: string | number | boolean) => {
  if (!enabled) return;
  state.form.calcType ||= "FORMULA";
  state.form.calcStorage ||= "MATERIALIZED";
  ensureCalcSelfFields();
  onCalcTypeChange(state.form.calcType);
};

/** 切换计算方式：按方式加载各自的选项源 */
const onCalcTypeChange = (type: BizCalcType) => {
  ensureCalcSelfFields();
  if (type === "LOOKUP") {
    ensureCalcRefTree();
    loadCalcRefFields();
  }
  if (type === "SCRIPT") ensureCalcScriptOptions();
  if (type === "EXTERNAL") ensureCalcApiOptions();
};

/** 切换引用模型：清空上一个模型的字段选择并重新加载 */
const onCalcRefModelChange = () => {
  calcForm.refMatchField = "";
  calcForm.valueField = "";
  loadCalcRefFields();
};

const addExternalFieldRow = () => externalFieldRows.value.push({requestKey: "", fieldKey: ""});
const removeExternalFieldRow = (index: number) => externalFieldRows.value.splice(index, 1);

/**
 * 计算配置前端预检：只拦最直观的缺项，完整校验（变量存在性/引用有效性/脚本发布态/依赖环）由后端保存期执行。
 *
 * @returns 错误提示；通过返回 null
 */
const validateCalcForm = (): string | null => {
  if (!state.form.calcEnabled) return null;
  switch (state.form.calcType) {
    case "FORMULA":
      if (!calcForm.expression?.trim()) return "请填写公式表达式";
      return null;
    case "LOOKUP":
      if (!calcForm.refModelId) return "请选择引用数据模型";
      if (!isCalcRefModelAvailable(calcForm.refModelId)) return "原引用模型已不存在，请重新选择";
      if (!calcForm.matchField) return "请选择本模型匹配字段";
      if (!calcForm.refMatchField) return "请选择引用模型匹配字段";
      if (!calcForm.valueField) return "请选择取值字段";
      return null;
    case "EXTERNAL":
      if (!calcForm.apiId) return "请选择外部接口";
      return null;
    case "SCRIPT":
      if (!calcForm.scriptId) return "请选择取值脚本";
      return null;
    default:
      return "请选择计算方式";
  }
};

// ==================== 计算字段试算 ====================

const calcTrial = reactive({
  show: false,
  loading: false,
  inputs: {} as Record<string, any>,
  values: [] as BizCalcValue[],
  error: "",
  costMs: 0
});

/** 试算输入项：当前字段的依赖字段（公式变量 / 显式依赖 / 关联匹配字段） */
const calcTrialInputKeys = computed(() =>
    calcDependencyKeys(calcForm, state.form.calcType).filter(key => key !== state.form.fieldKey)
);

/** 依赖字段显示名 */
const calcFieldLabel = (fieldKey: string) => {
  const field = calcSelfFields.value.find(f => f.fieldKey === fieldKey);
  return field ? `${field.name}（${field.fieldKey}）` : fieldKey;
};

/** 试算值展示：对象/数组转 JSON，空值显示「空」 */
const formatCalcValue = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "空";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/** 试算入参按字段类型归一：数值转 number、布尔转 boolean，避免公式把字符串当文本参与运算 */
const normalizeCalcInput = (fieldKey: string, raw: any) => {
  const type = calcSelfFields.value.find(f => f.fieldKey === fieldKey)?.type;
  if (type === "INTEGER" || type === "DECIMAL") {
    const num = Number(raw);
    return Number.isNaN(num) ? raw : num;
  }
  if (type === "BOOLEAN") return raw === true || raw === "true" || raw === "1" || raw === 1;
  return raw;
};

const openCalcTrial = () => {
  ensureCalcSelfFields();
  calcTrial.inputs = {};
  calcTrial.values = [];
  calcTrial.error = "";
  calcTrial.costMs = 0;
  calcTrial.show = true;
};

const runCalcTrial = () => {
  if (!state.form.id) {
    ElMessage.warning("请先保存字段再试算");
    return;
  }
  const data: Record<string, any> = {};
  for (const key of calcTrialInputKeys.value) {
    const raw = calcTrial.inputs[key];
    if (raw === undefined || raw === null || raw === "") continue;
    data[key] = normalizeCalcInput(key, raw);
  }
  calcTrial.loading = true;
  calcTrial.error = "";
  bizCalcApi()
      .preview({modelId: state.form.modelId, data, fields: [state.form.fieldKey]})
      .then(res => {
        calcTrial.values = res.data?.items ?? [];
        calcTrial.costMs = res.data?.costMs ?? 0;
      })
      .catch((e: any) => (calcTrial.error = e?.msg || "试算失败"))
      .finally(() => (calcTrial.loading = false));
};

// 加载数据模型列表
const loadModelList = () => {
  bizDesignApi()
      .getDataModelList(props.businessId)
      .then(res => {
        modelList.value = res.data;
        // 默认选中第一个模型
        if (modelList.value.length && !initParam.modelId) {
          initParam.modelId = modelList.value[0].id;
        }
        loadSyncState();
      });
};

// 是否存在未同步变更：模型ID → true 需要同步（表未建/缺列/列类型差异/孤儿列，按钮与列表红点口径）/ false 已同步
const syncStateMap = ref<Record<string, boolean>>({});

// 查询各模型的同步状态（独立接口：模型列表接口带 1 小时缓存，状态必须实时）
const loadSyncState = () => {
  const ids = modelList.value.map(m => m.id);
  if (!ids.length) {
    syncStateMap.value = {};
    return;
  }
  bizDesignApi()
      .getModelSyncState(ids)
      .then(res => {
        const map: Record<string, boolean> = {};
        res.data.forEach(item => (map[item.modelId] = item.needSync));
        syncStateMap.value = map;
      });
};

// 选中模型，刷新右侧字段表格
const onSelectModel = (model: BizDataModel) => {
  initParam.modelId = model.id;
};

// ===================== 新增模型 =====================

const modelFormRef = ref<FormInstance>();
const modelSaving = ref(false);
const modelDialog = reactive({show: false});

/** 模型弹窗表单：外部源配置与模型同表单编辑（支持嵌套校验），保存时再拆分到各自接口 */
type ModelForm = BizDataModel & { extSource: BizExtSource };

/** 外部源配置默认值：外部模型恒只读，readOnly 仅作载荷兜底，后端强制 */
const defaultExtSource = (modelId: string): BizExtSource => ({
  modelId,
  datasourceId: "",
  objectType: "TABLE",
  objectName: "",
  tenantColumn: "",
  readOnly: true
});

const initModelForm = (): ModelForm => ({
  id: "",
  businessId: props.businessId,
  name: "",
  code: "",
  sourceType: "table",
  storageType: "LOCAL",
  modelType: "main",
  mainModelId: "",
  relation: undefined,
  tableTypes: [],
  viewConfig: undefined,
  viewSql: "",
  viewSyncedSql: undefined,
  sharedRowVisible: false,
  description: "",
  extSource: defaultExtSource("")
});

const modelForm = reactive<ModelForm>(initModelForm());

// 动态数据源候选（外部只读模型读取走所选连接池）：弹窗切到外部时懒加载一次
const datasourceOptions = ref<DataSource[]>([]);
let datasourceLoaded = false;
const ensureDatasourceOptions = () => {
  if (datasourceLoaded) return;
  datasourceLoaded = true;
  datasourceApi()
      .getList()
      .then(res => (datasourceOptions.value = res.data ?? []))
      .catch(() => (datasourceLoaded = false));
};

// 下拉展示项：名称+数据库类型，停用的数据源保留但禁选（便于识别历史配置）
const datasourceSelectOptions = computed(() =>
    datasourceOptions.value
        .filter(item => !!item.id)
        .map(item => ({
          id: item.id as string,
          label: `${item.name}（${item.dbType}）`,
          enable: item.enable
        }))
);

// 主表唯一，不论数据来源（物理表/数据库视图）；编辑时排除自身
const hasMainModel = computed(
    () => modelList.value.some(m => m.modelType === "main" && m.id !== modelForm.id)
);

// 模型弹窗内当前是否为数据库视图来源
const isViewSource = computed(() => modelForm.sourceType === "dbView");

// 模型弹窗内当前是否为外部只读数据源：隐藏平台建表/视图配置，改用外部源配置
const isExternalModelForm = computed(() => modelForm.storageType === "EXTERNAL");

// 当前业务是否租户/公司隔离（决定「平台共享行」开关是否展示）
const businessCrossCompany = ref(false);

const modelRules = computed<FormRules>(() => {
  const rules: FormRules = {
    name: [{required: true, message: "请输入模型名称", trigger: "blur"}],
    code: [{
      required: true,
      message: isExternalModelForm.value ? "请输入模型编码" : "请输入数据库表名",
      trigger: "blur"
    }],
    modelType: [{required: true, message: "请选择模型类型", trigger: "change"}],
    relation: [{required: true, message: "请选择关联关系", trigger: "change"}]
  };
  // 外部源必填项：数据源决定连接池，对象名决定读取的源对象（后端同口径校验）
  if (isExternalModelForm.value) {
    rules["extSource.datasourceId"] = [{required: true, message: "请选择外部数据源", trigger: "change"}];
    rules["extSource.objectName"] = [{required: true, message: "请输入外部对象名", trigger: "blur"}];
  }
  return rules;
});

// 打开新增模型对话框（默认类型：无主表时为主表，已有主表时为子表）
const openModelDialog = () => {
  Object.assign(modelForm, initModelForm());
  modelForm.modelType = hasMainModel.value ? "sub" : "main";
  modelForm.extSource = defaultExtSource("");
  modelDialog.show = true;
};

/** 外部源配置回填：模型列表未带 extSource 时按模型ID单独读取 */
const loadExtSource = (modelId: string) => {
  bizExtSourceApi()
      .get(modelId)
      .then(res => {
        if (res.data) Object.assign(modelForm.extSource, res.data);
      })
      .catch(() => {
        // 失败提示由全局拦截器统一弹出
      });
};

// 打开编辑模型对话框
const openEditModel = (model: BizDataModel) => {
  const cloned = deepClone(model);
  // 外部源配置单独维护，不进模型表单载荷
  delete cloned.extSource;
  Object.assign(modelForm, initModelForm(), cloned);
  // 历史模型无 sourceType/storageType，展示为物理表/平台库（后端口径：空即 table/LOCAL）
  modelForm.sourceType = model.sourceType ?? "table";
  modelForm.storageType = model.storageType ?? "LOCAL";
  modelForm.extSource = deepClone(model.extSource) ?? defaultExtSource(model.id);
  modelForm.extSource.modelId = model.id;
  if (isExternalModelForm.value) {
    ensureDatasourceOptions();
    if (!model.extSource) loadExtSource(model.id);
  }
  modelDialog.show = true;
};

// 数据来源切换：视图无表类型概念，切到视图清掉表类型残留（模型类型保留用户所选）；切回物理表时清掉视图定义残留
const onSourceTypeChange = (value: string | number | boolean | undefined) => {
  if (value === "dbView") {
    modelForm.tableTypes = [];
  } else {
    modelForm.viewConfig = undefined;
    modelForm.viewSql = "";
    modelForm.sharedRowVisible = false;
  }
};

// 存储类型切换：外部模型没有平台表/视图概念，切到外部时清空建表配置并重置外部源；切回平台库时清空外部源
const onStorageTypeChange = (value: string | number | boolean | undefined) => {
  if (value === "EXTERNAL") {
    ensureDatasourceOptions();
    modelForm.sourceType = "table";
    modelForm.tableTypes = [];
    modelForm.viewConfig = undefined;
    modelForm.viewSql = "";
    modelForm.viewSyncedSql = undefined;
    modelForm.sharedRowVisible = false;
    modelForm.extSource = defaultExtSource(modelForm.id);
  } else {
    modelForm.extSource = defaultExtSource("");
  }
};

// 视图定义对话框：打开时带入当前表单的视图定义（深拷贝隔离），确认后写回
const viewConfigDialogRef = ref<InstanceType<typeof ViewConfigDialog>>();
const openViewConfigDialog = () => {
  viewConfigDialogRef.value?.open(
      {viewConfig: deepClone(modelForm.viewConfig), viewSql: modelForm.viewSql ?? ""},
      modelForm.code,
      modelForm.modelType
  );
};
const onViewConfigConfirm = (result: { viewConfig?: ViewConfig; viewSql: string }) => {
  modelForm.viewConfig = result.viewConfig;
  modelForm.viewSql = result.viewSql;
};

// 字段计算引用名单：引用方模型.字段（最多列 3 个）
const calcRefNames = (list: ModelRefView[]) =>
    `${list.slice(0, 3).map(ref => `${ref.sourceModelName}.${ref.sourceFieldKey}`).join("，")}${list.length > 3 ? " 等" : ""}`;

// 删除模型：先预检明细表与视图/工作流/字段计算引用，存在则弹明细并阻止；全部通过才进入删除确认
const deleteModel = (model: BizDataModel) => {
  const subs = modelList.value.filter(m => m.modelType === "sub" && m.mainModelId === model.id);
  if (subs.length) {
    ElMessageBox.alert(`主表【${model.name}】下存在明细表【${subs.map(m => m.name).join("、")}】，请先删除明细表后再删除主表。`, "无法删除", {
      confirmButtonText: "知道了",
      type: "warning"
    }).catch(() => {
    });
    return;
  }
  bizDesignApi()
      .getModelReferences(model.id)
      .then(res => {
        const refs = res.data ?? [];
        if (!refs.length) {
          confirmDeleteModel(model);
          return;
        }
        const views = refs.filter(ref => ref.refKind !== "workflow" && ref.refKind !== "calc");
        const workflows = refs.filter(ref => ref.refKind === "workflow");
        const calcs = refs.filter(ref => ref.refKind === "calc");
        //名单内部用逗号、两类之间用顿号，避免两层分隔符混在一起读不通
        const names = (list: ModelRefView[]) =>
            `${list.slice(0, 3).map(ref => ref.viewName).join("，")}${list.length > 3 ? " 等" : ""}`;
        const parts: string[] = [];
        if (views.length) {
          parts.push(`${views.length} 个视图（${names(views)}）`);
        }
        if (workflows.length) {
          parts.push(`${workflows.length} 个工作流（${names(workflows)}）`);
        }
        if (calcs.length) {
          parts.push(`${calcs.length} 处字段计算配置（${calcRefNames(calcs)}）`);
        }
        ElMessageBox.alert(
            `模型【${model.name}】被 ${parts.join("、")}引用，删除后它们将取不到该模型的数据。请先解除相关引用后再删除。`,
            "无法删除",
            {confirmButtonText: "知道了", type: "warning"}
        ).catch(() => {
        });
      });
};

// 预检通过后的删除确认（级联删除其下字段；必须选择数据表的处理方式，未选时确定被拦截，取消/关闭则放弃）
const confirmDeleteModel = (model: BizDataModel) => {
  // 外部只读模型只删平台配置，不碰外部数据源中的表/视图
  if (model.storageType === "EXTERNAL") {
    ElMessageBox.confirm(
        `确定删除外部只读模型【${model.name}】？其下所有字段配置将一并删除，外部数据源中的表/视图不受影响。`,
        "警告",
        {
          confirmButtonText: "确定",
          cancelButtonText: "取消",
          type: "warning",
          confirmButtonClass: "el-button--danger"
        }
    ).then(() => deleteModelRecord(model, false)).catch(() => {
    });
    return;
  }
  const dropTable = ref<boolean | string | number>();
  ElMessageBox({
    title: "警告",
    message: h(() =>
        h("div", {style: "line-height: 1.8"}, [
          h("p", {}, `确定删除模型【${model.name}】？其下所有字段将一并删除。`),
          h("p", {style: "margin-bottom: 8px"}, "请选择数据表的处理方式："),
          h(ElRadioGroup, {
            modelValue: dropTable.value ?? "",
            "onUpdate:modelValue": v => (dropTable.value = v)
          }, () => [
            h(ElRadio, {
              value: true,
              style: "display: flex; margin-right: 0"
            }, () =>
                model.sourceType === "dbView" ? "删除模型并删除数据库视图" : "删除模型并删除数据库表（表内数据不可恢复）"),
            h(ElRadio, {value: false, style: "display: flex; margin-right: 0"}, () =>
                model.sourceType === "dbView" ? "仅删除模型（保留数据库视图）" : "仅删除模型（保留数据库表）")
          ])
        ])
    ),
    showCancelButton: true,
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    confirmButtonClass: "el-button--danger",
    type: "warning",
    beforeClose: (action, _instance, done) => {
      if (action === "confirm" && dropTable.value === undefined) {
        ElMessage.warning("请先选择数据表的处理方式");
        return;
      }
      done();
    }
  }).then(() => {
    deleteModelRecord(model, dropTable.value as boolean);
  }).catch(() => {
  });
};

// 删除模型记录并刷新列表（外部模型 dropTable 恒为 false，不删除外部对象）
const deleteModelRecord = (model: BizDataModel, dropTable: boolean) => {
  const wasSelected = initParam.modelId === model.id;
  bizDesignApi()
      .deleteDataModel(model.id, dropTable)
      .then(() => {
        ElMessage.success("删除成功！");
        invalidateCalcRefTree();
        if (wasSelected) initParam.modelId = "";
        loadModelList();
        if (!wasSelected) proTableRef.value?.getTableList();
      });
};

/** 从保存响应中提取模型ID（后端可能回传 ID 或模型对象，兼容两种口径） */
const extractModelId = (data: unknown): string => {
  if (typeof data === "string" || typeof data === "number") return String(data);
  if (data && typeof data === "object" && "id" in data) {
    const value = (data as { id?: unknown }).id;
    return value === undefined || value === null ? "" : String(value);
  }
  return "";
};

/** 新建响应无ID时，重拉模型列表按编码兜底定位（外部源配置必须挂到模型ID上） */
const findModelIdByCode = async (code: string): Promise<string> => {
  const { data } = await bizDesignApi().getDataModelList(props.businessId);
  modelList.value = data;
  return data.find(m => m.code === code)?.id ?? "";
};

/** 保存外部源配置：模型保存成功后再独立保存（失败提示由全局拦截器统一弹出） */
const saveExtSource = async (savedId: string) => {
  const source = deepClone(modelForm.extSource);
  source.modelId = savedId || modelForm.id || (await findModelIdByCode(modelForm.code));
  if (!source.modelId) {
    ElMessage.warning("模型已保存，但未能定位模型ID，外部源配置可能未保存，请重新编辑模型确认");
    return;
  }
  await bizExtSourceApi().save(source);
};

// 保存模型
const saveModel = () => {
  modelFormRef.value?.validate(valid => {
    if (!valid) return;
    const external = isExternalModelForm.value;
    // 主表唯一，不论数据来源（物理表/数据库视图/外部数据源）
    if (modelForm.modelType === "main" && hasMainModel.value) {
      ElMessage.warning("模型列表中只允许存在一个主表");
      return;
    }
    if (!external && isViewSource.value && !modelForm.viewConfig && !modelForm.viewSql) {
      ElMessage.warning("请先点击「配置视图定义」完成视图定义");
      return;
    }
    modelSaving.value = true;
    // 外部源配置独立保存，不进模型载荷；存储类型随模型提交
    const payload: BizDataModel = deepClone(modelForm);
    delete payload.extSource;
    if (external) {
      // 外部模型无平台表/视图概念：不携带任何建表配置残留
      payload.sourceType = "table";
      payload.tableTypes = [];
      payload.viewConfig = undefined;
      payload.viewSql = "";
      payload.viewSyncedSql = undefined;
      payload.sharedRowVisible = false;
    } else if (isViewSource.value) {
      // 视图模型无表类型概念；主/子类型与挂接关系随用户所选提交（后端同口径）
      payload.tableTypes = [];
    } else {
      // 物理表模型不携带视图定义，防止残留字段随载荷提交
      payload.viewConfig = undefined;
      payload.viewSql = "";
      payload.viewSyncedSql = undefined;
      payload.sharedRowVisible = false;
    }
    if (payload.modelType === "main") {
      payload.mainModelId = "";
      payload.relation = undefined;
    } else {
      // 子表挂接业务唯一主表（物理表或数据库视图均可），自动挂接，无需用户选择
      const mainModel = modelList.value.find(m => m.modelType === "main");
      if (!mainModel) {
        ElMessage.warning("未找到当前业务的主表，无法保存明细表");
        modelSaving.value = false;
        return;
      }
      payload.mainModelId = mainModel.id;
    }
    bizDesignApi()
        .addOrUpdateDataModel(payload)
        .then(res => {
          ElMessage.success(modelForm.id ? "保存成功！" : "新增成功！");
          invalidateCalcRefTree();
          modelDialog.show = false;
          loadModelList();
          // 编辑模型时可能因表类型变更自动补充了字段，刷新字段表格
          if (initParam.modelId === payload.id) proTableRef.value?.getTableList();
          // 外部源配置依赖模型ID：模型保存成功后再独立保存，失败由全局拦截器提示
          if (external) {
            saveExtSource(extractModelId(res.data)).catch(() => {
              // 失败提示由全局拦截器统一弹出
            });
          }
        })
        .finally(() => (modelSaving.value = false));
  });
};

// ===================== 从已有数据库表导入 =====================

const importDialog = reactive({show: false, loading: false});
const importSaving = ref(false);
const importTables = ref<ImportTableItem[]>([]);
const importFilter = ref("");

const importFormRef = ref<FormInstance>();
const importForm = reactive<DataModelImportPayload>({
  businessId: "",
  tableName: "",
  modelName: "",
  modelType: "main",
  relation: undefined,
  description: ""
});

const importRules = reactive<FormRules>({
  modelName: [{required: true, message: "请输入模型名称", trigger: "blur"}],
  modelType: [{required: true, message: "请选择模型类型", trigger: "change"}],
  relation: [{required: true, message: "请选择关联关系", trigger: "change"}]
});

// 模板内禁用 as 断言（WebStorm 会报 TS 语法错误），el-table 插槽行类型在此统一收口
const toImportRow = (row: unknown): ImportTableItem => row as ImportTableItem;

const importTableRows = computed(() => {
  const kw = importFilter.value.trim().toLowerCase();
  if (!kw) return importTables.value;
  return importTables.value.filter(
      t => t.tableName.toLowerCase().includes(kw) || (t.tableComment ?? "").toLowerCase().includes(kw)
  );
});

// 已绑定表整行禁点：row-class-name 置灰，current-change 里再兜底拦一次（键盘/编程式选中不经过 CSS）
const importRowClassName = (arg: {row: unknown}) => (toImportRow(arg.row).bound ? "import-row-bound" : "");

const onImportTableSelect = (row: unknown) => {
  const table = row ? toImportRow(row) : undefined;
  if (!table || table.bound) return;
  importForm.tableName = table.tableName;
  // 模型名称预填表名，可改
  importForm.modelName = table.tableName;
};

// 打开导入对话框：加载默认数据源的用户表清单（模型类型默认值与新增模型对话框同规则）
const openImportDialog = () => {
  importFilter.value = "";
  importTables.value = [];
  Object.assign(importForm, {
    businessId: props.businessId,
    tableName: "",
    modelName: "",
    modelType: hasMainModel.value ? "sub" : "main",
    relation: undefined,
    description: ""
  });
  importDialog.show = true;
  importDialog.loading = true;
  bizDesignApi()
      .listImportTables()
      .then(res => (importTables.value = res.data))
      .finally(() => (importDialog.loading = false));
};

// 执行导入：成功后关双弹窗、刷新模型列表并预选中新模型（同步红点会提示补齐平台必需列）
const confirmImport = () => {
  importFormRef.value?.validate(valid => {
    if (!valid) return;
    importSaving.value = true;
    bizDesignApi()
        .importDataModelFromTable(importForm)
        .then(res => {
          ElMessage.success("导入完成，请检查字段后点击「同步到数据库」补齐平台必需列");
          invalidateCalcRefTree();
          importDialog.show = false;
          modelDialog.show = false;
          if (res.data) initParam.modelId = res.data;
          loadModelList();
        })
        .finally(() => (importSaving.value = false));
  });
};

// ===================== 物理表同步 / 索引 =====================

/** 索引编辑行：autoName 为自动生成的建议索引名，仅前端用于判断名称是否被手工改过，保存时不外传 */
type IndexRow = ModelIndex & { autoName?: string };

// 模板内禁用 as 断言（WebStorm 会报 TS 语法错误），el-table 插槽行类型在此统一收口
const toIndexRow = (row: unknown): IndexRow => row as IndexRow;

// 与后端 BizDesignService.MAX_INDEX_COUNT / INDEX_NAME_PATTERN 保持一致
const MAX_INDEX_COUNT = 20;
const INDEX_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,62}$/;

const indexDialog = reactive({show: false, loading: false});
const indexSaving = ref(false);
const indexRows = ref<IndexRow[]>([]);
const columnOptions = ref<ModelColumn[]>([]);
/** 当前默认数据源的索引能力：只作判定依据展示，可行性全部由后端判定 */
const indexCapability = ref<DialectIndexCapability>();

const syncing = ref(false);
const syncDialog = reactive({show: false});
const syncResult = ref<ModelSyncResult>();

const indexSqlText = computed(() => (syncResult.value?.indexSqls ?? []).map(sql => `${sql};`).join("\n"));
const unverifiedIndexSqlText = computed(() => (syncResult.value?.unverifiedIndexSqls ?? []).map(sql => `${sql};`).join("\n"));
const columnSqlText = computed(() => (syncResult.value?.columnSqls ?? []).map(sql => `${sql};`).join("\n"));

// 同步结果顶部提示：表已存在时注明本次自动执行的字符串列扩容（字符串扩容无损、同步时直接执行）
const syncAlertTitle = computed(() => {
  const result = syncResult.value;
  if (!result) {
    return "";
  }
  if (result.tableCreated) {
    return `已创建物理表【${result.tableName}】，并按索引配置创建了索引`;
  }
  const expanded = result.expandedColumns?.length ? `（其中自动扩容 ${result.expandedColumns.length} 个字符串列）` : "";
  const tightened = result.notNullColumns?.length ? `（其中收紧 NOT NULL ${result.notNullColumns.length} 个必填列）` : "";
  return `物理表【${result.tableName}】已存在，本次只做字段层面的更新${expanded}${tightened}，索引需手工维护`;
});

/** 方言能力摘要：当前库、是否支持索引、键长上限、上限是否由数据库强制校验 */
const dialectSummary = computed(() => {
  const cap = indexCapability.value;
  if (!cap?.dialectName) return "";
  const parts = [`当前数据库：${cap.dialectName}`];
  parts.push(cap.indexSupported === false ? "不支持通用二级索引语法，索引配置无法落库" : "支持二级索引");
  if (cap.maxIndexKeyBytes) {
    parts.push(`单个索引键上限约 ${cap.maxIndexKeyBytes} 字节`);
    parts.push(cap.ddlTimeEnforced ? "上限由数据库在建索引时强制校验，超限直接拦下" : "上限取自厂商文档且随版本/页大小变化，超限只提示不拦");
  } else {
    parts.push("不做索引键长度判定");
  }
  if (cap.metadataQueryable === false) {
    parts.push("读不到数据库现有索引清单，同步时的索引比对会降级为「无法核对」");
  }
  return parts.join("｜");
});

const dialectAlertType = computed(() => {
  const cap = indexCapability.value;
  if (!cap) return "info";
  if (cap.indexSupported === false) return "error";
  //上限数值或索引现状无法在本项目内连库确认时，结论的可信度低一档，用黄色标出
  return cap.metadataQueryable === false || cap.ddlTimeEnforced === false ? "warning" : "info";
});

/** 估算口径说明：后端的能力备注 + 保守估算的偏差方向 */
const dialectEstimateTip = computed(() => {
  const cap = indexCapability.value;
  if (!cap) return "";
  const charset = cap.bytesPerChar
      ? `字符串列按每字符 ${cap.bytesPerChar} 字节保守估算，不查库中实际字符集：列字符集比这更窄（如 gbk/latin1）时估算偏严，可能提示超限而实际能建成。`
      : "";
  return [cap.note ?? "", charset].filter(Boolean).join(" ");
});

/** 列名 → 该列在索引键中占用的字节数（估不出的列按 0 计，合计只会偏松） */
const columnBytesMap = computed(() => new Map(columnOptions.value.map(col => [col.column, col.indexKeyBytes ?? 0])));

const rowKeyBytes = (row: IndexRow) => (row.columns ?? []).reduce((sum, name) => sum + (columnBytesMap.value.get(name) ?? 0), 0);

/** 已选列的键长合计提示；未选列或全部估不出字节数时不显示 */
const rowBytesText = (row: IndexRow) => {
  const bytes = rowKeyBytes(row);
  if (!bytes) return "";
  const max = indexCapability.value?.maxIndexKeyBytes;
  if (!max) return `索引键合计约 ${bytes} 字节`;
  if (bytes <= max) return `索引键合计约 ${bytes} 字节（上限约 ${max} 字节）`;
  const tail = indexCapability.value?.ddlTimeEnforced ? "，保存时会被拦下" : "（保守估算，实际以数据库为准）";
  return `索引键合计约 ${bytes} 字节，超出上限 ${max} 字节${tail}`;
};

const rowBytesOver = (row: IndexRow) => {
  const max = indexCapability.value?.maxIndexKeyBytes;
  return !!max && rowKeyBytes(row) > max;
};

// 打开索引配置对话框：已有配置随模型列表下发，可建索引的列清单与方言能力实时查询
const openIndexDialog = () => {
  const model = currentModel.value;
  if (!model) {
    ElMessage.warning("请先选择数据模型");
    return;
  }
  indexRows.value = (model.indexes ?? []).map(item => ({...deepClone(item), columns: item.columns ?? []}));
  columnOptions.value = [];
  indexDialog.show = true;
  indexDialog.loading = true;
  const api = bizDesignApi();
  //两个请求互不依赖，并发发出：能力查询是纯静态事实，不该串在列清单后面拖慢对话框
  Promise.all([api.getModelColumns(model.id), api.getIndexCapability()])
      .then(([columns, capability]) => {
        columnOptions.value = columns.data;
        indexCapability.value = capability.data;
      })
      .finally(() => (indexDialog.loading = false));
};

const addIndexRow = () => {
  indexRows.value.push({name: "", unique: false, columns: [], description: ""});
};

// 按已选列自动生成建议索引名；名称为空或仍是上次自动生成的值时才覆盖，避免冲掉手工输入
const onIndexColumnsChange = (row: IndexRow) => {
  if (!row.columns.length) return;
  if (row.name && row.name !== row.autoName) return;
  row.autoName = `idx_${currentModel.value?.code ?? ""}_${row.columns.join("_")}`.slice(0, 63);
  row.name = row.autoName;
};

const saveIndexes = () => {
  const model = currentModel.value;
  if (!model) return;
  const names = new Set<string>();
  for (const row of indexRows.value) {
    const name = row.name?.trim() ?? "";
    if (!INDEX_NAME_PATTERN.test(name)) {
      ElMessage.warning(`索引名【${name || "空"}】不合法：字母开头，仅字母/数字/下划线，最长63个字符`);
      return;
    }
    if (names.has(name.toLowerCase())) {
      ElMessage.warning(`索引名【${name}】重复`);
      return;
    }
    names.add(name.toLowerCase());
    if (!row.columns?.length) {
      ElMessage.warning(`索引【${name}】未选择索引列`);
      return;
    }
  }
  const payload: ModelIndex[] = indexRows.value.map(row => ({
    name: row.name.trim(),
    unique: !!row.unique,
    columns: [...row.columns],
    description: row.description?.trim() || undefined
  }));
  indexSaving.value = true;
  bizDesignApi()
      .saveModelIndexes(model.id, payload)
      .then(() => {
        ElMessage.success("索引配置已保存，点击「同步到数据库」后生效");
        indexDialog.show = false;
        loadModelList();
      })
      .finally(() => (indexSaving.value = false));
};

// 同步模型定义到数据库：表未创建则建表并创建索引；表已存在只补缺失列，索引给出比对结论与待执行 SQL
const syncModelTable = () => {
  const model = currentModel.value;
  if (!model) {
    ElMessage.warning("请先选择数据模型");
    return;
  }
  const isView = model.sourceType === "dbView";
  const tip = isView
      ? `将按模型【${model.name}】的视图定义在数据库中生成/更新视图【${model.code}】，字段行按实际视图列对账。`
      : syncStateMap.value[model.id] === true
          ? `物理表【${model.code}】已存在，本次补齐缺失字段列并自动执行字符串列扩容（无损变更），索引不会自动变更（结果中给出比对结论与待执行 SQL）。`
          : `将按模型【${model.name}】的定义创建物理表【${model.code}】，并创建已配置的索引。`;
  ElMessageBox.confirm(`${tip}是否继续？`, isView ? "生成/更新视图" : "同步到数据库", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  })
      .then(() => {
        syncing.value = true;
        return bizDesignApi()
            .syncDataModelTable(model.id)
            .then(res => {
              syncResult.value = res.data;
              syncDialog.show = true;
              loadSyncState();
              //视图同步会按实际列对账重建字段行，立即刷新字段表格，无需刷新页面
              proTableRef.value?.getTableList();
            })
            .finally(() => (syncing.value = false));
      })
      .catch(() => {
      });
};

// 从表结构刷新字段配置：以物理表当前列为唯一真源删除并重建字段行（仅系统平台表只读模型可用）
const refreshing = ref(false);
const refreshFromTable = () => {
  const model = currentModel.value;
  if (!model) {
    ElMessage.warning("请先选择数据模型");
    return;
  }
  ElMessageBox.confirm(`将以数据库表【${model.code}】的结构为准覆盖字段配置（手工调整过的字段行会被清除），确定刷新？`, "从表结构刷新", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  })
      .then(() => {
        refreshing.value = true;
        return bizDesignApi()
            .refreshModelFromTable(model.id)
            .then(() => {
              ElMessage.success("已按数据库表结构刷新字段配置");
              proTableRef.value?.getTableList();
              // 字段行已与物理列对齐，同步红点随之消解
              loadSyncState();
            })
            .finally(() => (refreshing.value = false));
      })
      .catch(() => {
      });
};

// ===================== 结构差异 =====================

/** 差异类别中文标签（与后端 ModelDiffKind 枚举一一对应） */
const DIFF_KIND_LABELS: Record<string, string> = {
  TABLE_MISSING: "表不存在",
  MISSING_COLUMN: "缺列",
  ORPHAN_COLUMN: "孤儿列",
  COLUMN_TYPE_MISMATCH: "类型不一致",
  COLUMN_NULLABLE_MISMATCH: "可空性不一致",
  COLUMN_UNVERIFIABLE: "类型无法比对",
  METADATA_UNREADABLE: "元数据不可读",
  INDEX_MISSING: "索引缺失",
  INDEX_MISMATCH: "索引不一致",
  INDEX_EXTRA: "多余索引",
  INDEX_UNVERIFIED: "索引未核对",
  INDEX_CONFIG_INVALID: "索引配置不合法",
  VIEW_MISSING: "视图不存在",
  VIEW_DEFINITION_DRIFT: "视图定义未生效",
  VIEW_COLUMN_MISSING: "视图列缺字段行",
  VIEW_FIELD_MISSING: "字段行缺视图列"
};

/** 差异类别标签颜色：计入红点的用危险色，仅提示的降一级 */
const DIFF_KIND_TAG_TYPES: Record<string, "danger" | "warning" | "info"> = {
  TABLE_MISSING: "danger",
  MISSING_COLUMN: "danger",
  ORPHAN_COLUMN: "warning",
  COLUMN_TYPE_MISMATCH: "danger",
  COLUMN_NULLABLE_MISMATCH: "danger",
  COLUMN_UNVERIFIABLE: "warning",
  METADATA_UNREADABLE: "warning",
  INDEX_MISSING: "warning",
  INDEX_MISMATCH: "warning",
  INDEX_EXTRA: "info",
  INDEX_UNVERIFIED: "info",
  INDEX_CONFIG_INVALID: "danger",
  VIEW_MISSING: "danger",
  VIEW_DEFINITION_DRIFT: "danger",
  VIEW_COLUMN_MISSING: "warning",
  VIEW_FIELD_MISSING: "warning"
};

/** 差异分组（顺序即展示顺序）：表状态仅在表缺失/元数据不可读时出现 */
const DIFF_GROUPS: { category: string; title: string }[] = [
  { category: "TABLE", title: "表状态" },
  { category: "COLUMN", title: "列差异" },
  { category: "INDEX", title: "索引差异" },
  { category: "VIEW", title: "视图差异" }
];

const diffKindLabel = (kind: string) => DIFF_KIND_LABELS[kind] ?? kind;
const diffKindTagType = (kind: string) => DIFF_KIND_TAG_TYPES[kind] ?? "info";

const diffDialog = reactive({show: false, loading: false, title: "", error: ""});
const structureDiff = ref<ModelStructureDiff>();

const diffItemsOf = (category: string) => (structureDiff.value?.items ?? []).filter(row => row.category === category);

// SQL 汇总：已核对与未核对分区展示，口径与「同步到数据库」结果弹窗一致；同一 DDL 可能被多条差异项共同给出（如视图定义漂移与视图不存在），按出现顺序去重
const collectDiffSqls = (key: "sqls" | "unverifiedSqls") => {
  const sqls = (structureDiff.value?.items ?? []).flatMap(row => row[key] ?? []);
  return [...new Set(sqls)].map(sql => `${sql};`).join("\n");
};
const diffSqlText = computed(() => collectDiffSqls("sqls"));
const diffUnverifiedSqlText = computed(() => collectDiffSqls("unverifiedSqls"));
const diffSuggestedSqlText = computed(() => {
  const sqls = (structureDiff.value?.items ?? []).map(row => row.suggestedSql).filter(Boolean);
  return [...new Set(sqls)].map(sql => `${sql};`).join("\n");
});

const diffAlert = computed(() => {
  const diff = structureDiff.value;
  if (!diff) {
    return {type: "info" as const, title: "", desc: ""};
  }
  if (!diff.applicable) {
    return {type: "info" as const, title: "该模型不适用结构差异检查", desc: diff.inapplicableReason ?? ""};
  }
  const objectText = diff.sourceType === "dbView" ? `数据库视图【${diff.tableName}】` : `物理表【${diff.tableName}】`;
  if (diff.needSync) {
    return {
      type: "warning" as const,
      title: `${objectText}与模型定义存在差异，需要同步`,
      desc: `以下为逐项差异，红点判定与模型列表同源；本次共检出 ${diff.items.length} 项。`
    };
  }
  return {type: "success" as const, title: `${objectText}与模型定义一致`, desc: diff.actionHint ?? ""};
});

const loadStructureDiff = () => {
  const model = currentModel.value;
  if (!model) return;
  diffDialog.loading = true;
  diffDialog.error = "";
  structureDiff.value = undefined;
  bizDesignApi()
      .getModelStructureDiff(model.id)
      .then(res => (structureDiff.value = res.data))
      .catch(() => (diffDialog.error = "结构差异查询失败，请稍后重试"))
      .finally(() => (diffDialog.loading = false));
};

const openDiffDialog = () => {
  const model = currentModel.value;
  if (!model) {
    ElMessage.warning("请先选择数据模型");
    return;
  }
  diffDialog.title = `结构差异【${model.name} / ${model.code}】`;
  diffDialog.show = true;
  loadStructureDiff();
};

// ===================== 引用查询 =====================

// 视图类型中文标签（base_* 为基础视图，其余为普通视图）
const VIEW_TYPE_LABELS: Record<string, string> = {
  base_pc: "基础视图(PC)",
  base_mobile: "基础视图(移动端)",
  base_all: "基础视图(通用)",
  pc: "PC",
  mobile: "移动端",
  all: "通用"
};
const viewTypeLabel = (type?: string) => (type ? (VIEW_TYPE_LABELS[type] ?? type) : "");

const refDialog = reactive({show: false, loading: false, title: "", target: ""});
const refRows = ref<ModelRefView[]>([]);
// refKind 缺失时归入视图：老后端不下发该字段，此时结果里本来也只有视图行
const viewRefs = computed(() => refRows.value.filter(row => row.refKind !== "workflow" && row.refKind !== "calc"));
const workflowRefs = computed(() => refRows.value.filter(row => row.refKind === "workflow"));
const calcRefs = computed(() => refRows.value.filter(row => row.refKind === "calc"));
const refAlertTitle = computed(() => {
  if (!refRows.value.length) return `没有扫描到引用${refDialog.target}的视图、工作流或字段计算配置。`;
  const parts: string[] = [];
  if (viewRefs.value.length) parts.push(`${viewRefs.value.length} 个视图`);
  if (workflowRefs.value.length) parts.push(`${workflowRefs.value.length} 个工作流`);
  if (calcRefs.value.length) parts.push(`${calcRefs.value.length} 处字段计算配置`);
  return `共 ${parts.join("、")}引用了${refDialog.target}，改动前请逐个评估影响。`;
});

// 模板内禁用 as 断言（WebStorm 会报 TS 语法错误），el-table 插槽行类型在此统一收口
const toRefRow = (row: unknown): ModelRefView => row as ModelRefView;

// 视图行的版本清单展示：命中的历史版本号升序（引用判定覆盖全部历史版本快照，仅最新版命中时只显示一个）
const refVersionsText = (row: ModelRefView) => (row.versions?.length ? row.versions.map(v => `v${v}`).join("，") : "—");

// 工作流行的版本清单展示：草稿信号命中排最前（草稿改动尚未生效，但发布后即受影响）；草稿与生效版本一致时后端已吞掉草稿标记
const workflowVersionsText = (row: ModelRefView) => {
  const parts: string[] = [];
  if (row.draftHit) parts.push("草稿");
  for (const v of row.versions ?? []) parts.push(`v${v}`);
  return parts.length ? parts.join("，") : "—";
};

// 展示引用查询结果：openRefDialog 与隐藏字段保存后的提示共用（非阻断告知「谁还在用」）
const showRefResult = (title: string, target: string, rows: ModelRefView[]) => {
  refDialog.title = title;
  refDialog.target = target;
  refRows.value = rows;
  refDialog.loading = false;
  refDialog.show = true;
};

// 查询引用：不传字段查整张表，传字段查该字段被哪些视图用到（改动字段前评估影响面）
const openRefDialog = (field?: BizDataModelField) => {
  const model = currentModel.value;
  if (!model) {
    ElMessage.warning("请先选择数据模型");
    return;
  }
  const title = field ? `字段引用查询【${field.name} / ${field.fieldKey}】` : `表引用查询【${model.name} / ${model.code}】`;
  const target = field ? `字段【${field.fieldKey}】` : `表【${model.code}】`;
  refRows.value = [];
  refDialog.show = true;
  refDialog.loading = true;
  bizDesignApi()
      .getModelReferences(model.id, field?.fieldKey)
      .then(res => showRefResult(title, target, res.data))
      .finally(() => (refDialog.loading = false));
};

// 双击字段行，打开编辑对话框
const onFieldDblClick = (row: BizDataModelField) => {
  openFieldDialog(row);
};

/**
 * 全量重建视图引用索引。
 *
 * 引用查询的信号来自解析视图页面结构里的固定键名（modelId / modelFieldId / field）。这些键名是设计器的内部约定，
 * 一旦改动（例如新组件改用别的键承载模型ID），已入库的旧信号不会自动跟着变，引用查询的召回会静默下降——
 * 不报错、不少字段，只是悄悄漏掉几行，而管理员会据此认为字段没人用并删掉它。故必须留一个能随时重建的入口。
 */
const rebuildingRefs = ref(false);
const rebuildViewRefs = () => {
  const compare = ref(false);
  ElMessageBox({
    title: "重建引用索引",
    message: h(() =>
        h("div", {style: "line-height: 1.8"}, [
          h("p", {}, "将重新解析全部视图的页面结构并重建引用索引。视图较多时可能耗时数十秒，期间不影响视图保存。"),
          //inline style 覆盖 EP .el-checkbox 自带的 white-space:nowrap：长文案超消息框宽度时会被 overflow:hidden 裁掉
          h(
              ElCheckbox,
              {
                modelValue: compare.value,
                "onUpdate:modelValue": v => (compare.value = !!v),
                style: {whiteSpace: "normal", alignItems: "flex-start", lineHeight: "1.6"}
              },
              () => "同时比对反向表与旧全量扫描口径的结论（慢得多，仅在怀疑漏报时勾选）"
          )
        ])
    ),
    showCancelButton: true,
    confirmButtonText: "开始重建",
    cancelButtonText: "取消",
    type: "warning"
  })
      .then(() => {
        rebuildingRefs.value = true;
        return bizDesignApi()
            .rebuildViewRefs(compare.value)
            .then(res => showRebuildResult(res.data))
            .finally(() => (rebuildingRefs.value = false));
      })
      .catch(() => {
      });
};

// 重建结果：只有全部成功且无差异时用一条轻提示，否则弹框列出明细（失败与漏报都必须让管理员看见具体是哪几个）
const showRebuildResult = (data?: ViewRefRebuildResult) => {
  const summary = `视图 ${data?.viewCount ?? 0} 个，信号 ${data?.refCount ?? 0} 条，耗时 ${data?.elapsedMs ?? 0} 毫秒。`;
  const failed = data?.failed ?? [];
  const diffs = data?.diffs ?? [];
  const cleared = data?.cleared === true;
  if (!failed.length && !diffs.length && !cleared) {
    ElMessage.success(`重建完成：${summary}`);
    return;
  }
  const lines = [summary];
  if (cleared) {
    lines.push("重建中断，反向表已清空：下次重启系统时会自动重建，也可现在重新点「重建引用索引」；在此之前引用查询的结果不可信。");
  }
  if (failed.length) {
    lines.push(`重建失败 ${failed.length} 个：${failed.join("；")}`);
  }
  if (diffs.length) {
    lines.push(`与旧口径存在 ${diffs.length} 条差异（漏报会导致误删字段，须逐条查明）：${diffs.join("；")}`);
  }
  ElMessageBox.alert(lines.join("\n"), cleared ? "重建中断，反向表已清空" : "重建完成，但有异常", {
    confirmButtonText: "知道了",
    type: "warning",
    //明细可能很长，弹框自身限高内滚动展示而不是撑高页面（仅 maxWidth 时超高部分被视口裁掉）
    customStyle: {maxWidth: "720px", maxHeight: "70vh", overflowY: "auto", whiteSpace: "pre-line"}
  });
};

// 加密方式切换：按目标方式弹确认（存量数据均需人工处理，平台不做自动迁移）；取消时回滚到切换前原值
const onEncryptTypeChange = (value: unknown) => {
  const next = normalizeEncryptType(typeof value === "string" ? value : undefined);
  if (next === encryptTypeBaseline) {
    return;
  }
  const platformType = state.form.platformEncryptType;
  let content: string;
  let title: string;
  if (platformType) {
    // 平台加密列：存量数据本就是平台以同源方式写入的密文（无迁移问题）；系统平台表无「同步到数据库」入口，也无需列长变更
    const label = platformType === "TOKEN" ? "Token" : "AES";
    if (next === "NONE") {
      title = "关闭加密存储";
      content = `该字段为平台加密列，平台自身仍以 ${label} 方式读写：\n` +
          "1. 关闭后低代码侧按明文读写——读取将直接展示密文原文，写入的明文会使平台侧解密失败；\n" +
          "2. 涉及平台功能使用该列时（如登录/对接），请确认影响后再关闭。\n" +
          "确定关闭加密存储？";
    } else {
      title = `切换为 ${label} 加密`;
      content = `该字段为平台加密列，存量数据为平台写入的${label}密文，无需迁移；\n` +
          `保存后低代码侧按 ${label} 口径读写（读取自动解密展示明文、写入自动加密）：\n` +
          (platformType === "TOKEN"
              ? "1. 支持等值查询与任意长度包含搜索，不支持排序与范围查询；\n"
              : "1. 不支持任何搜索条件与排序，仅做加密读写；\n") +
          "2. 加密密钥与模式一经使用不可更换，更换将导致存量密文无法解密。\n" +
          `确定切换为 ${label} 加密？`;
    }
  } else if (next === "AES") {
    title = "切换为 AES 加密";
    const lines = [
      "1. 存量数据不会被自动加密，读取将直接报错，需手工处理历史数据；",
      "2. 不支持任何搜索条件（含等值/包含/为空/不为空）与排序，仅做加密读写（需要可搜索请改用 Token 方式）；"
    ];
    // 数据库视图无「同步到数据库」入口（结构由「生成/更新视图」维护），跳过列长变更条目
    if (!isDbViewModel.value) {
      lines.push("3. 保存后需点「同步到数据库」并按差异 SQL 人工执行列长变更（密文长度约为明文的4倍）；");
    }
    lines.push(`${lines.length + 1}. 加密密钥与 AES 模式一经使用不可更换，更换将导致存量密文无法解密。`);
    content = `切换后：\n${lines.join("\n")}\n确定切换为 AES 加密？`;
  } else if (next === "TOKEN") {
    title = "切换为 Token 加密";
    const lines = [
      "1. 存量明文数据不会被自动加密，读取将直接报错，需手工处理历史数据；",
      "2. 密文列不支持排序与范围查询（等值/包含可用，包含搜索支持任意长度）；"
    ];
    if (!isDbViewModel.value) {
      lines.push("3. 保存后需点「同步到数据库」并按差异 SQL 人工执行列长变更（密文长度约为明文6倍）；");
    }
    lines.push(`${lines.length + 1}. 加密密钥一经使用不可更换，更换将导致存量密文无法解密。`);
    content = `切换后：\n${lines.join("\n")}\n确定切换为 Token 加密？`;
  } else {
    title = "关闭加密存储";
    content = "关闭后：存量密文数据不会被自动还原，将按密文原文展示，需手工处理历史数据。\n确定关闭加密存储？";
  }
  ElMessageBox.confirm(content, title, {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning",
    customStyle: {maxWidth: "720px", whiteSpace: "pre-line"}
  }).then(() => {
    encryptTypeBaseline = next;
  }).catch(() => {
    state.form.encryptType = encryptTypeBaseline;
  });
};

// 字段类型切换：清空不支持默认值类型的值，重置对象相关字段；长度/小数位随目标类型清空，防止残留值随保存入库
const onFieldTypeChange = () => {
  if (NO_DEFAULT_VALUE_TYPES.includes(state.form.type)) {
    state.form.defaultValue = "";
  }
  // 非文本族不支持加密存储：切走时自动重置为不加密，避免残留值被整表单保存触发后端校验失败
  if (!ENCRYPTABLE_TYPES.includes(state.form.type)) {
    state.form.encryptType = "NONE";
  }
  if (state.form.type !== "TEXT" && state.form.type !== "CODE" && state.form.type !== "DECIMAL") {
    state.form.length = undefined;
  }
  if (state.form.type !== "DECIMAL") {
    state.form.scale = undefined;
  }
  state.form.dictId = "";
  state.form.objectSource = "main";
  state.form.refModuleId = "";
  state.form.refBusinessId = "";
  state.form.refModelId = "";
  refBusinessList.value = [];
  refMainModelList.value = [];
  resetRefIdsStatus();
};

// 引用模块切换：级联清空业务与模型并加载业务列表
const onRefModuleChange = (moduleId: string) => {
  state.form.refBusinessId = "";
  state.form.refModelId = "";
  refMainModelList.value = [];
  resetRefIdsStatus();
  if (!moduleId) {
    refBusinessList.value = [];
    return;
  }
  bizModuleApi()
      .getBusinessList({moduleId})
      .then(res => (refBusinessList.value = res.data));
};

// 引用业务切换：级联清空模型并加载该业务的主表
const onRefBusinessChange = (businessId: string) => {
  state.form.refModelId = "";
  resetRefIdsStatus();
  if (!businessId) {
    refMainModelList.value = [];
    return;
  }
  bizDesignApi()
      .getDataModelList(businessId)
      .then(res => (refMainModelList.value = res.data.filter(m => m.modelType === "main")));
};

// 数据模型切换：查询被引用模型的按标识取数解析状态
const onRefModelChange = (modelId: string) => {
  loadRefIdsStatus(modelId);
};

/** 清空引用解析状态（切换模块/业务或切换字段类型时调用） */
const resetRefIdsStatus = () => {
  refStatusSeq++;
  refByIdsStatus.value = null;
};

/**
 * 查询被引用模型的按标识取数解析状态（连续切换时按请求序号丢弃过期响应）
 *
 * @param modelId 被引用模型ID
 */
const loadRefIdsStatus = async (modelId: string) => {
  const seq = ++refStatusSeq;
  refByIdsStatus.value = null;
  if (!modelId) return;
  try {
    const { data } = await bizQueryPlanApi().getByIdsStatus({ modelId });
    if (seq === refStatusSeq) refByIdsStatus.value = data;
  } catch {
    /* empty */ // 失败提示由全局拦截器统一弹出，状态保持“检查中”
  }
};

// 打开字段对话框（无参 = 新增；传行 = 编辑，系统模块内只读查看；内置字段可编辑限定属性）
const openFieldDialog = (row?: BizDataModelField) => {
  if (!initParam.modelId) {
    ElMessage.warning("请先选择数据模型");
    return;
  }
  // 系统模块内双击字段同样以只读方式查看；数据库视图模型字段仅名称/描述可编辑（系统平台表模型放开列编辑）
  state.dialog.readonly = viewOnly.value;
  state.dialog.dbView = !viewOnly.value && isDbViewModel.value;
  state.dialog.builtin = !!row && isBuiltinField(row);
  editingOriginal = row ? deepClone(row) : undefined;
  if (row) {
    state.form = deepClone(row);
    // 存量行 encryptType 可能缺失或为未知值，归一为三态保证下拉与回传载荷口径一致
    const normalizedEncryptType = normalizeEncryptType(row.encryptType);
    state.form.encryptType = normalizedEncryptType;
    encryptTypeBaseline = normalizedEncryptType;
    if (state.dialog.readonly) {
      state.dialog.title = state.dialog.builtin ? "查看内置字段" : "查看字段";
    } else if (state.dialog.dbView) {
      state.dialog.title = "编辑视图字段";
    } else {
      state.dialog.title = state.dialog.builtin ? "编辑内置字段" : "编辑字段";
    }
  } else {
    state.form = emptyField();
    state.form.modelId = initParam.modelId;
    encryptTypeBaseline = "NONE";
    state.dialog.title = "新增字段";
  }
  // 计算配置编辑态：按字段行还原（新增字段用默认值），并在已启用时预加载所需选项
  resetCalcEditor(row);
  // 存量计算字段可能缺存储/方式（后端按默认口径执行），归一后下拉才有选中项
  if (state.form.calcEnabled) {
    state.form.calcType ||= "FORMULA";
    state.form.calcStorage ||= "MATERIALIZED";
  }
  // 加载字典与模块列表（供条件表单项使用）
  /*bizDesignApi()
    .getDictList()
    .then(res => (dictList.value = res.data));*/
  dyDictApi()
      .getAll()
      .then(res => (dictList.value = res.data));
  bizModuleApi()
      .getModuleList()
      .then(res => (moduleList.value = res.data ?? []));
  // 编辑已有其他模块引用时，级联加载业务与主表选项
  if (row?.objectSource === "other_module" && row.refModuleId) {
    bizModuleApi()
        .getBusinessList({moduleId: row.refModuleId})
        .then(res => (refBusinessList.value = res.data));
    if (row.refBusinessId) {
      bizDesignApi()
          .getDataModelList(row.refBusinessId)
          .then(res => (refMainModelList.value = res.data.filter(m => m.modelType === "main")));
    }
  } else {
    refBusinessList.value = [];
    refMainModelList.value = [];
  }
  // 已有引用字段：直接展示被引用模型的按标识取数解析状态（新增/切换模型时由 onRefModelChange 触发）
  if (row?.objectSource === "other_module" && row.refModelId) {
    loadRefIdsStatus(row.refModelId);
  } else {
    resetRefIdsStatus();
  }
  state.dialog.show = true;
};

// 删除字段：先查引用，把受影响的视图与工作流写进确认提示，避免管理员盲删
const deleteField = (row: BizDataModelField) => {
  bizDesignApi()
      .getModelReferences(row.modelId, row.fieldKey)
      .then(res => {
        const refs = res.data ?? [];
        const views = refs.filter(ref => ref.refKind !== "workflow" && ref.refKind !== "calc");
        const workflows = refs.filter(ref => ref.refKind === "workflow");
        const calcs = refs.filter(ref => ref.refKind === "calc");
        //名单内部用逗号、两类之间用顿号，避免两层分隔符混在一起读不通
        const names = (list: ModelRefView[]) =>
            `${list.slice(0, 3).map(ref => ref.viewName).join("，")}${list.length > 3 ? " 等" : ""}`;
        const parts: string[] = [];
        if (views.length) {
          parts.push(`${views.length} 个视图（${names(views)}）`);
        }
        if (workflows.length) {
          parts.push(`${workflows.length} 个工作流（${names(workflows)}）`);
        }
        if (calcs.length) {
          parts.push(`${calcs.length} 处字段计算配置（${calcRefNames(calcs)}）`);
        }
        const impact = parts.length
            ? `该字段被 ${parts.join("、")}引用，删除后它们将取不到该字段的值（流程的字段权限规则会静默失效，计算字段会算不出值）。`
            : "未扫描到引用该字段的视图、工作流或字段计算配置。";
        return ElMessageBox.confirm(`${impact}确定删除字段【${row.name}】？`, "警告", {
          confirmButtonText: "确定",
          cancelButtonText: "取消",
          type: "warning"
        });
      })
      .then(() => {
        bizDesignApi()
            .deleteModelField(row.id)
            .then(() => {
              ElMessage.success("删除成功！");
              proTableRef.value?.getTableList();
              // 字段删除会留下孤儿列，立即刷新同步红点
              loadSyncState();
            });
      })
      .catch(() => {
      });
};

// 提交字段保存（字段改名预检通过后调用）
const submitField = () => {
  // 隐藏由否变是时保存后弹引用提示：配置界面即将看不到该字段，但历史引用照常工作，须告知管理员影响面（非阻断）
  const becameHidden = editingOriginal?.hidden !== true && state.form.hidden === true;
  saving.value = true;
  // 平台加密列标记为服务端运行期字段（每次查询按白名单重算、请求不信任），提交前剔除避免混入载荷
  const payload = {...state.form};
  delete payload.platformEncryptType;
  // 外部列名仅外部只读模型使用：平台库模型不携带，避免空串混入物理列配置
  if (!isExternalModel.value) delete payload.extColumn;
  bizDesignApi()
      .addOrUpdateModelField(payload)
      .then(() => {
        ElMessage.success("保存成功！");
        state.dialog.show = false;
        proTableRef.value?.getTableList();
        // 字段新增/修改会产生列差异，立即刷新同步红点
        loadSyncState();
        if (becameHidden) {
          bizDesignApi()
              .getModelReferences(state.form.modelId, state.form.fieldKey)
              .then(res => {
                if (res.data?.length) {
                  showRefResult(
                      `字段【${state.form.name} / ${state.form.fieldKey}】已隐藏，以下引用仍在使用`,
                      `字段【${state.form.fieldKey}】`,
                      res.data
                  );
                }
              });
        }
      })
      .finally(() => (saving.value = false));
};

// 保存字段
const saveField = () => {
  fieldFormRef.value?.validate(valid => {
    if (!valid) return;
    // 被引用模型的按标识取数不可用时拒绝保存：否则引用字段运行期取不到值，只会在使用现场才暴露
    if (state.form.type === "OBJECT" && state.form.objectSource === "other_module"
        && state.form.refModelId && refByIdsStatus.value?.available === false) {
      ElMessage.warning(`被引用模型的按标识取数不可用：${refByIdsStatus.value.reason ?? "请到该模型的读取设置中检查按标识方案"}`);
      return;
    }
    // 计算配置：关闭计算时清空配置文本（保留开关状态由 calcEnabled 表示）；开启时按编辑态回写 JSON 文本
    if (state.form.calcEnabled) {
      const calcError = validateCalcForm();
      if (calcError) {
        ElMessage.warning(calcError);
        return;
      }
      syncExternalFieldRows();
      if (state.form.calcStorage === "READ_TIME") calcForm.recalcable = false;
      // calcVer 由服务端按配置差异递增（参与幂等摘要），这里不传，避免前后端各算一套
      const calcConfig: BizCalcConfig = {...calcForm};
      delete calcConfig.calcVer;
      state.form.calcConfig = serializeCalcConfig(compactCalcConfig(calcConfig));
    } else {
      state.form.calcConfig = "";
    }
    // 字段改名：先查旧字段标识是否被字段计算配置当作匹配字段引用（后端保存时同样兜底）
    const renamedFrom = editingOriginal && editingOriginal.fieldKey !== state.form.fieldKey ? editingOriginal.fieldKey : "";
    if (!renamedFrom) {
      submitField();
      return;
    }
    bizDesignApi()
        .getModelReferences(state.form.modelId, renamedFrom)
        .then(res => {
          const calcRefs = (res.data ?? []).filter(ref => ref.refKind === "calc");
          if (!calcRefs.length) {
            submitField();
            return;
          }
          ElMessage.warning(
              `字段【${renamedFrom}】被 ${calcRefs.length} 处字段计算配置引用（${calcRefNames(calcRefs)}），改名后这些配置将取不到值，请先解除关联取值引用`
          );
        });
  });
};

onMounted(() => {
  loadModelList();
  // 仅租户/公司隔离的业务才显示「平台共享行」开关
  bizModuleApi()
      .getBusiness(props.businessId)
      .then(res => (businessCrossCompany.value = res.data?.crossCompany === true));
  // 文本字段上限取决于当前连接的数据库，进设计器时取一次；取不到时不做前端限制，保存时后端仍会拦
  bizDesignApi()
      .getTextFieldLimit()
      .then(res => (textFieldLimit.value = res.data));
});
</script>

<style lang="scss" scoped>
.design-model {
  display: flex;
  gap: var(--element-spacing);
  height: 100%;
  min-height: 0;

  .model-list {
    display: flex;
    flex: none;
    flex-direction: column;
    width: 350px;

    .list-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: var(--element-spacing);

      .title {
        font-size: 16px;
        font-weight: bold;
        color: var(--el-color-info-dark-2);
      }
    }

    .list-scroll {
      flex: 1;
      min-height: 0;
    }

    // 红点收进列表项右上角内侧：EP 默认定位悬出角落，会被滚动容器裁剪且与操作按钮重叠
    .model-badge {
      // EP badge 根元素自带 width:fit-content，须显式占满一行，否则列表项边框收缩到内容宽
      display: block;
      width: 100%;

      :deep(.el-badge__content) {
        top: 4px;
        right: 8px;
        transform: none;
      }
    }

    .model-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
      padding: 8px 12px;
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 4px;
      cursor: pointer;
      transition: all 0.2s;

      .model-type {
        flex-shrink: 0;
      }

      .model-name {
        flex: 1 1 auto;
        min-width: 40%;
        overflow: hidden;
        font-size: 14px;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .model-code {
        flex: 0 1 auto;
        min-width: 0;
        overflow: hidden;
        font-size: 12px;
        white-space: nowrap;
        text-overflow: ellipsis;
        color: var(--el-text-color-secondary);
      }

      .model-actions {
        // 悬浮才显示：display:none 不占位（opacity:0 会残留占位与点击热区）
        display: none;
        flex-shrink: 0;
        gap: 4px;

        :deep(.el-button + .el-button) {
          margin-left: 0;
        }
      }

      &:hover {
        border-color: var(--el-color-primary);

        .model-actions {
          display: flex;
        }
      }

      &.active {
        border-color: var(--el-color-primary);
        color: var(--el-color-primary);
        background: var(--el-color-primary-light-9);
      }
    }

    .list-empty {
      padding: 20px 0;
      font-size: 13px;
      color: var(--el-text-color-placeholder);
      text-align: center;
    }
  }

  .field-table {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 0;

    // tooltip/badge 包裹会断开 .el-button+.el-button 兄弟选择器链，需补回间距；红点收进圆形按钮右上角
    .index-btn,
    .sync-badge,
    .refresh-badge,
    .diff-badge {
      margin-left: 12px;

      :deep(.el-badge__content) {
        top: 4px;
        right: 4px;
        transform: none;
      }
    }

    // 索引按钮的 span 触发器后面跟的是裸 el-button（引用查询），兄弟链断开吃不到 EP 默认间距，补右侧
    .index-btn {
      margin-right: 12px;
    }
  }
}

.type-tip-line {
  max-width: 420px;
  margin-bottom: 4px;
  font-size: 12px;
  line-height: 1.5;

  &:last-child {
    margin-bottom: 0;
  }
}

.field-tip {
  //允许换行：长说明（如派生字段）超出表单项可用宽度时折行，nowrap 会溢出到对话框外
  margin-left: 8px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-placeholder);
}

// 引用解析状态：标签 + 原因文案与上方下拉留出间距
.ref-status-reason {
  margin-left: 6px;
}

// 视图模型编辑提示与首个表单项拉开间距
.db-view-tip {
  margin-bottom: 14px;
}

// 外部只读模型提示：与字段表格拉开间距
.external-model-tip {
  flex: none;
  margin-bottom: var(--element-spacing);
}

// 视图定义当前模式提示（配置生成 / 手写 SQL / 尚未定义）
.view-mode-tip {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  &.is-empty {
    color: var(--el-color-warning);
  }
}

.dialog-alert {
  margin-bottom: 12px;
}

// 结构差异弹窗：结论说明、分组说明与表格内容排版
.diff-body {
  min-height: 120px;
}

.diff-alert-desc {
  font-size: 13px;
  line-height: 1.6;
}

.diff-messages {
  margin-bottom: 4px;
}

.diff-group-note {
  font-size: 12px;
  font-weight: normal;
  color: var(--el-text-color-placeholder);
}

.diff-object-name {
  margin-left: 6px;
  word-break: break-all;
}

// 模型定义/数据库实际两列可能承载完整的视图 SELECT：限制高度内部滚动，避免整行撑爆弹窗
.diff-code {
  max-height: 120px;
  margin: 0;
  overflow: auto;
  font-family: var(--el-font-family-mono, monospace);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}

.diff-message {
  font-size: 12px;
  line-height: 1.6;

  & + & {
    margin-top: 2px;
  }
}

.diff-empty-text {
  color: var(--el-text-color-placeholder);
}

// 可点文本保持原色，悬浮加下划线（与平台内其它「查看」入口一致）
.diff-hint-link {
  color: var(--el-color-primary);
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.diff-action-hint {
  margin-top: 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.add-index-btn {
  margin-top: 8px;
}

.ref-tip {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-placeholder);
}

.col-code {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.col-reason {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-color-danger);
}

// 与 .col-reason 同为顶层规则：el-option 的内容会 teleport 到 body 弹层，嵌在 .sync-section 之类的父选择器下命中不了
.col-warn {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-color-warning);
}

.col-bytes {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-placeholder);
}

.col-bytes-over {
  color: var(--el-color-warning);
}

.sync-section {
  margin-top: 12px;

  .sync-section-title {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
    font-size: 14px;
    font-weight: bold;
    color: var(--el-text-color-primary);
  }

  .sync-list {
    padding-left: 18px;
    margin: 0;
    font-size: 13px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
  }

  .sync-sql {
    max-height: 240px;
    padding: 10px 12px;
    margin: 0;
    overflow: auto;
    font-family: var(--el-font-family-mono, monospace);
    font-size: 12px;
    line-height: 1.7;
    white-space: pre-wrap;
    word-break: break-all;
    background: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
  }
}

// 计算配置：外部取值请求映射行（请求键 ← 本行字段）
.calc-map-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin-bottom: 6px;
}

.calc-map-sep {
  color: var(--el-text-color-secondary);
}

// 数值输入框后的单位说明
.unit-text {
  margin-left: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

// 试算结果区：逐字段一行，长值允许换行
.calc-trial-result {
  width: 100%;
}

.calc-trial-item {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;

  .calc-trial-name {
    flex: none;
    color: var(--el-text-color-regular);
  }
}

// 导入对话框里已被数据模型绑定的物理表：整行禁点（current-change 里有 JS 兜底，这里只管视觉与鼠标）
:deep(.import-row-bound) {
  color: var(--el-text-color-placeholder);
  cursor: not-allowed;

  td {
    pointer-events: none;
  }
}
</style>

<style lang="scss">
// 结构差异弹窗的长文案 tooltip：内容 teleport 到 body，scoped 规则命中不到，只能走非 scoped 规则
.diff-tip-popper {
  max-width: 420px;
  line-height: 1.6;
  white-space: pre-line;
  word-break: break-word;
}

// 字段编辑对话框：固定高度（计算字段开启后内容很长），超出部分在 body 内部滚动，头尾固定在对话框内
// append-to-body 后对话框脱离组件 DOM，scoped 规则命中不到 .el-dialog 根，只能走非 scoped 规则
.el-overlay-dialog > .el-dialog.field-edit-dialog {
  display: flex;
  flex-direction: column;
  height: 80vh;
  margin: 8vh auto 0;
  overflow: hidden;

  .el-dialog__header,
  .el-dialog__footer {
    flex: none;
  }

  .el-dialog__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
}
</style>
