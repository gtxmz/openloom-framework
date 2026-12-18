<template>
  <div class="biz-form-page" :class="{ 'biz-form-page--mobile': isMobile }">
    <!-- 头部单行：标题 + 实例状态 + 当前节点 ｜ 页签条 ｜ 操作按钮 -->
    <div class="page-header">
      <div class="header-title">
        <span class="page-title" :title="pageTitle">{{ pageTitle }}</span>
        <el-tag v-if="stateInfo" :type="stateInfo.type" size="small">{{ stateInfo.label }}</el-tag>
        <!-- 同一实例并行存在多条待办（会签/加签/退回重新生成）：页面内切换办理对象，URL 不变 -->
        <el-select
          v-if="pageMode === 'task' && (flowData?.myPendingTasks?.length ?? 0) > 1"
          class="node-task-select"
          :model-value="flowData?.myTaskId"
          size="small"
          @change="switchPendingTask"
        >
          <el-option
            v-for="item in flowData?.myPendingTasks"
            :key="item.id"
            :label="item.nodeName || String(item.id)"
            :value="item.id"
          />
        </el-select>
        <span v-else-if="pageMode === 'task' && flowData?.nodeName" class="node-label">当前节点：{{ flowData.nodeName }}</span>
        <el-link
          v-if="flowData?.parentInstanceId"
          class="parent-link"
          type="primary"
          underline="never"
          @click="openInstanceDetail(flowData.parentInstanceId)"
        >
          父流程：{{ flowData.parentTitle || flowData.parentInstanceId }}
        </el-link>
      </div>

      <!-- PC 头部页签条：真 el-tabs 空导航，复用其原生溢出滚动（左右箭头 + 激活项滚入视野）；内容面板仍在下方 .page-tabs -->
      <div v-if="(hasFlowContext || hasChanges) && !isMobile" class="header-tabs">
        <el-tabs v-model="activeTab">
          <el-tab-pane v-for="tab in TAB_ITEMS" :key="tab.name" :name="tab.name" :label="tab.label" />
        </el-tabs>
      </div>

      <!-- 操作按钮组：原在表单页签内，现置于头部行右侧；加载中不渲染，避免空表单被提交 -->
      <div v-if="showActionBar && !loading" class="header-actions">
        <!-- 打印对话框：按钮并入业务按钮序列，仅模板命中时出现（自带触发器隐藏，由按钮项通过 ref 打开） -->
        <PrintEntryDialog
          ref="printEntryRef"
          hide-trigger
          v-if="!isMobile && printTemplateReady && printDataId"
          :business-id="effectiveBusinessId"
          :data-id="printDataId"
          :workflow-id="printWorkflowId"
          :node-id="printNodeId"
          :disabled="actionLoading"
        />
        <template v-if="pageMode === 'create'">
          <el-button :disabled="actionLoading" @click="handleClose">取消</el-button>
          <!-- 外部只读模型不可写：不渲染保存/提交入口（新建模式本就不应进入，兜底不提供提交） -->
          <el-button v-if="workflowId && !isExternalModel" :disabled="actionLoading" :loading="saveLoading"
                     @click="handleCreateSave">保存</el-button>
          <el-button v-if="!isExternalModel" type="primary" :disabled="actionLoading" :loading="submitting"
                     @click="handleCreateSubmit">提交</el-button>
        </template>
        <template v-else-if="pageMode === 'task'">
          <!-- 外部只读模型不可写：任务页仅保留关闭，避免审批动作写入外部数据 -->
          <template v-if="isExternalModel">
            <el-button :disabled="actionLoading" @click="handleClose">关闭</el-button>
          </template>
          <template v-else-if="isStartNodeTask">
            <el-badge is-dot type="primary" class="approve-comment-badge" :hidden="!hasCommentDraft">
              <el-button class="approve-comment-btn" :disabled="actionLoading" @click="commentDialogVisible = true">
                <el-tooltip content="处理意见" placement="top">
                  <el-icon><EditPen /></el-icon>
                </el-tooltip>
              </el-button>
            </el-badge>
            <BizFormActionButtons :items="startActionItems" :disabled="actionLoading" :placement="moreMenuPlacement" />
          </template>
          <template v-else>
            <!-- 处理意见（选填）：固定第 1 个操作位；点击打开居中对话框填写，非空时圆点提示；与退回/转办等操作弹窗共用同一份草稿 -->
            <el-badge is-dot type="primary" class="approve-comment-badge" :hidden="!hasCommentDraft">
              <el-button class="approve-comment-btn" :disabled="actionLoading" @click="commentDialogVisible = true">
                <el-tooltip content="处理意见" placement="top">
                  <el-icon><EditPen /></el-icon>
                </el-tooltip>
              </el-button>
            </el-badge>
            <!-- 业务按钮按固定顺序取前 2 个行内，其余（含打印）收进「更多」：批准、退回、作废、保存、转办、加签、抄送、打印 -->
            <BizFormActionButtons :items="reviewActionItems" :disabled="actionLoading" :placement="moreMenuPlacement" />
          </template>
        </template>
        <template v-else-if="pageMode === 'deleteFlow'">
          <el-button :disabled="actionLoading" @click="handleClose">取消</el-button>
          <el-button v-if="!isExternalModel" type="danger" :disabled="actionLoading" :loading="submitting"
                     @click="handleDeleteSubmit">提交删除申请</el-button>
        </template>
        <template v-else-if="pageMode === 'flowEdit'">
          <el-button :disabled="actionLoading" @click="handleClose">取消</el-button>
          <el-button v-if="!isExternalModel" type="primary" :disabled="actionLoading" :loading="submitting"
                     @click="handleFlowEditSubmit">提交</el-button>
        </template>
        <template v-else>
          <BizFormActionButtons :items="detailActionItems" :disabled="actionLoading" :placement="moreMenuPlacement" />
        </template>
      </div>
    </div>

    <div v-loading="loading" class="page-body">
      <!-- 编辑流程在途提示：审批中的修改尚未写入正式数据（task 页展示待生效暂存值、detail 页展示正式旧值） -->
      <el-alert
        v-if="pendingEditHint"
        class="pending-edit-alert"
        type="warning"
        :closable="false"
        show-icon
        :title="pendingEditHint"
      />
      <!-- 外部只读模型：数据来自外部数据源，页面整体只读且不提供提交/保存入口 -->
      <el-alert
        v-if="isExternalModel"
        class="external-readonly-alert"
        type="info"
        :closable="false"
        show-icon
        title="外部只读模型，数据来自外部数据源，不支持修改"
      >
        <template v-if="pageMode === 'create'" #default>外部只读模型不支持新增数据，请返回列表查看。</template>
      </el-alert>
      <!-- 业务模型已删除降级：悬挂待办无法进入办理（表单/流程上下文均不可用），仅作可读提示 -->
      <el-result
        v-if="pageMode === 'modelMissing'"
        class="model-missing-result"
        icon="warning"
        title="该流程业务模型已被删除，请联系管理员处理"
      />
      <!-- 页面不可用降级：加载失败/无权限/未配置工作流等场景，只展示原因与关闭入口，不提供任何提交能力 -->
      <el-result
        v-if="pageMode === 'unavailable'"
        class="model-missing-result"
        icon="error"
        title="页面不可用"
        :sub-title="unavailableHint"
      >
        <template #extra>
          <el-button @click="handleClose">关闭</el-button>
        </template>
      </el-result>
      <!-- 表单 / 流程图 / 处理意见 / 数据变更 页签内容（页签头 PC 走头部 el-tabs 导航、移动端走原生头） -->
      <el-tabs v-if="pageMode !== 'modelMissing' && pageMode !== 'unavailable'" v-model="activeTab" class="page-tabs">
        <el-tab-pane name="form" label="表单">
          <div class="main-area">
            <!-- 删除流程审批：只展示删除提示与原因，不渲染业务表单（审批通过后删除数据） -->
            <div v-if="isDeleteFlowReview" class="delete-flow-review">
              <el-result icon="warning" title="删除业务数据审批" sub-title="本条流程审批通过后将删除对应业务数据及其附件，请确认是否批准。" />
              <el-descriptions v-if="flowData?.deleteReason" :column="1" border>
                <el-descriptions-item label="删除原因">{{ flowData.deleteReason }}</el-descriptions-item>
              </el-descriptions>
            </div>
            <!-- 发起删除申请：只填删除原因，审批通过后删除数据 -->
            <div v-else-if="pageMode === 'deleteFlow'" class="delete-flow-submit">
              <el-alert
                type="warning"
                :closable="false"
                show-icon
                title="删除申请审批通过后将删除该业务数据及其附件，删除后不可恢复。"
              />
              <el-form label-width="110px">
                <el-form-item label="删除原因">
                  <el-input
                    v-model="deleteReason"
                    type="textarea"
                    :rows="4"
                    maxlength="500"
                    show-word-limit
                    placeholder="请输入删除原因（选填）"
                  />
                </el-form-item>
              </el-form>
            </div>
            <!-- 计算字段：试算值 / 读时计算展示值（服务端写库前仍强制重算，这里只做展示与单条重算入口） -->
            <el-card v-if="calcPanelFields.length && !isDeleteFlowReview" shadow="never" class="calc-card">
              <div class="calc-card-header">
                <span class="calc-card-title">计算字段</span>
                <el-button
                  v-if="calcFormEditable && trialCalcFields.length"
                  link
                  type="primary"
                  :loading="calcTrialRunning"
                  @click="runCalcTrial(true)"
                >
                  重新试算
                </el-button>
              </div>
              <div v-for="key in calcPanelFields" :key="key" class="calc-item">
                <div class="calc-item-label">
                  <span class="calc-item-name">{{ calcFieldName(key) }}</span>
                  <el-tag v-if="isReadTimeCalc(key)" size="small" type="warning" effect="plain">展示值</el-tag>
                  <el-tag v-else-if="calcEntry(key).status === 'success'" size="small" type="info" effect="plain">试算值</el-tag>
                </div>
                <div class="calc-item-value">
                  <span v-if="calcEntry(key).status === 'running'" class="calc-pending">计算中…</span>
                  <span v-else-if="calcEntry(key).status === 'failed'" class="calc-failed">
                    {{ calcEntry(key).message || "计算失败" }}
                  </span>
                  <span v-else-if="calcEntry(key).status === 'success'">{{ formatCalcValue(key, calcEntry(key).value) }}</span>
                  <span v-else>{{ formatCalcValue(key, calcCurrentValue(key)) }}</span>
                  <span v-if="calcEntry(key).costMs != null" class="calc-cost">{{ calcEntry(key).costMs }}ms</span>
                </div>
                <div class="calc-item-actions">
                  <el-button
                    v-if="calcFormEditable && trialCalcFields.includes(key) && calcEntry(key).status === 'failed'"
                    size="small"
                    :disabled="calcTrialRunning"
                    @click="runCalcTrial(true)"
                  >
                    重试
                  </el-button>
                  <el-button
                    v-if="canRecalc(key)"
                    size="small"
                    :loading="calcRecalcLoading[key] === true"
                    @click="recalcCalcField(key)"
                  >
                    重算
                  </el-button>
                </div>
              </div>
            </el-card>
            <el-card v-if="!isDeleteFlowReview && pageMode !== 'deleteFlow'" shadow="never" class="form-card">
              <PageRenderer
                v-if="renderSchema"
                :key="rendererKey"
                ref="rendererRef"
                :schema="renderSchema"
                :initial-data="initialData"
                :device="device"
                @change="onRendererChange"
              />
              <el-form
                v-else-if="visibleAutoFields.length"
                ref="autoFormRef"
                :model="autoForm"
                :rules="autoRules"
                label-width="110px"
                class="auto-form"
              >
                <el-form-item
                  v-for="f in visibleAutoFields"
                  :key="f.fieldKey"
                  :label="f.name"
                  :prop="f.fieldKey"
                  :class="{ 'openloom-perm-readonly': fieldDisabled(f.fieldKey) || f.type === 'BILL_NO' }"
                >
                  <el-input-number
                    v-if="f.type === 'INTEGER' || f.type === 'DECIMAL'"
                    v-model="autoForm[f.fieldKey]"
                    style="width: 100%"
                    :disabled="fieldDisabled(f.fieldKey)"
                    controls-position="right"
                  />
                  <el-switch
                    v-else-if="f.type === 'BOOLEAN'"
                    v-model="autoForm[f.fieldKey]"
                    :disabled="fieldDisabled(f.fieldKey)"
                  />
                  <el-date-picker
                    v-else-if="f.type === 'DATE'"
                    v-model="autoForm[f.fieldKey]"
                    type="date"
                    value-format="YYYY-MM-DD"
                    placeholder="请选择日期"
                    style="width: 100%"
                    :disabled="fieldDisabled(f.fieldKey)"
                  />
                  <el-date-picker
                    v-else-if="f.type === 'DATETIME'"
                    v-model="autoForm[f.fieldKey]"
                    type="datetime"
                    value-format="YYYY-MM-DD HH:mm:ss"
                    placeholder="请选择时间"
                    style="width: 100%"
                    :disabled="fieldDisabled(f.fieldKey)"
                  />
                  <el-time-picker
                    v-else-if="f.type === 'TIME'"
                    v-model="autoForm[f.fieldKey]"
                    value-format="HH:mm:ss"
                    placeholder="请选择时间"
                    style="width: 100%"
                    :disabled="fieldDisabled(f.fieldKey)"
                  />
                  <el-input
                    v-else-if="f.type === 'LONG_TEXT'"
                    v-model="autoForm[f.fieldKey]"
                    type="textarea"
                    :rows="3"
                    :disabled="fieldDisabled(f.fieldKey)"
                  />
                  <el-input
                    v-else-if="f.type === 'BILL_NO'"
                    v-model="autoForm[f.fieldKey]"
                    placeholder="系统自动生成"
                    disabled
                  />
                  <el-input
                    v-else
                    v-model="autoForm[f.fieldKey]"
                    :placeholder="`请输入${f.name}`"
                    :disabled="fieldDisabled(f.fieldKey)"
                  />
                </el-form-item>
              </el-form>
              <el-empty v-else-if="!loading" description="暂无表单内容" />
            </el-card>
          </div>
        </el-tab-pane>
        <template v-if="hasFlowContext || hasChanges">
          <!-- 流程图页签：懒加载，激活时才渲染以获得正确画布尺寸 -->
          <el-tab-pane v-if="hasFlowContext" name="flow" label="流程图" lazy>
            <div class="flow-pane">
              <div class="flow-canvas">
                <WorkflowEditor readonly :model-value="flowDefinition" :flow-status="flowStatus" />
              </div>
            </div>
          </el-tab-pane>
          <!-- 处理意见页签：泛微版式流转记录（共享组件，服务端分页；懒挂载即拉取第一页） -->
          <el-tab-pane v-if="hasFlowContext" name="records" label="处理意见" lazy>
            <div class="records-pane records-pane--records">
              <FlowRecordList :instance-id="currentInstanceId" :refresh-token="recordsRefreshToken" />
            </div>
          </el-tab-pane>
          <!-- 数据变更页签：流程办理/管理态直改共用留痕，有变更记录即显示（分页表格，变更人/时间/IP + 详情弹窗） -->
          <el-tab-pane v-if="hasChanges" name="changes" label="数据变更" lazy>
            <div class="table-box changes-pane">
              <ProTable
                :key="changeTableKey"
                :columns="changeColumns"
                :request-api="fetchChanges"
                :show-search="false"
                :tool-button="false"
                :page-size="CHANGE_PAGE_SIZE"
              >
                <template #operatorName="scope">
                  <FlowUserLink v-if="scope.row.operatorId" :user-id="scope.row.operatorId" :name="scope.row.operatorName" />
                  <span v-else>{{ scope.row.operatorName || "系统" }}</span>
                </template>
                <!-- 来源流程：该笔变更出自哪次流程实例；当前实例显示「当前」，非当前为超链接（新浏览器页签跳转），空=直改等无实例来源 -->
                <template #instanceTitle="scope">
                  <span v-if="!scope.row.instanceId">—</span>
                  <span v-else-if="scope.row.instanceId === currentInstanceId">当前</span>
                  <el-link
                    v-else
                    type="primary"
                    underline="never"
                    @click="openInstanceInNewTab(scope.row.instanceId)"
                  >
                    {{ scope.row.instanceTitle || scope.row.instanceId }}
                  </el-link>
                </template>
                <template #operation="scope">
                  <el-tooltip content="详情" placement="top">
                    <el-button class="minBtn" icon="View" link type="info" @click="openChangeDetail(scope.row)" />
                  </el-tooltip>
                </template>
              </ProTable>
            </div>
          </el-tab-pane>
          <!-- 历史流程页签：该数据的全部流程实例（建档 + 各次编辑），仅详情模式且实例数 > 1 时出现；
               列出实例标题（当前实例标注「当前」）/状态/发起时间，点击「查看」在新浏览器页签打开目标流程页面 -->
          <el-tab-pane v-if="pageMode === 'detail' && dataInstances.length > 1" name="history" label="历史流程" lazy>
            <div class="records-pane">
              <el-table :data="dataInstances" size="small">
                <el-table-column label="标题" min-width="220" show-overflow-tooltip>
                  <template #default="{ row }">
                    <span>{{ row.title || row.id }}</span>
                    <el-tag v-if="row.id === currentInstanceId" class="current-instance-tag" type="primary" size="small" effect="plain">当前</el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="状态" width="100">
                  <template #default="{ row }">
                    <el-tag v-if="row.state && STATE_MAP[row.state]" :type="STATE_MAP[row.state].type" size="small">
                      {{ STATE_MAP[row.state].label }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column prop="startTime" label="发起时间" min-width="160" />
                <el-table-column label="操作" width="70" fixed="right">
                  <template #default="{ row }">
                    <el-tooltip v-if="row.id !== currentInstanceId" content="查看流程" placement="top">
                      <el-button class="minBtn" icon="View" link type="primary" @click="openInstanceInNewTab(row.id)" />
                    </el-tooltip>
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </el-tab-pane>
          <!-- 子流程页签：父实例下挂的子流程实例（标题/当前节点/状态，可跳转查看） -->
          <el-tab-pane v-if="childrenInstances.length" name="children" label="子流程" lazy>
            <div class="records-pane">
              <el-table :data="childrenInstances" size="small">
                <el-table-column prop="title" label="标题" min-width="200" show-overflow-tooltip />
                <el-table-column prop="nodeName" label="当前节点" min-width="140" show-overflow-tooltip />
                <el-table-column label="状态" width="100">
                  <template #default="{ row }">
                    <el-tag :type="row.stateType" size="small">{{ row.stateLabel }}</el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="操作" width="70" fixed="right">
                  <template #default="{ row }">
                    <el-tooltip content="查看子流程" placement="top">
                      <el-button class="minBtn" icon="View" link type="primary" @click="openInstanceDetail(row.instanceId)" />
                    </el-tooltip>
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </el-tab-pane>
        </template>
      </el-tabs>
    </div>

    <!-- 处理意见对话框：富文本编辑器（支持 Ctrl-V 粘贴图片），内容实时写入共享草稿 commentDraft -->
    <el-dialog
      v-model="commentDialogVisible"
      title="处理意见"
      :width="commentDialogWidth"
      :close-on-click-modal="false"
      append-to-body
    >
      <RichTextEditor v-model="commentDraft" :height="COMMENT_EDITOR_HEIGHT" enable-image-upload />
      <template #footer>
        <el-button type="primary" @click="commentDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 操作对话框：退回/转办/加签/抄送/作废 -->
    <el-dialog
      v-model="operateDialog.visible"
      :title="operateDialogTitle"
      :width="operateDialogWidth"
      :close-on-click-modal="false"
      append-to-body
    >
      <el-form label-width="80px">
        <el-form-item v-if="operateDialog.action === 'transfer'" label="转办给" required>
          <SelectUser v-model="transferUserId" :limit="1" placeholder="请选择转办人" />
        </el-form-item>
        <el-form-item v-if="operateDialog.action === 'addSign'" label="加签给" required>
          <SelectUser v-model="operateDialog.userIds" :limit="20" placeholder="请选择加签人员" />
        </el-form-item>
        <el-form-item v-if="operateDialog.action === 'cc'" label="抄送给" required>
          <SelectUser v-model="operateDialog.userIds" :limit="20" placeholder="请选择抄送人员" />
        </el-form-item>
        <!-- 退回目标：候选由后端按节点驳回策略计算，多于一个时须由审批人选择 -->
        <el-form-item
          v-if="operateDialog.action === 'reject' && rejectTargetOptions.length > 1"
          label="退回目标"
          required
        >
          <el-radio-group v-model="operateDialog.targetNodeId">
            <el-radio v-for="item in rejectTargetOptions" :key="item.nodeId" :value="item.nodeId">
              {{ item.nodeName }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="意见" :required="commentRequired">
          <RichTextEditor v-model="commentDraft" :height="operateDialogEditHeight" enable-image-upload />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="operateDialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="operateDialog.submitting" @click="submitOperateDialog">确定</el-button>
      </template>
    </el-dialog>

    <!-- 「由上一节点指定人员」弹窗：提交前为下游配置 prev 的人工节点指定处理人（取消=终止本次提交） -->
    <el-dialog
      v-model="prevDialog.visible"
      title="指定处理人"
      width="480px"
      :close-on-click-modal="false"
      append-to-body
      @close="cancelPrevAssignees"
    >
      <div v-for="item in prevDialog.items" :key="item.nodeId" class="prev-assignee-item">
        <div class="prev-assignee-label">{{ item.nodeName }}</div>
        <SelectUser
          v-model="item.userIds"
          :limit="item.allowMultiple ? 20 : 1"
          :placeholder="item.allowMultiple ? '请选择处理人（可多选）' : '请选择处理人'"
          :role-ids="item.scope?.roleIds"
          :post-ids="item.scope?.postIds"
          :dept-ids="item.scope?.deptIds"
        />
        <div v-if="hasPrevScope(item.scope)" class="prev-assignee-scope-tip">{{ formatPrevScopeTip(item) }}</div>
      </div>
      <template #footer>
        <el-button @click="cancelPrevAssignees">取消</el-button>
        <el-button type="primary" @click="confirmPrevAssignees">确定</el-button>
      </template>
    </el-dialog>

    <!-- 数据变更详情弹窗 -->
    <ChangeDetailDialog ref="changeDetailRef" />

    <!-- 并发冲突差异对照弹窗：重载后逐项比对「我改的值」与「数据库现值」 -->
    <ConflictDiffDialog ref="conflictDiffRef" @fill="applyConflictValues" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, provide } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { EditPen } from "@element-plus/icons-vue";
import PageRenderer from "@/components/designer/renderer/PageRenderer.vue";
import { RUNTIME_STATES_KEY, createRuntimeStates } from "@/components/designer/hooks/useRuntimeState";
import { PREVIEW_MODE_KEY } from "@/components/designer/materials/useFormItem";
import { provideUploadContext, type UploadContext } from "@/components/designer/hooks/useUploadContext";
import { common as commonApi } from "@/api/modules/system/common";
import WorkflowEditor from "@/components/WorkflowEditor/index.vue";
import type { WorkflowDefinition, FlowInstanceStatus } from "@/components/WorkflowEditor/types";
import type { PageSchema } from "@/components/designer/types";
import { collectPermDeps, resolveField } from "@/components/ConditionGroupEditor/evaluate";
import type { FieldPermValue, FieldTypes } from "@/components/ConditionGroupEditor/types";
import SelectUser from "@/components/SelectUser/index.vue";
import RichTextEditor from "@/components/RichTextEditor/index.vue";
import FlowUserLink from "./FlowUserLink.vue";
import FlowRecordList from "./FlowRecordList.vue";
import ChangeDetailDialog from "./changeDetailDialog.vue";
import ConflictDiffDialog from "./conflictDiffDialog.vue";
import PrintEntryDialog from "./printTemplate/PrintEntryDialog.vue";
import { loadPrintTemplates } from "./printTemplate/printTemplateDiscovery";
import BizFormActionButtons from "./BizFormActionButtons.vue";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps } from "@/components/ProTable/interface";
import { bizDataApi } from "@/api/modules/system/bizData";
import { bizCalcApi } from "@/api/modules/system/bizCalc";
import { flowApi } from "@/api/modules/system/flow";
import type { Result } from "@/api/interface";
import { CALC_DEFAULT_DEBOUNCE, parseCalcConfig } from "@/utils/bizCalcConfig";
import { resetCalcTokens, setCalcTrialToken } from "@/utils/calcContext";
import {
  autoFormFields,
  defaultForField,
  normalizeBizData,
  pickDirtyData,
  pickMainModelData,
} from "@/components/designer/materials/biz/bizFormData";
import { isMobileBrowser } from "@/utils/browser";
import { FLOW_STATE_MAP as STATE_MAP, canDeleteStartTask, isFlowDraft } from "@/utils/flowState";
import { formatPrevScopeTip, hasPrevScope } from "@/utils/flowPrevScope";
import { useUserStore } from "@/stores/modules/user";
import { renderTitleTemplate } from "@/components/designer/utils/createFormTitle";
import {
  applyFieldPermToSchema,
  buildFieldPermSnapshot,
  editableForSubmitByPerm,
  filterSubRowsForSubmit as filterSubRowsForSubmitByPerm,
  isFieldDisabledByPerm,
  isFieldHiddenByPerm,
  resolveRequiredByPerm as resolveRequiredByPermOf,
  validateSubTableRequired as validateSubTableRequiredByPerm,
  type FieldPermContext,
  type FieldPermSnapshot,
  type FlowPageMode
} from "@/utils/flowFormPerm";
import { normalizeFlowComment } from "@/utils/flowRecord";
import { createBizDataLoadedTrigger } from "@/utils/bizDataLoadedEvent";

defineOptions({ name: "BizFormPage" });

// 独立渲染场景：启用预览校验 + 页面级运行时状态（仿 ViewPreview）
provide(PREVIEW_MODE_KEY, true);
provide(RUNTIME_STATES_KEY, createRuntimeStates());

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

const isMobile = isMobileBrowser();
const device = isMobile ? "mobile" : "pc";

type PageMode = "init" | "unavailable" | "create" | "task" | "detail" | "flowEdit" | "deleteFlow" | "modelMissing";
type OperateAction = "reject" | "transfer" | "addSign" | "cc" | "void";

// ==================== 状态 ====================

const loading = ref(false);
const submitting = ref(false);
const saveLoading = ref(false);
/** 新增提交幂等键：同一提交会话内复用，成功或表单重置后清空，避免双击/重试生成重复数据 */
const submitRequestId = ref("");
/** 草稿删除中：独立于保存的进度态，操作区互斥 */
const draftDeleting = ref(false);
/** 操作区互斥：任一提交/保存进行中时整组按钮禁用，防止并发操作 */
const actionLoading = computed(() => submitting.value || saveLoading.value || draftDeleting.value);
/** 页签激活：表单 / 流程图 / 处理意见 / 数据变更 / 子流程 */
const activeTab = ref<"form" | "flow" | "records" | "changes" | "history" | "children">("form");

/** 处理意见列表刷新信号：页面数据重载（任务/实例切换、流程操作完成）后自增，通知记录组件回到第 1 页重拉 */
const recordsRefreshToken = ref(0);

const pageMode = ref<PageMode>("init");
const flowData = ref<FlowFormData | null>(null);
const startForm = ref<BizStartForm | null>(null);
const detailData = ref<Record<string, any> | null>(null);
/** PageRenderer 重建键：模式/数据源切换时强制重建，避免旧表单数据残留 */
const rendererKey = ref(0);

const rendererRef = ref<InstanceType<typeof PageRenderer>>();
const autoFormRef = ref();
const autoForm = reactive<Record<string, any>>({});
/** 创建模式下的业务数据草稿ID（文件上传上下文用） */
const draftId = ref<string | null>(null);
/** 页面不可用原因（unavailable 模式展示） */
const unavailableHint = ref("");
/** 删除申请原因（deleteFlow 模式提交） */
const deleteReason = ref("");
/**
 * 视图表单的实时值镜像（由 PageRenderer 的 change 事件同步）。
 *
 * 字段权限的动态条件要跟着用户输入实时切换，但 PageRenderer 的 getData() 返回整行浅拷贝，
 * 直接放进 computed 会把依赖扩散到全部字段；这里只按条件引用的字段逐个读取（见 permCtx）。
 */
const rendererData = reactive<Record<string, any>>({});

const operateDialog = reactive({
  visible: false,
  action: "" as "" | OperateAction,
  userIds: [] as string[],
  /** 退回目标节点ID（仅退回且候选多于一个时由用户选择） */
  targetNodeId: "",
  submitting: false,
});
/** 当前节点的退回候选目标（服务端下发；候选唯一时直接退回，无需选择） */
const rejectTargetOptions = computed<FlowRejectTarget[]>(() => flowData.value?.rejectTargets ?? []);
const transferUserId = ref("");
/** 处理意见草稿（富文本 HTML，选填）：入口对话框与退回/转办等操作弹窗共用；非空时入口图标带小圆点 */
const commentDraft = ref("");
const commentDialogVisible = ref(false);
/** 处理意见对话框宽度基数（PC，px）：退回/作废/转办/抄送操作对话框宽度 = 本值 + 100 */
const COMMENT_DIALOG_WIDTH = 750;
/** 意见编辑区高度：处理意见对话框与退回/作废（强制意见）操作对话框保持一致 */
const COMMENT_EDITOR_HEIGHT = 350;
/** 处理意见对话框宽度：移动端收窄防溢出 */
const commentDialogWidth = computed(() => (isMobile ? "92%" : `${COMMENT_DIALOG_WIDTH}px`));
/** 操作对话框宽度：退回/作废/转办/抄送比处理意见对话框宽 100px；加签维持原宽 */
const operateDialogWidth = computed(() =>
  operateDialog.action === "addSign" ? "560px" : isMobile ? "92%" : `${COMMENT_DIALOG_WIDTH + 100}px`
);
/** 操作对话框意见编辑区高度：退回/作废与处理意见对话框等高；转办/抄送再加 30px；加签维持原高 */
const operateDialogEditHeight = computed(() => {
  if (operateDialog.action === "addSign") return 200;
  return commentRequired.value ? COMMENT_EDITOR_HEIGHT : COMMENT_EDITOR_HEIGHT + 30;
});

/**
 * 处理意见文本化判空（实现见 utils/flowRecord.ts，与移动端办理页共用同一口径）。
 */
const normalizeComment = normalizeFlowComment;

/** 草稿是否有有效内容（入口圆点提示用） */
const hasCommentDraft = computed(() => !!normalizeComment(commentDraft.value));

/** 「由上一节点指定人员」弹窗：本次提交将到达的下游 prev 人工节点，每组选人后才允许确定 */
const prevDialog = reactive({
  visible: false,
  items: [] as {
    nodeId: string;
    nodeName: string;
    allowMultiple: boolean;
    scope?: FlowPrevAssigneeScope;
    /** 是否展示范围明细（节点配置开关：开=列具体角色/岗位/部门，关=只提示有限定） */
    prevScopeTip: boolean;
    /** 范围明细名称（开关开启时后端下发，按配置顺序） */
    scopeRoleNames?: string[];
    scopePostNames?: string[];
    scopeDeptNames?: string[];
    /** 单选（limit=1）时组件回写 string，提交前经 normalizePrevUserIds 归一化 */
    userIds: string | string[];
  }[],
});
/** 弹窗结果回执（确定=载荷 / 取消=null）；settle 时先置空再关窗，关闭事件不会重复 resolve */
let prevDialogResolve: ((payload: Record<string, string[]> | null) => void) | null = null;

const changeDetailRef = ref<InstanceType<typeof ChangeDetailDialog>>();
const conflictDiffRef = ref<InstanceType<typeof ConflictDiffDialog>>();

function openChangeDetail(change: FlowDataChange) {
  changeDetailRef.value?.acceptParams({ change });
}

// ==================== query 参数 ====================

const businessId = computed(() => (route.query.businessId as string) || "");
const modelId = computed(() => (route.query.modelId as string) || "");
const dataIdQuery = computed(() => (route.query.id as string) || "");
const workflowId = computed(() => (route.query.workflowId as string) || "");
const instanceIdQuery = computed(() => (route.query.instanceId as string) || "");
// 业务组件配置的详情视图（列表打开详情时随 URL 传入；查看人未参与流程时的展示视图）
const detailViewCode = computed(() => (route.query.detailViewCode as string) || "");
const detailViewVersion = computed(() => (route.query.detailViewVersion as string) || "");
// 业务列表配置的新增页标题模板（支持 {businessName} 等变量，仅 create 模式消费）
const createFormTitleQuery = computed(() => (route.query.createFormTitle as string) || "");

/** 当前页面上传组件使用的业务上下文 */
const uploadContext = computed<UploadContext | null>(() => {
  if (pageMode.value === "create") {
    return draftId.value ? { type: "BIZ_DATA_DRAFT", id: draftId.value, modelId: modelId.value || undefined } : null;
  }
  const mId = flowData.value?.modelId ?? modelId.value;
  const instId = flowData.value?.instanceId;
  const dataId = flowData.value?.dataId ?? dataIdQuery.value;
  if (instId) {
    return { type: "FLOW", id: instId, modelId: mId || undefined };
  }
  if (dataId) {
    return { type: "BIZ_DATA", id: dataId, modelId: mId || undefined };
  }
  return null;
});
provideUploadContext(uploadContext);

// ==================== 打印入口上下文 ====================

/** 业务模块ID：实例入口 URL 只含实例ID，优先取实例回带的业务模块 */
const effectiveBusinessId = computed(() => flowData.value?.businessId ?? businessId.value);
/** 可打印的数据ID（流程表单取实例数据ID，详情/编辑取 URL 数据ID；新建模式为空） */
const printDataId = computed(() => (pageMode.value === "create" ? "" : flowData.value?.dataId ?? dataIdQuery.value));
/** 当前流程节点ID（有值时优先匹配节点绑定的打印模板） */
const printNodeId = computed(() => flowData.value?.nodeId ?? "");
/** 当前工作流ID（节点绑定 refId 以 workflowId:nodeId 存储，工作流级绑定回退匹配） */
const printWorkflowId = computed(() => flowData.value?.workflowId ?? workflowId.value ?? "");

// ==================== 派生数据 ====================

const fields = computed<BizDataModelField[]>(() => flowData.value?.fields ?? startForm.value?.fields ?? []);
const autoFields = computed(() => autoFormFields(fields.value));

/**
 * 外部只读模型判定：storageType 由流程/发起数据下发（缺失按平台库 LOCAL）。
 * 外部模型数据来自外部数据源，不建表、不可写，表单整体只读且不提供提交/保存入口。
 */
const isExternalModel = computed(() => (flowData.value?.storageType ?? startForm.value?.storageType) === "EXTERNAL");

/** 打印对话框实例：打印按钮并入业务按钮序列，由按钮项通过 ref 打开 */
const printEntryRef = ref<InstanceType<typeof PrintEntryDialog>>();
/** 打印模板预检结果：当前数据命中任一启用模板才把打印按钮并入按钮区 */
const printTemplateReady = ref(false);
/** 预检请求序号：业务/流程/节点/模式切换时丢弃过期响应 */
let printTemplateSeq = 0;

/**
 * 预检当前数据可用的打印模板
 * <p>匹配口径与打印对话框一致（节点 → 工作流 → 业务）；只读任务页与详情页参与预检，
 * 编辑/编辑流程/新建、外部只读模型与移动端不显示打印。请求失败静默隐藏按钮，
 * 避免无模板的业务上常驻一个点了才报错的入口。</p>
 */
const checkPrintTemplate = async () => {
  const seq = ++printTemplateSeq;
  const printable =
    !isMobile &&
    !isExternalModel.value &&
    !flowData.value?.deleteFlow &&
    !!effectiveBusinessId.value &&
    !!printDataId.value &&
    (pageMode.value === "task" || pageMode.value === "detail");
  if (!printable) {
    printTemplateReady.value = false;
    return;
  }
  try {
    const list = await loadPrintTemplates({
      businessId: effectiveBusinessId.value,
      workflowId: printWorkflowId.value,
      nodeId: printNodeId.value
    });
    if (seq !== printTemplateSeq) return;
    printTemplateReady.value = list.length > 0;
  } catch (error) {
    if (seq !== printTemplateSeq) return;
    printTemplateReady.value = false;
    console.warn("[biz-form] 打印模板预检失败", error);
  }
};

watch([effectiveBusinessId, pageMode, printDataId, printWorkflowId, printNodeId, isExternalModel], () => {
  void checkPrintTemplate();
});
/** 自动表单可见字段：字段权限为隐藏的不渲染（提交载荷同样剔除） */
const visibleAutoFields = computed(() => autoFields.value.filter(f => !fieldHidden(f.fieldKey)));
/**
 * 已提交基线覆盖：保存成功后后端版本号 +1，但页面不会重新加载，
 * 继续拿旧基线二次保存必然触发假的并发冲突。这里在本地把基线推进到刚提交的值（见 advanceBaseline）。
 * 每次重新加载表单都要清空（见 initFormState）。
 */
const savedBaseline = ref<Record<string, any> | null>(null);
const savedVersion = ref<string | null>(null);
const initialData = computed(
  () => savedBaseline.value ?? flowData.value?.data ?? detailData.value ?? startForm.value?.data ?? {},
);
/**
 * 乐观锁基线版本号：随提交原样带回，期间被他人推进过则后端拒绝写入。
 * 后端 longAsString 让它以字符串下发；本地推进用接口回传的值，不做「基线 +1」推断（见 advanceBaseline）。
 * 无流程实例的详情页（管理态直改）基线取独立详情行下发值的兜底；流程编辑取 startForm 随现有数据下发的 dataVersion。
 */
const baselineVersion = computed(
  () =>
    savedVersion.value ??
    (flowData.value?.version == null ? null : String(flowData.value.version)) ??
    (detailData.value?.version == null ? null : String(detailData.value.version)) ??
    (startForm.value?.dataVersion == null ? null : String(startForm.value.dataVersion)),
);

// ==================== 数据变更（分页） ====================

/** 每页变更记录条数 */
const CHANGE_PAGE_SIZE = 20;
/** 变更记录总数：页签显隐依据（有记录才出现；由各加载入口探测刷新） */
const changesTotal = ref(0);
const hasChanges = computed(() => changesTotal.value > 0);
/** 变更表重建键：页面加载/流程操作后递增，已激活的页签强制重查 */
const changeTableKey = ref(0);
/** 变更页数据上下文：任务/详情/无实例详情共用（模型与数据ID随实例上下文回填） */
const changeModelId = computed(() => flowData.value?.modelId ?? modelId.value);
const changeDataId = computed(() => flowData.value?.dataId ?? dataIdQuery.value);

/** 变更记录表格列：自定义单元格走同名插槽（operatorName/instanceTitle/operation） */
const changeColumns: ColumnProps[] = [
  { prop: "operatorName", label: "变更人", minWidth: 120 },
  { prop: "instanceTitle", label: "来源流程", minWidth: 150, showOverflowTooltip: true },
  { prop: "createTime", label: "变更时间", minWidth: 160 },
  { prop: "ip", label: "IP", minWidth: 130 },
  { prop: "operation", label: "操作", width: 70, fixed: "right" },
];

/** 变更记录分页请求（ProTable requestApi） */
async function fetchChanges(params: any) {
  const { data } = await bizDataApi().changes({
    modelId: String(changeModelId.value ?? ""),
    dataId: String(changeDataId.value ?? ""),
    pageNum: params?.pageNum ?? 1,
    pageSize: params?.pageSize ?? CHANGE_PAGE_SIZE,
  });
  return { data };
}

/** 探测变更记录条数（pageSize=1 只取 total）：保留「有记录才显示页签」语义，同时触发已激活页签重查 */
async function probeChanges() {
  const mId = changeModelId.value;
  const dId = changeDataId.value;
  if (!mId || !dId) {
    changesTotal.value = 0;
    changeTableKey.value++;
    return;
  }
  try {
    const { data } = await bizDataApi().changes({
      modelId: String(mId),
      dataId: String(dId),
      pageNum: 1,
      pageSize: 1,
    });
    changesTotal.value = Number(data?.total ?? 0);
  } catch {
    // 探测失败按无记录处理：页签隐藏，不阻断页面主流程
    changesTotal.value = 0;
  }
  changeTableKey.value++;
}

/** 子流程页签行：父实例下的子实例清单（标题/当前节点/状态），状态码转展示标签与标签色 */
const childrenInstances = computed(() =>
  (flowData.value?.children ?? []).map((child) => {
    const state = child.state ? STATE_MAP[child.state] : null;
    return {
      instanceId: child.instanceId,
      title: child.title ?? "",
      nodeName: child.nodeName ?? "",
      stateLabel: state?.label ?? child.state ?? "",
      stateType: state?.type ?? ("info" as const),
    };
  }),
);

/**
 * 头部页签导航项：与下方 .page-tabs 的面板共用 activeTab，头部 pane 仅作导航。
 * 流程图/处理意见仅流程上下文下出现；数据变更按有无变更记录、历史流程按详情模式多实例、子流程按有无子实例出现
 */
const TAB_ITEMS = computed(() => {
  const items = [{ name: "form", label: "表单" }];
  if (hasFlowContext.value) {
    items.push({ name: "flow", label: "流程图" }, { name: "records", label: "处理意见" });
  }
  if (hasChanges.value) items.push({ name: "changes", label: "数据变更" });
  if (pageMode.value === "detail" && dataInstances.value.length > 1) items.push({ name: "history", label: "历史流程" });
  if (childrenInstances.value.length) items.push({ name: "children", label: "子流程" });
  return items;
});

const permSet = computed(() => new Set(flowData.value?.permissions ?? []));
const editableSet = computed(() => new Set(flowData.value?.editableFields ?? []));
const hasFlowContext = computed(() => !!flowData.value?.progress);
const flowDefinition = computed<WorkflowDefinition | null>(
  () => (flowData.value?.progress?.definition as WorkflowDefinition) ?? null,
);
const flowStatus = computed<FlowInstanceStatus | null>(
  () => (flowData.value?.progress?.status ?? null) as unknown as FlowInstanceStatus | null,
);

const isStartNodeTask = computed(() => {
  const nodeId = flowData.value?.nodeId;
  const nodes = flowDefinition.value?.nodes;
  if (!nodeId || !nodes) return false;
  return nodes.some((n) => n.id === nodeId && n.type === "start");
});

/** 开始节点任务来自草稿实例（DRAFT：保存 / 提交 / 删除） */
const isFlowDraftInstance = computed(() => isFlowDraft(flowData.value?.state));

/** 开始节点属性（实时版本行）：删除策略用于删除入口显隐与确认文案 */
const startNodeProps = computed(
  () => (flowDefinition.value?.nodes?.find(n => n.type === "start")?.properties ?? {}) as { deletePolicy?: unknown },
);

/** 开始节点删除入口：与后端 canCancelInstance 同源（草稿排除 never，退回态仅 always 放行） */
const showCancelDraftBtn = computed(() =>
  canDeleteStartTask(flowData.value?.state, startNodeProps.value.deletePolicy),
);

/**
 * 操作区显隐：初始化/不可用/模型缺失不显示（不可用页自带关闭按钮）；
 * 任务模式需实例数据；新增模式需发起表单就绪且已绑定工作流（无工作流不允许新增）
 */
const showActionBar = computed(() => {
  if (pageMode.value === "init" || pageMode.value === "unavailable" || pageMode.value === "modelMissing") return false;
  if (pageMode.value === "task") return !!flowData.value;
  if (pageMode.value === "create") return !!startForm.value && !!workflowId.value;
  return true;
});

const pageTitle = computed(() => {
  if (flowData.value?.title) return flowData.value.title;
  const billNo = initialData.value?.bill_no;
  if (billNo) return String(billNo);
  if (pageMode.value === "create") {
    const template = createFormTitleQuery.value.trim();
    if (!template) return "新增业务数据";
    const rendered = renderTitleTemplate(template, {
      businessName: startForm.value?.businessName ?? "",
      userName: userStore.userInfo?.userName ?? "",
      userRealName: userStore.userInfo?.name ?? ""
    }).trim();
    return rendered || "新增业务数据";
  }
  if (pageMode.value === "flowEdit") return "编辑业务数据";
  if (pageMode.value === "deleteFlow") return "删除业务数据";
  return "业务表单";
});

const stateInfo = computed(() => (flowData.value?.state ? STATE_MAP[flowData.value.state] : null));

/**
 * 编辑流程在途提示（页顶）：审批中的修改尚未写入正式数据。
 * task 页展示待生效的暂存值、detail 页展示正式旧值；发起/编辑态与普通流程不显示。
 */
const pendingEditHint = computed(() => {
  if (!flowData.value?.pendingEdit) return "";
  if (pageMode.value === "task") return "以下为审批中的修改内容，通过后生效";
  if (pageMode.value === "detail") return "修改审批中：当前显示正式数据，通过后生效";
  return "";
});

/**
 * 删除流程审批展示标记：本实例为删除业务数据的流程（task 办理态或 detail 查看态）。
 * 命中时只展示删除提示与原因，不渲染业务表单（后端已不下发数据/schema/权限）。
 */
const isDeleteFlowReview = computed(
  () => !!flowData.value?.deleteFlow && (pageMode.value === "task" || pageMode.value === "detail")
);

/** 当前生效的字段权限配置（后端下发；为空表示未启用）：发起/流程编辑模式取开始节点配置，任务/详情取当前节点配置 */
const fieldPerm = computed(() => {
  if (pageMode.value === "create" || pageMode.value === "flowEdit") return startForm.value?.fieldPerm ?? null;
  return flowData.value?.fieldPerm ?? null;
});

/** 当前登录用户命中的角色ID：字段权限规则中角色条件的求值依据（后端按登录用户下发，空=无角色） */
const fieldPermRoleCodes = computed<string[]>(() => {
  if (pageMode.value === "create" || pageMode.value === "flowEdit") return startForm.value?.fieldPermRoleCodes ?? [];
  return flowData.value?.fieldPermRoleCodes ?? [];
});

/** 字段类型表：条件值归一化要按类型走数值/日期分支（子表 code 不在模型字段里，按空/非空判定即可） */
const fieldTypes = computed<FieldTypes>(() => {
  const map: FieldTypes = {};
  for (const f of fields.value) map[f.fieldKey] = f.type;
  return map;
});

/**
 * 条件求值依赖的字段集合。
 *
 * renderSchema 每次重算都要深拷贝整棵 schema，所以只能让它依赖这几个字段的实时值：
 * 纯静态权限配置下该集合为空，用户输入完全不触发重算。
 */
const permDeps = computed(() => collectPermDeps(fieldPerm.value));

/** 条件求值上下文：只读被引用的字段，优先取视图实时值，回落自动表单与数据行 */
const permCtx = computed<Record<string, unknown>>(() => {
  const picked: Record<string, any> = {};
  for (const key of permDeps.value) {
    if (key in rendererData) picked[key] = rendererData[key];
    else if (key in autoForm) picked[key] = autoForm[key];
    else picked[key] = initialData.value?.[key];
  }
  // 与提交载荷同形：后端校验时 merge 的是 normalizeBizData 之后的数据，
  // 这里同样归一（BOOLEAN 的 1/true、数值型空串），避免两端对同一取值判出不同结果
  return normalizeBizData(picked, fields.value);
});

/** 字段权限求值模式：不可用/删除申请页不渲染可编辑表单，统一按详情只读口径求值 */
const permPageMode = computed<FlowPageMode>(() => {
  switch (pageMode.value) {
    case "create":
    case "task":
    case "detail":
    case "flowEdit":
    case "modelMissing":
      return pageMode.value;
    default:
      return "detail";
  }
});

/** 字段权限求值上下文：模式/配置/角色/条件值与字段类型（与移动端办理页共用同一套纯逻辑） */
const fieldPermCtx = computed<FieldPermContext>(() => ({
  mode: permPageMode.value,
  perm: fieldPerm.value,
  roleCodes: fieldPermRoleCodes.value,
  ctx: permCtx.value,
  types: fieldTypes.value
}));

/**
 * 权限判定结果快照。
 *
 * 这里承载「主表字段四档 + 子表行/列权限」，renderSchema 只依赖它序列化后的字符串：
 * 用户在条件字段里连续输入时权限结果没变，快照字符串相同，整棵 schema 就不会反复深拷贝；
 * 只有跨过阈值那一刻（字段由只读变必填）才重算一次。
 */
const permSnapshot = computed<FieldPermSnapshot | null>(() => {
  const src = flowData.value?.schema ?? startForm.value?.schema;
  return buildFieldPermSnapshot(fieldPermCtx.value, fields.value, src?.components);
});

/** 快照字符串（renderSchema 的稳定性屏障；不含条件字段原始值） */
const permStateKey = computed<string>(() => (permSnapshot.value ? JSON.stringify(permSnapshot.value) : ""));

/** 字段禁用判定（自动表单回退路径）：实现见 utils/flowFormPerm.ts，与移动端共用 */
function fieldDisabled(fieldKey: string): boolean {
  return (
    isExternalModel.value ||
    calcFieldKeys.value.has(fieldKey) ||
    isFieldDisabledByPerm(fieldPermCtx.value, fieldKey, editableSet.value)
  );
}

/** 字段是否隐藏（自动表单回退路径）：实现见 utils/flowFormPerm.ts，与移动端共用 */
function fieldHidden(fieldKey: string): boolean {
  return isFieldHiddenByPerm(fieldPermCtx.value, fieldKey);
}

/**
 * 按字段权限折算必填标记（绑定当前页面上下文，供自动表单校验规则使用）：
 * 设计期必填与权限 REQUIRED 取并集，不随页面模式（发起/任务/草稿/详情）清除。
 */
function resolveRequiredByPerm(perm: FieldPermValue | null, designRequired: boolean): boolean {
  return resolveRequiredByPermOf(!!fieldPerm.value, perm, designRequired);
}

/** 单据号字段key集合：后端仅系统生成，视图 schema 路径强制只读 */
const billNoFields = computed(() => new Set(fields.value.filter((f) => f.type === "BILL_NO").map((f) => f.fieldKey)));

/** 计算字段key集合：服务端在写库前重算覆盖，页面恒只读且不进提交载荷 */
const calcFieldKeys = computed(() => new Set(fields.value.filter((f) => f.calcEnabled === true).map((f) => f.fieldKey)));

/** 外部只读模型的全部字段key：并入 lockedFields 与计算字段同口径，字段权限四档的隐藏语义仍保留 */
const externalLockedKeys = computed<Set<string>>(
  () => new Set(isExternalModel.value ? fields.value.map((f) => f.fieldKey) : [])
);

// ==================== 计算字段：试算与单条重算 ====================

/** 计算字段配置表（字段键 → 解析后的配置）：试算开关/防抖/存储方式按字段读取 */
const calcConfigMap = computed(() => {
  const map = new Map<string, BizCalcConfig>();
  for (const f of fields.value) {
    if (f.calcEnabled === true) map.set(f.fieldKey, parseCalcConfig(f.calcConfig));
  }
  return map;
});

/** 表单是否可写：试算只在可写页面自动触发（只读详情页无需试算） */
const calcFormEditable = computed(
  () =>
    pageMode.value === "create" ||
    pageMode.value === "task" ||
    pageMode.value === "flowEdit"
);

/** 开启实时试算的计算字段：一次请求覆盖全部，顺序以字段声明为准 */
const trialCalcFields = computed(() =>
  fields.value
    .filter((f) => f.calcEnabled === true && calcConfigMap.value.get(f.fieldKey)?.trialEnabled === true)
    .map((f) => f.fieldKey)
);

/** 试算防抖：多字段取最小配置值（合并为一次请求，按最灵敏的字段触发） */
const calcTrialDebounce = computed(() => {
  const values = trialCalcFields.value.map(
    (key) => calcConfigMap.value.get(key)?.trialDebounce ?? CALC_DEFAULT_DEBOUNCE
  );
  return values.length ? Math.min(...values) : CALC_DEFAULT_DEBOUNCE;
});

/** 计算面板字段：读时计算字段恒展示（展示值）；物化字段仅在可写页面且开启试算时展示 */
const calcPanelFields = computed(() =>
  fields.value
    .filter((f) => {
      if (f.calcEnabled !== true) return false;
      if (f.calcStorage === "READ_TIME") return true;
      return calcFormEditable.value && calcConfigMap.value.get(f.fieldKey)?.trialEnabled === true;
    })
    .map((f) => f.fieldKey)
);

/** 当前业务数据行ID（新增态为空：没有可重算的目标行） */
const calcRecordId = computed(() => flowData.value?.dataId ?? dataIdQuery.value ?? "");

type CalcTrialStatus = "idle" | "running" | "success" | "failed";

interface CalcTrialEntry {
  status: CalcTrialStatus;
  value?: any;
  message?: string;
  costMs?: number;
}

/** 试算结果（字段键 → 状态/值/失败原因/耗时） */
const calcTrialState = reactive<Record<string, CalcTrialEntry>>({});
const calcTrialRunning = ref(false);
/** 单条重算进度（按字段） */
const calcRecalcLoading = reactive<Record<string, boolean>>({});
let calcTrialTimer: ReturnType<typeof setTimeout> | null = null;
/** 试算请求序号：丢弃过期响应（连续输入只认最后一次） */
let calcTrialSeq = 0;
/** 上一次参与调度的输入摘要：计算结果回写表单不改变输入，据此避免自我触发 */
let calcTrialDigest = "";

/** 计算字段名称（面板展示用） */
function calcFieldName(fieldKey: string): string {
  return fields.value.find((f) => f.fieldKey === fieldKey)?.name ?? fieldKey;
}

/** 是否读时计算字段（不落库，仅展示） */
function isReadTimeCalc(fieldKey: string): boolean {
  return fields.value.find((f) => f.fieldKey === fieldKey)?.calcStorage === "READ_TIME";
}

/** 面板条目（未结算时给 idle 占位，模板无需空判） */
function calcEntry(fieldKey: string): CalcTrialEntry {
  return calcTrialState[fieldKey] ?? { status: "idle" };
}

/** 计算字段当前表单值（未试算/试算失败时回显已落库值） */
function calcCurrentValue(fieldKey: string): any {
  return renderSchema.value && rendererRef.value ? rendererData[fieldKey] : autoForm[fieldKey];
}

/** 按字段类型归一化试算入参：数字/布尔以真实类型提交，字符串会在公式里破坏数值运算 */
function normalizeCalcInput(type: string | undefined, raw: any): any {
  if (raw === "" || raw === undefined || raw === null) return null;
  if (type === "INTEGER" || type === "DECIMAL") {
    const num = Number(raw);
    return Number.isNaN(num) ? raw : num;
  }
  if (type === "BOOLEAN") return raw === true || raw === "true" || raw === 1 || raw === "1";
  return raw;
}

/** 表单当前原始值（视图取实时镜像，自动表单取本地对象） */
function collectCalcSourceData(): Record<string, any> {
  return renderSchema.value && rendererRef.value ? { ...rendererData } : { ...autoForm };
}

/** 试算载荷：主表字段按类型归一化（计算字段旧值一并带上，后端按依赖顺序覆盖） */
function buildCalcTrialData(): Record<string, any> {
  const source = renderSchema.value && rendererRef.value ? (rendererRef.value.getData() ?? {}) : { ...autoForm };
  const data: Record<string, any> = {};
  for (const f of fields.value) {
    if (!(f.fieldKey in source)) continue;
    data[f.fieldKey] = normalizeCalcInput(f.type, source[f.fieldKey]);
  }
  return data;
}

/** 输入摘要（排除计算字段结果）：判断输入是否真的变化，避免结果回写触发自我调度 */
function calcInputDigest(): string {
  const source = collectCalcSourceData();
  const input: Record<string, any> = {};
  for (const f of fields.value) {
    if (f.calcEnabled === true) continue;
    if (!(f.fieldKey in source)) continue;
    input[f.fieldKey] = normalizeCalcInput(f.type, source[f.fieldKey]);
  }
  return JSON.stringify(input);
}

/** 计算值展示：布尔转是/否，对象转 JSON，空值显示占位符 */
function formatCalcValue(fieldKey: string, value: any): string {
  if (value === null || value === undefined || value === "") return "—";
  const type = fields.value.find((f) => f.fieldKey === fieldKey)?.type;
  if (type === "BOOLEAN") return value === true || value === "true" ? "是" : "否";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** 试算/重算结果回写表单：计算字段只读，回写仅用于展示（服务端写库前仍强制重算） */
function applyCalcValues(values: Record<string, any>) {
  if (!Object.keys(values).length) return;
  if (renderSchema.value && rendererRef.value) {
    rendererRef.value.setFieldValues?.(values);
    onRendererChange();
  } else {
    Object.assign(autoForm, values);
  }
}

/** 清空试算状态与令牌（换单/重载/离开页面时调用） */
function resetCalcState() {
  if (calcTrialTimer) {
    clearTimeout(calcTrialTimer);
    calcTrialTimer = null;
  }
  calcTrialSeq++;
  calcTrialRunning.value = false;
  calcTrialDigest = "";
  for (const key of Object.keys(calcTrialState)) delete calcTrialState[key];
  resetCalcTokens();
}

/** 防抖调度试算：连续输入合并为一次请求；只读页面与无试算字段时不调度 */
function scheduleCalcTrial() {
  if (!calcFormEditable.value || !trialCalcFields.value.length) return;
  if (calcTrialTimer) clearTimeout(calcTrialTimer);
  calcTrialTimer = setTimeout(() => {
    calcTrialTimer = null;
    void runCalcTrial();
  }, calcTrialDebounce.value);
}

/**
 * 执行试算：一次覆盖全部开启试算的字段，结果写回表单并登记试算令牌。
 *
 * @param force true=跳过输入摘要比对（手动「重新试算」/失败重试）
 */
async function runCalcTrial(force = false) {
  const mid = flowData.value?.modelId ?? modelId.value;
  const targets = trialCalcFields.value;
  if (!mid || !targets.length || !calcFormEditable.value) return;
  const digest = calcInputDigest();
  if (!force && digest === calcTrialDigest) return;
  calcTrialDigest = digest;
  const seq = ++calcTrialSeq;
  calcTrialRunning.value = true;
  targets.forEach((key) => {
    calcTrialState[key] = { status: "running" };
  });
  try {
    const { data } = await bizCalcApi().preview({
      modelId: String(mid),
      recordId: calcRecordId.value || undefined,
      data: buildCalcTrialData(),
      fields: targets,
    });
    if (seq !== calcTrialSeq) return;
    const values: Record<string, any> = {};
    (data?.items ?? []).forEach((item) => {
      if (item.status === "SUCCESS") {
        calcTrialState[item.fieldKey] = { status: "success", value: item.value, costMs: item.costMs };
        values[item.fieldKey] = item.value;
      } else {
        calcTrialState[item.fieldKey] = {
          status: "failed",
          message: item.message || "计算失败",
          costMs: item.costMs,
        };
      }
    });
    if (data?.trialToken) setCalcTrialToken(data.trialToken);
    applyCalcValues(values);
  } catch {
    // 失败提示由全局拦截器接管，这里只落面板状态，避免停留在「计算中」
    if (seq === calcTrialSeq) {
      targets.forEach((key) => {
        calcTrialState[key] = { status: "failed", message: "试算失败" };
      });
    }
  } finally {
    if (seq === calcTrialSeq) calcTrialRunning.value = false;
  }
}

/** 计算字段是否提供单条重算入口：物化 + 配置允许 + 有数据行 */
function canRecalc(fieldKey: string): boolean {
  if (isReadTimeCalc(fieldKey)) return false;
  if (!calcRecordId.value) return false;
  return calcConfigMap.value.get(fieldKey)?.recalcable === true;
}

/** 单条重算：只重算目标字段并写库留痕，返回结果回写表单 */
async function recalcCalcField(fieldKey: string) {
  const mid = flowData.value?.modelId ?? modelId.value;
  const recordId = calcRecordId.value;
  if (!mid || !recordId || calcRecalcLoading[fieldKey]) return;
  calcRecalcLoading[fieldKey] = true;
  try {
    const { data } = await bizCalcApi().recalc({
      modelId: String(mid),
      recordId: String(recordId),
      fields: [fieldKey],
    });
    const item = (data?.items ?? []).find((i) => i.fieldKey === fieldKey);
    if (!item) return;
    if (item.status === "SUCCESS") {
      calcTrialState[fieldKey] = { status: "success", value: item.value, costMs: item.costMs };
      applyCalcValues({ [fieldKey]: item.value });
      ElMessage.success(`${calcFieldName(fieldKey)} 已重算`);
    } else {
      calcTrialState[fieldKey] = { status: "failed", message: item.message || "重算失败", costMs: item.costMs };
      ElMessage.warning(`${calcFieldName(fieldKey)}：${item.message || "重算失败"}`);
    }
  } finally {
    calcRecalcLoading[fieldKey] = false;
  }
}

/** 表单值变化后防抖试算（含自动表单回退路径） */
watch(
  () => [rendererData, autoForm],
  () => scheduleCalcTrial(),
  { deep: true }
);

onBeforeUnmount(() => resetCalcState());

/** 流程标题虚拟内置字段：不落动态表列，仅发起模式可编辑（任务/详情模式改写标题无效，由后端注入实例标题只读回显） */
const FLOW_TITLE_FIELD = "flow_title";

/** 视图 schema：按模式应用权限控制（单据号恒禁用；任务/详情再叠加字段权限；深拷贝避免污染源数据） */
const renderSchema = computed<PageSchema | null>(() => {
  const src = flowData.value?.schema ?? startForm.value?.schema ?? null;
  if (!src) return null;
  const cloned = JSON.parse(JSON.stringify(src)) as PageSchema;
  if (isMobile) {
    // 独立页有自己的滚动，关闭页面级下拉刷新避免手势冲突
    cloned.pageProps = { ...(cloned.pageProps ?? {}), pullRefresh: false };
  }
  // 先读快照字符串再解析：本 computed 因此只依赖「权限判定结果」，不依赖条件字段的原始值
  const stateKey = permStateKey.value;
  const snapshot = stateKey ? (JSON.parse(stateKey) as FieldPermSnapshot) : null;
  // 四档打标（含子表行/列权限）见 utils/flowFormPerm.ts，与移动端办理页共用同一实现
  applyFieldPermToSchema(cloned.components ?? [], snapshot, {
    permCtx: fieldPermCtx.value,
    billNoFields: billNoFields.value,
    flowTitleField: FLOW_TITLE_FIELD,
    editableFields: editableSet.value,
    lockedFields: new Set([...calcFieldKeys.value, ...externalLockedKeys.value])
  });
  return cloned;
});

/**
 * 自动表单校验规则（仅新增/流程编辑/任务办理启用）：
 * 设计期必填与节点 REQUIRED 取并集，不随页面模式清除；校验只在提交类动作执行。
 */
const autoRules = computed(() => {
  const mode = pageMode.value;
  if (mode !== "create" && mode !== "flowEdit" && mode !== "task") return {};
  const rules: Record<string, Array<{ required: boolean; message: string; trigger: string }>> = {};
  for (const f of autoFields.value) {
    if (f.type === "BILL_NO") continue;
    const perm = fieldPerm.value
      ? resolveField(fieldPerm.value, f.fieldKey, permCtx.value, fieldTypes.value, fieldPermRoleCodes.value)
      : null;
    if (resolveRequiredByPerm(perm, f.required === true)) {
      rules[f.fieldKey] = [{ required: true, message: `请输入${f.name}`, trigger: "blur" }];
    }
  }
  return rules;
});

function hasPerm(perm: string): boolean {
  return permSet.value.has(perm);
}

const operateDialogTitle = computed(() => {
  const map: Record<OperateAction, string> = {
    reject: "退回",
    transfer: "转办",
    addSign: "加签",
    cc: "抄送",
    void: "作废",
  };
  return operateDialog.action ? map[operateDialog.action] : "";
});
const commentRequired = computed(() => operateDialog.action === "reject" || operateDialog.action === "void");

// ==================== 任务操作按钮（人工审批节点） ====================

/** 操作按钮条目：任务审批、开始节点、详情页共用 */
interface FormActionItem {
  /** 单项标识 */
  key: string;
  label: string;
  /** Element 按钮 type（不传为默认样式） */
  type?: "primary" | "warning" | "danger";
  plain?: boolean;
  /** 布尔快照：在 computed 内读取 .value，v-for 内嵌套 ref 不会被模板自动解包 */
  loading?: boolean;
  handler: () => void;
}

/** 人工节点按钮全集（固定顺序）；处理意见入口结构特殊，由模板单独渲染且恒占第 1 个操作位 */
const taskActionItems = computed<FormActionItem[]>(() => {
  const items: FormActionItem[] = [
    { key: "approve", label: "批准", type: "primary", loading: submitting.value, handler: handleApprove },
  ];
  if (hasPerm("reject")) items.push({ key: "reject", label: "退回", type: "warning", plain: true, handler: () => openOperateDialog("reject") });
  if (hasPerm("void")) items.push({ key: "void", label: "作废", type: "danger", plain: true, handler: () => openOperateDialog("void") });
  if (hasPerm("save")) items.push({ key: "save", label: "保存", loading: saveLoading.value, handler: handleFlowSave });
  if (hasPerm("transfer")) items.push({ key: "transfer", label: "转办", plain: true, handler: () => openOperateDialog("transfer") });
  if (hasPerm("addSign")) items.push({ key: "addSign", label: "加签", plain: true, handler: () => openOperateDialog("addSign") });
  if (hasPerm("cc")) items.push({ key: "cc", label: "抄送", plain: true, handler: () => openOperateDialog("cc") });
  return items;
});

/** 打印按钮项：模板预检命中才生成，排在业务按钮最后，随「更多」收敛 */
const printActionItem = computed<FormActionItem | null>(() =>
  printTemplateReady.value
    ? { key: "print", label: "打印", handler: () => printEntryRef.value?.open() }
    : null
);

/** 人工节点按钮：业务全集 + 打印 */
const reviewActionItems = computed<FormActionItem[]>(() => {
  const items = [...taskActionItems.value];
  if (printActionItem.value) items.push(printActionItem.value);
  return items;
});

/**
 * 开始节点任务按钮：保存 / 提交（或重新提交）/ 删除（按删除策略）/ 打印。
 * 处理意见入口仍在模板中单独占位，本列表按「前 2 个行内 + 其余更多」收敛。
 */
const startActionItems = computed<FormActionItem[]>(() => {
  const items: FormActionItem[] = [];
  if (isFlowDraftInstance.value) {
    items.push({ key: "save", label: "保存", loading: saveLoading.value, handler: handleFlowSave });
    items.push({ key: "submit", label: "提交", type: "primary", loading: submitting.value, handler: handleResubmit });
  } else {
    if (hasPerm("save")) items.push({ key: "save", label: "保存", loading: saveLoading.value, handler: handleFlowSave });
    items.push({ key: "submit", label: "重新提交", type: "primary", loading: submitting.value, handler: handleResubmit });
  }
  // 删除入口由开始节点删除策略实时决定（草稿排除 never，退回态仅 always），与后端同源
  if (showCancelDraftBtn.value) {
    items.push({ key: "delete", label: "删除", type: "danger", plain: true, loading: draftDeleting.value, handler: handleCancelDraft });
  }
  if (printActionItem.value) items.push(printActionItem.value);
  return items;
});

/** 详情页按钮：打印 / 关闭（打印在业务按钮之后、关闭之前） */
const detailActionItems = computed<FormActionItem[]>(() => {
  const items: FormActionItem[] = [];
  if (printActionItem.value) items.push(printActionItem.value);
  items.push({ key: "close", label: "关闭", handler: handleClose });
  return items;
});

/** 「更多」菜单弹出方向：移动端底部固定栏向上、PC 头部行向下（Element 的 fallback 只会翻到同轴向的 start） */
const moreMenuPlacement = computed<"bottom-end" | "top-end">(() => (isMobile ? "top-end" : "bottom-end"));

// ==================== 数据加载 ====================

function resetAutoForm() {
  for (const key of Object.keys(autoForm)) delete autoForm[key];
}

/** 用数据源初始化自动表单（仅无视图回退场景使用） */
function initAutoForm(source?: Record<string, any> | null) {
  resetAutoForm();
  const src = source ?? detailData.value;
  for (const f of autoFields.value) {
    autoForm[f.fieldKey] = src?.[f.fieldKey] ?? defaultForField(f);
  }
}

/**
 * PageRenderer 表单值变化：同步实时值镜像，驱动字段权限的动态条件重算。
 * 不用事件载荷而取 getData()：载荷第三参是组件内部的响应式对象，镜像里应存普通快照。
 */
function onRendererChange() {
  Object.assign(rendererData, rendererRef.value?.getData());
}

/**
 * 用数据源播种视图值镜像：PageRenderer 重建后要等挂载完成才发 change，
 * 而首屏的字段权限必须按数据行求值（与后端 ctx=DB 当前行一致），否则动态条件初值会算错。
 */
function resetRendererData(source?: Record<string, any> | null) {
  for (const key of Object.keys(rendererData)) delete rendererData[key];
  Object.assign(rendererData, source ?? initialData.value);
}

/**
 * 业务视图「表单数据加载完成」事件：数据回填后由本页主动触发。
 * 放在 PageRenderer 之外触发是刻意的——动态页面即使 schema 里带该键也不会执行。
 * 等 nextTick 让 rendererKey 重建出的新实例挂载完成；token 丢弃过期回调防止快速切换串号。
 */
const fireDataLoaded = createBizDataLoadedTrigger({
  getRenderer: () => rendererRef.value,
  getSnapshot: source => ({
    data: source ?? initialData.value,
    pageMode: pageMode.value,
    businessId: flowData.value?.businessId ?? businessId.value,
    dataId: flowData.value?.dataId ?? dataIdQuery.value,
    instanceId: flowData.value?.instanceId ?? instanceIdQuery.value,
    taskId: flowData.value?.myTaskId || "",
    device
  })
});

/** 各加载入口共用的表单初值播种：先清掉上一条记录的已提交基线，再重置自动表单与视图值镜像 */
function initFormState(source?: Record<string, any> | null) {
  savedBaseline.value = null;
  savedVersion.value = null;
  initAutoForm(source);
  resetRendererData(source);
  // 换单/重载后旧试算结果与令牌全部作废，按新数据重新调度（只读页面不调度）
  resetCalcState();
  scheduleCalcTrial();
  void fireDataLoaded(source);
}

/**
 * 保存成功后推进本地基线。
 *
 * 后端把本次脏字段写入并推进版本，页面不重新加载，所以基线要在本地同步推进。
 * 版本号必须用接口回传的值而不是「基线 +1」：基线过期但改动不相交时，后端会自动重放到
 * 当前版本（见 updateDataRow 的 Level 2 合并），版本号可能一次跳好几级；用 +1 推断会让
 * 二次保存拿着偏小的基线去撞自己上一次的写入，报出一个谁也看不懂的假冲突。
 *
 * @param dirty   本次实际提交的脏字段载荷
 * @param version 接口回传的写入后版本号（longAsString 序列化为字符串）；缺省时保留原本地版本
 */
function advanceBaseline(dirty: Record<string, any>, version?: string | null) {
  savedBaseline.value = { ...initialData.value, ...dirty };
  if (version != null) savedVersion.value = String(version);
}

/**
 * 本次载荷里是否包含新增的明细行（没有行 ID 的行）。
 *
 * 明细保存是按行 ID 的 upsert，新行的 ID 只有服务端知道。不把它们取回来，
 * 下一次提交时这些行匹配不上任何现行行，会被当成「删旧行 + 插新行」重写一遍：
 * 数据不会错，但行 ID 白换一次，变更审计里也会多出删除与新增。
 *
 * @param dirty 本次实际提交的脏字段载荷
 * @returns true 表示需要重新加载表单以取回服务端分配的行 ID
 */
function insertedNewSubRows(dirty: Record<string, any>): boolean {
  const subKeys: string[] = flowData.value?.subModelKeys ?? startForm.value?.subModelKeys ?? [];
  return subKeys.some(key => Array.isArray(dirty[key])
    && dirty[key].some((row: any) => row == null || row.id == null || row.id === ""));
}

async function loadCreate() {
  // 系统不允许无工作流直接新增：未绑定工作流时直接置为不可用，不请求表单也不允许提交
  if (!workflowId.value || !modelId.value) {
    pageMode.value = "unavailable";
    unavailableHint.value = "当前入口未绑定工作流，系统不允许无工作流直接新增业务数据，请联系管理员配置工作流";
    return;
  }
  pageMode.value = "create";
  const [{ data: draft }, { data }] = await Promise.all([
    commonApi().prepareDraft({ businessId: businessId.value, modelId: modelId.value }),
    bizDataApi().getStartForm({
      businessId: businessId.value,
      workflowId: workflowId.value,
      device
    })
  ]);
  if (draft) {
    draftId.value = draft;
  }
  startForm.value = data ?? null;
  rendererKey.value++;
  initFormState();
}

/**
 * 流程编辑：现有数据 + 开始节点字段权限（对已有数据发起编辑流程，修改先入暂存、审批通过后写入正式数据）。
 *
 * getStartForm 带数据行 ID 时后端回填 data 与 dataVersion：表单初值取现有数据，
 * 提交时携带 dataVersion 作乐观锁基线。
 */
async function loadFlowEdit() {
  if (!workflowId.value || !dataIdQuery.value) {
    pageMode.value = "unavailable";
    unavailableHint.value = "缺少工作流或业务数据，无法发起编辑流程";
    return;
  }
  pageMode.value = "flowEdit";
  const { data } = await bizDataApi().getStartForm({
    businessId: businessId.value,
    workflowId: workflowId.value,
    dataId: dataIdQuery.value,
    device
  });
  startForm.value = data ?? null;
  rendererKey.value++;
  initFormState(data?.data);
}

/** 该数据关联的全部流程实例（建档 + 各次编辑），「历史流程」页签数据源（仅详情模式展示） */
const dataInstances = ref<FlowInstanceListItem[]>([]);

/**
 * 加载「历史流程」清单（id 倒序）。
 * 上下文优先取实例详情回带值：实例直开时 URL 不含模型/数据参数，详情行已带 modelId/dataId。
 */
async function loadDataInstances() {
  const mId = flowData.value?.modelId ?? modelId.value;
  const dId = flowData.value?.dataId ?? dataIdQuery.value;
  if (!mId || !dId) {
    dataInstances.value = [];
    return;
  }
  const { data } = await flowApi().instanceListByData({ modelId: String(mId), dataId: String(dId) });
  dataInstances.value = data ?? [];
}

/**
 * 加载实例表单页：页面是审批态还是查看态由服务端判定（当前登录人在本实例还有待办即审批态），
 * 前端不参与判定、也不把身份写进 URL。
 *
 * @param instanceId 流程实例ID
 * @param taskId     指定办理的待办任务（同实例多条待办切换用，缺省取服务端给出的最新一条）
 */
async function loadInstanceDetail(instanceId: string, taskId?: string) {
  //切换实例/待办时清空处理意见草稿，避免串到下一条
  commentDraft.value = "";
  const { data } = await flowApi().instanceDetail({
    instanceId,
    device,
    detailViewCode: detailViewCode.value || undefined,
    detailViewVersion: detailViewVersion.value || undefined,
    taskId: taskId || undefined,
  });
  flowData.value = data;
  if (data?.modelMissing) {
    // 业务模型已被删除（悬挂实例）：降级为可读提示，表单与流程上下文均不可用
    changesTotal.value = 0;//降级页无页签导航，清掉上一条记录的变更探测残留
    pageMode.value = "modelMissing";
    return;
  }
  pageMode.value = data?.mode === "task" ? "task" : "detail";
  rendererKey.value++;
  recordsRefreshToken.value++;
  initFormState(data?.data);
  await loadDataInstances();
  void probeChanges();
}

/**
 * 同实例多条待办时切换办理对象：只重载表单，不改变 URL。
 *
 * @param taskId 选中的待办任务ID
 */
async function switchPendingTask(taskId: string | number) {
  if (!currentInstanceId.value) return;
  loading.value = true;
  try {
    await loadInstanceDetail(currentInstanceId.value, String(taskId));
  } finally {
    loading.value = false;
  }
}

async function loadDetail() {
  // 实例ID直开：业务/模型上下文由实例详情接口按实例回填
  if (instanceIdQuery.value) {
    await loadInstanceDetail(instanceIdQuery.value);
    return;
  }
  const { data: summary } = await flowApi().instanceByData({
    modelId: modelId.value,
    dataId: dataIdQuery.value,
  });
  if (summary?.myPendingTaskId && summary.instanceId) {
    // 当前用户有待办：URL 归一为实例入口，页面身份交给服务端判定
    normalizeInstanceRoute(summary.instanceId);
    await loadInstanceDetail(summary.instanceId, summary.myPendingTaskId);
    return;
  }
  if (summary?.instanceId) {
    // 有实例但当前人无待办：同样归一为实例入口（查看态），刷新后业务上下文由实例回带
    normalizeInstanceRoute(summary.instanceId);
    await loadInstanceDetail(summary.instanceId);
    return;
  }
  // 无流程实例：只读展示业务数据；变更记录探测与详情并行（供「数据变更」页签显隐）
  pageMode.value = "detail";
  const [res] = await Promise.all([
    bizDataApi().get({
      modelId: modelId.value,
      id: dataIdQuery.value,
    }),
    probeChanges(),
  ]);
  detailData.value = res.data ?? null;
  if (businessId.value) {
    const { data } = await bizDataApi().getStartForm({
      businessId: businessId.value,
    });
    startForm.value = data ?? null;
    // 业务组件配置了详情视图则覆盖自动表单 schema（未配置/视图失效时静默维持自动表单）
    const detailSchema = await loadDetailViewSchema();
    if (detailSchema && startForm.value) {
      startForm.value.schema = detailSchema;
    }
  }
  rendererKey.value++;
  initFormState(detailData.value);
}

/**
 * 详情视图 schema（无流程实例的详情展示、未配工作流的新增表单）：取业务组件配置的详情视图（编码+版本，缺省最新）。
 * 走 /bizData/getViewSchema 运行态接口（page/get/start 任一权限即可，普通用户与分享页可用）；
 * 未配置、视图已失效或接口失败时返回 null，调用方静默回落字段自动表单。
 */
async function loadDetailViewSchema() {
  if (!detailViewCode.value) return null;
  try {
    const { data } = await bizDataApi().getViewSchema({
      businessId: businessId.value,
      code: detailViewCode.value,
      version: detailViewVersion.value ? Number(detailViewVersion.value) : undefined,
    });
    return data ?? null;
  } catch {
    return null;
  }
}

/**
 * 归一实例页路由：只保留实例ID（查看人展示用的详情视图编码/版本跟随保留），
 * 页面身份与业务上下文均由实例接口回带，URL 不再承载 mode。
 *
 * @param instanceId 目标流程实例ID
 */
function normalizeInstanceRoute(instanceId?: string) {
  if (!instanceId) return;
  const query: Record<string, string> = { instanceId };
  if (detailViewCode.value) query.detailViewCode = detailViewCode.value;
  if (detailViewVersion.value) query.detailViewVersion = detailViewVersion.value;
  void router.replace({ path: "/bizForm", query });
}

// ==================== 表单数据收集 / 校验 ====================

/**
 * 本次保存需清理的附件ID。
 *
 * 必须基于完整表单值计算，不能用裁剪后的提交载荷或脏字段子集：字段权限过滤、本次未改动的
 * 既有附件都不在载荷里，按载荷做差集会把它们全部误判为「已移除」并在保存后批量删掉。
 */
function collectRemovedFileIds(): string[] {
  return rendererRef.value?.getRemovedFileIds?.() ?? [];
}

/** 保存成功后收敛文件登记表：已落库的附件不再是「会话新上传」，后续移除改走延后清理 */
function commitFileRegistry() {
  rendererRef.value?.commitFileRegistry?.();
}

/** 发起（insert）用的全量载荷：新增没有基线可比，也拿不到版本号 */
function collectFormData(): Record<string, any> {
  const fl = fields.value;
  const subKeys = flowData.value?.subModelKeys ?? startForm.value?.subModelKeys ?? [];
  // 发起人字段权限：只读/隐藏字段不进载荷（后端按权限拒绝越权键）；未启用权限时 editableForSubmit 恒放行，行为不变
  const pickEditable = (data: Record<string, any>) =>
    Object.fromEntries(Object.entries(data).filter(([key]) => editableForSubmit(key)));
  let data: Record<string, any>;
  if (renderSchema.value && rendererRef.value) {
    const raw = rendererRef.value.getData() ?? {};
    data = pickEditable(pickMainModelData(normalizeBizData(raw, fl), fl, subKeys));
  } else {
    data = pickEditable(normalizeBizData({ ...autoForm }, fl));
  }
  for (const key of subKeys) {
    if (Array.isArray(data[key])) data[key] = filterSubRowsForSubmit(key, data[key]);
  }
  return data;
}

/**
 * 子表整表提交裁剪（字段权限）：实现见 utils/flowFormPerm.ts，与移动端共用。
 *
 * @param subKey 子表模型 code
 * @param rows   当前明细行
 * @returns 裁剪后的明细行
 */
function filterSubRowsForSubmit(subKey: string, rows: any[]): any[] {
  const table = permSnapshot.value?.tables[subKey];
  return filterSubRowsForSubmitByPerm(rows, table, !!fieldPerm.value);
}

/**
 * 脏字段提交的可编辑判定：实现见 utils/flowFormPerm.ts，与移动端共用。
 *
 * @param fieldKey 列名或子表模型 code
 * @returns true 表示本次提交允许携带该字段
 */
function editableForSubmit(fieldKey: string): boolean {
  return editableForSubmitByPerm(fieldPermCtx.value, fieldKey, {
    billNoFields: billNoFields.value,
    flowTitleField: FLOW_TITLE_FIELD,
    editableFields: editableSet.value,
    lockedFields: new Set([...calcFieldKeys.value, ...externalLockedKeys.value])
  });
}

/**
 * 收集流程提交载荷：只含相对加载基线发生变化、且当前可写的字段。
 *
 * 用原始表单值而不是 normalizeBizData 的结果做比较：后者会直接丢掉数值型空串键，
 * 「把金额清空」就永远比不出变化，旧值会残留在库里。
 */
function collectDirtyFormData(): Record<string, any> {
  const raw = renderSchema.value && rendererRef.value ? (rendererRef.value.getData() ?? {}) : { ...autoForm };
  return pickDirtyData(raw, initialData.value ?? {}, fields.value, {
    subKeys: flowData.value?.subModelKeys ?? startForm.value?.subModelKeys ?? [],
    editable: editableForSubmit,
    subRowFilter: filterSubRowsForSubmit,
  });
}

/**
 * 明细表权限必填校验（el-form 无法覆盖单元格规则）：实现见 utils/flowFormPerm.ts，与移动端共用。
 */
function validateSubTableRequired(): string | null {
  if (!fieldPerm.value || !rendererRef.value) return null;
  return validateSubTableRequiredByPerm(permSnapshot.value, rendererRef.value.getData() ?? {});
}

async function validateForm(): Promise<boolean> {
  if (renderSchema.value) {
    try {
      await rendererRef.value?.validate();
    } catch (e: any) {
      // 按钮在头部、任何页签下都可点：校验失败切回表单页签，让用户看到红字提示。
      // 移动端 el-form 不可用，PageRenderer 以 Error.message 返回缺失必填项，需显式提示
      activeTab.value = "form";
      if (typeof e?.message === "string" && e.message) ElMessage.warning(e.message);
      return false;
    }
  } else if (autoFields.value.length) {
    try {
      await autoFormRef.value?.validate();
    } catch {
      activeTab.value = "form";
      return false;
    }
  } else {
    // 无视图 schema 且无字段（权限不足/模型缺失/加载异常）：禁止空表单放行，避免产生无表单内容的流程数据
    activeTab.value = "form";
    ElMessage.warning("表单不可用，无法提交");
    return false;
  }
  const subError = validateSubTableRequired();
  if (subError) {
    activeTab.value = "form";
    ElMessage.warning(subError);
    return false;
  }
  return true;
}

// ==================== 新增 ====================

/**
 * 新增「保存」：只落未生效数据并生成 DRAFT 实例（不做必填校验，必填在提交时统一拦截）。
 * 成功后原地切到该草稿的开始节点办理态（同路由仅 query 变化不会重挂载）。
 */
async function handleCreateSave() {
  if (actionLoading.value) return;
  if (!workflowId.value) {
    ElMessage.warning("当前入口未配置工作流，无法保存草稿");
    return;
  }
  saveLoading.value = true;
  try {
    const { data: result } = await bizDataApi().saveDraft({
      businessId: businessId.value,
      workflowId: workflowId.value,
      data: collectFormData(),
      sourceDraftId: draftId.value ?? undefined,
      removedFileIds: collectRemovedFileIds(),
    });
    commitFileRegistry();
    ElMessage.success("已保存草稿");
    if (!result?.instanceId) return;
    normalizeInstanceRoute(String(result.instanceId));
    activeTab.value = "form";
    flowData.value = null;
    startForm.value = null;
    await loadInstanceDetail(String(result.instanceId), result.taskId ? String(result.taskId) : undefined);
  } finally {
    saveLoading.value = false;
  }
}

async function handleCreateSubmit() {
  await doCreate();
}

/** 新增提交：必须携带工作流（系统不允许无工作流直接新增），保存并同事务发起流程 */
async function doCreate() {
  if (actionLoading.value) return;
  // 无工作流一律拒绝：直接生效场景应配置无审批工作流，而不是绕过流程
  if (!workflowId.value) {
    ElMessage.warning("当前入口未配置工作流，无法提交");
    return;
  }
  if (!(await validateForm())) return;
  submitting.value = true;
  try {
    const formData = collectFormData();
    //发起流程：「由上一节点指定人员」从开始节点探测，取消=终止本次提交
    const preset = await promptPrevAssignees({ workflowId: workflowId.value, data: formData });
    if (preset === null) return;
    if (!submitRequestId.value) {
      submitRequestId.value = crypto.randomUUID();
    }
    const { data: result } = await bizDataApi().save({
      modelId: modelId.value,
      requestId: submitRequestId.value,
      data: formData,
      startFlow: { workflowId: workflowId.value, nextAssignees: preset },
      draftId: draftId.value ?? undefined,
      removedFileIds: collectRemovedFileIds(),
    });
    submitRequestId.value = "";
    commitFileRegistry();
    ElMessage.success(result?.billNo ? `保存成功，单据号：${result.billNo}` : "保存成功");
    if (result?.instanceId) {
      normalizeInstanceRoute(String(result.instanceId));
      detailData.value = null;
      startForm.value = null;
      await loadInstanceDetail(String(result.instanceId));
    }
  } finally {
    submitting.value = false;
  }
}

// ==================== 流程编辑 ====================

/**
 * 并发冲突恢复（流程编辑）：与直改同口径——他人改动撞了同字段时，
 * 逐项对照不适用于发起场景，由用户确认后重载表单（冲突字段已由全局错误通知点名）。
 */
async function recoverFlowEditConcurrentModify(err: unknown): Promise<boolean> {
  if ((err as Result | null)?.title !== CONCURRENT_MODIFY_TITLE) return false;
  try {
    await ElMessageBox.confirm("本次改动与他人改动撞了同一字段，重新加载表单查看最新数据", CONCURRENT_MODIFY_TITLE, {
      confirmButtonText: "重新加载",
      cancelButtonText: "稍后",
      type: "warning",
    });
  } catch {
    // 稍后：保留表单现状，由用户自行决定是否继续修改
    return true;
  }
  await loadFlowEdit();
  return true;
}

/**
 * 提交流程编辑：保存改动并发起编辑流程（提交即落库，进入审批；无「审批通过后生效」快照）。
 * 成功后跳详情显示本次编辑实例（流程图/处理意见随实例上下文刷新）。
 */
async function handleFlowEditSubmit() {
  if (submitting.value || saveLoading.value) return;
  if (!(await validateForm())) return;
  submitting.value = true;
  try {
    const formData = collectFormData();
    //「由上一节点指定人员」：本次编辑提交将到达的 prev 人工节点先弹窗选人，取消=终止本次提交
    const nextAssignees = await promptPrevAssignees({
      workflowId: workflowId.value,
      modelId: modelId.value,
      dataId: dataIdQuery.value,
      data: formData,
    });
    if (nextAssignees === null) return;
    const { data: result } = await bizDataApi().editSubmit({
      modelId: modelId.value,
      dataId: dataIdQuery.value,
      workflowId: workflowId.value,
      data: formData,
      version: baselineVersion.value ?? undefined,
      nextAssignees,
      removedFileIds: collectRemovedFileIds(),
    });
    commitFileRegistry();
    ElMessage.success("提交成功");
    if (result?.instanceId) {
      normalizeInstanceRoute(String(result.instanceId));
      detailData.value = null;
      startForm.value = null;
      await loadInstanceDetail(String(result.instanceId));
    }
  } catch (err) {
    if (await recoverFlowEditConcurrentModify(err)) return;
    throw err;
  } finally {
    submitting.value = false;
  }
}

// ==================== 任务操作 ====================

const currentTaskId = computed(() => flowData.value?.myTaskId || "");
const currentInstanceId = computed(() => flowData.value?.instanceId || "");

/** 后端 FieldPermException 的固定 title：业务错误码统一是 500，只能靠 title 区分 */
const FIELD_PERM_CONFLICT_TITLE = "字段权限冲突";

/**
 * 字段权限冲突恢复。
 *
 * 流程定义支持在途热同步，权限收紧会即时生效，于是用户可能填到一半才发现某字段已不可编辑。
 * 错误内容由全局 apiResultError 通知展示，这里只负责引导刷新——重载任务即可拿到最新权限，
 * 比让用户对着过期表单反复重试省事得多。
 *
 * @returns true 表示该错误已识别并处理，调用方无需再抛出
 */
async function recoverFieldPermConflict(err: unknown): Promise<boolean> {
  if ((err as Result | null)?.title !== FIELD_PERM_CONFLICT_TITLE) return false;
  const taskId = currentTaskId.value;
  if (!taskId) return true;
  try {
    await ElMessageBox.confirm("节点字段权限已更新，重新加载表单后才能继续操作", FIELD_PERM_CONFLICT_TITLE, {
      confirmButtonText: "重新加载",
      cancelButtonText: "稍后",
      type: "warning",
    });
  } catch {
    // 放弃刷新：保留已填内容，不再重复提示
    return true;
  }
  await loadInstanceDetail(currentInstanceId.value, taskId);
  return true;
}

/** 后端 ConcurrentModifyException 的固定 title：业务错误码统一是 500，只能靠 title 区分，改一处必须同步另一处 */
const CONCURRENT_MODIFY_TITLE = "数据已被他人修改";
/** 冲突脏字段暂存前缀：重载会丢掉用户已填内容，先按 taskId 存进 sessionStorage 再重载 */
const CONFLICT_STASH_PREFIX = "bizForm:concurrent-conflict:";

function stashConflictDirty(taskId: string, dirty: Record<string, any>) {
  try {
    sessionStorage.setItem(CONFLICT_STASH_PREFIX + taskId, JSON.stringify(dirty));
  } catch {
    //隐私模式或超配额：暂存失败就退化成普通重载，不弹差异对照
  }
}

/** 取出并清除暂存的脏字段：读完即删，避免下一次冲突弹出上一次的旧值 */
function takeConflictStash(taskId: string): Record<string, any> | null {
  const key = CONFLICT_STASH_PREFIX + taskId;
  const raw = sessionStorage.getItem(key);
  sessionStorage.removeItem(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, any>) : null;
  } catch {
    return null;
  }
}

/**
 * 并发修改冲突恢复。
 *
 * 与字段权限冲突的关键差异：权限冲突重载是无损的（用户改的字段本就不该改），数据冲突重载会
 * 丢掉用户已经填了半天的内容。所以先把脏字段暂存，重载后逐项对照，由用户决定填回还是作罢。
 * 原地重试没有意义——重试用的仍是过期基线，只会再冲突一次。
 *
 * 走到这里说明后端已判定「撞了同一字段」：改动不相交的情况后端会自动重放到当前版本，
 * 用户根本看不到冲突。具体撞了哪些字段、被谁在什么时候改的，由全局 apiResultError 通知展示
 * （后端 ConcurrentModifyException 的 msg 已点名），弹窗只负责让用户选处理方式。
 *
 * @param err   接口错误体
 * @param dirty 本次被拒的脏字段载荷
 * @returns true 表示该错误已识别并处理，调用方无需再抛出
 */
async function recoverConcurrentModify(err: unknown, dirty: Record<string, any>): Promise<boolean> {
  if ((err as Result | null)?.title !== CONCURRENT_MODIFY_TITLE) return false;
  const taskId = currentTaskId.value;
  if (!taskId) return true;
  let refill = true;
  try {
    await ElMessageBox.confirm("本次改动与他人改动撞了同一字段，重新加载后才能继续提交", CONCURRENT_MODIFY_TITLE, {
      confirmButtonText: "重新加载并对照差异",
      cancelButtonText: "放弃我的修改",
      type: "warning",
      distinguishCancelAndClose: true,
    });
  } catch (action) {
    //cancel=放弃我的修改；close（ESC/点遮罩）=原地不动，保留已填内容让用户自己决定
    if (action !== "cancel") return true;
    refill = false;
  }
  if (refill) stashConflictDirty(taskId, dirty);
  await loadInstanceDetail(currentInstanceId.value, taskId);
  if (refill) showConflictDiff(taskId);
  return true;
}

/** 重载后按暂存的脏字段与最新数据行组装对照表（我的值 / 当前值） */
function showConflictDiff(taskId: string) {
  const dirty = takeConflictStash(taskId);
  if (!dirty) return;
  const current = initialData.value ?? {};
  const nameByKey = new Map(fields.value.map((f) => [f.fieldKey, f.name]));
  conflictDiffRef.value?.acceptParams({
    items: Object.entries(dirty).map(([key, value]) => ({
      fieldKey: key,
      fieldName: nameByKey.get(key) ?? key,
      mine: value,
      current: current[key],
    })),
  });
}

/**
 * 把「我的值」写回表单：视图路径走 PageRenderer.setData，无视图时回退自动表单。
 * 基线仍是重载后的现值，写回后这些字段会重新被判为脏，用户确认后再次提交即可。
 *
 * @param data 差异弹窗回传的字段值（key=列名）
 */
function applyConflictValues(data: Record<string, any>) {
  if (renderSchema.value && rendererRef.value) {
    rendererRef.value.setData(data);
  } else {
    Object.assign(autoForm, data);
  }
  //视图镜像要手动同步：setData 不保证触发 change，而字段权限的动态条件读的是这个镜像
  Object.assign(rendererData, data);
  ElMessage.success("已填回表单，请确认后重新提交");
}

/**
 * 「由上一节点指定人员」：探测本次提交推进将到达的 prev 人工节点。
 * 只读接口失败时静默按无候选处理（真正到达时无预置按节点「未匹配到人员」配置处理），不打断提交。
 *
 * @param params 探测入参（approve/submit 传 taskId+instanceId；发起/编辑流程传 workflowId 等）
 * @returns 候选节点清单（无候选为空数组）
 */
async function probePrevNodes(params: FlowProbePrevParams): Promise<FlowPrevAssignee[]> {
  try {
    const { data } = await flowApi().probePrevAssignees(params);
    return data ?? [];
  } catch {
    return [];
  }
}

/**
 * 提交前探测并弹窗指定下游 prev 人工节点的处理人。
 *
 * @param params 探测入参，data=本次提交将落库的值（条件分支选边按数据行合并后的值求值）
 * @returns 用户确认的 nextAssignees 载荷；无候选节点返回 undefined（不携带预置直接提交）；用户取消返回 null（终止提交）
 */
async function promptPrevAssignees(params: FlowProbePrevParams): Promise<Record<string, string[]> | null | undefined> {
  const candidates = await probePrevNodes(params);
  if (!candidates.length) return undefined;
  return new Promise(resolve => {
    prevDialog.items = candidates.map(c => ({
      nodeId: c.nodeId,
      nodeName: c.nodeName,
      allowMultiple: !!c.allowMultiple,
      scope: c.scope,
      prevScopeTip: c.prevScopeTip === true,
      scopeRoleNames: c.scopeRoleNames,
      scopePostNames: c.scopePostNames,
      scopeDeptNames: c.scopeDeptNames,
      userIds: [],
    }));
    prevDialogResolve = resolve;
    prevDialog.visible = true;
  });
}

/** 弹窗收口：先取出并置空回执引用再关窗，关闭事件（@close）不会重复 resolve */
function settlePrevAssignees(payload: Record<string, string[]> | null) {
  const resolve = prevDialogResolve;
  prevDialogResolve = null;
  prevDialog.visible = false;
  resolve?.(payload);
}

/** 归一化弹窗选人回写值：单选（limit=1）时组件回写 string，统一转 string[]（空值转空数组，避免按字符展开成假ID） */
function normalizePrevUserIds(value: string | string[] | null | undefined): string[] {
  return Array.isArray(value) ? value : value ? [value] : [];
}

/** 弹窗确定：每组必须选择处理人（缺人直接提交会按节点「未匹配到人员」配置报错回滚） */
function confirmPrevAssignees() {
  const empty = prevDialog.items.find(item => normalizePrevUserIds(item.userIds).length === 0);
  if (empty) {
    ElMessage.warning(`请为「${empty.nodeName}」选择处理人`);
    return;
  }
  const payload: Record<string, string[]> = {};
  prevDialog.items.forEach(item => (payload[item.nodeId] = normalizePrevUserIds(item.userIds)));
  settlePrevAssignees(payload);
}

/** 弹窗取消（按钮/ESC/关闭）：终止本次提交 */
function cancelPrevAssignees() {
  settlePrevAssignees(null);
}

async function handleApprove() {
  if (submitting.value || saveLoading.value) return;
  //同意会推进流程，节点必填必须先在客户端拦一道（后端仍会按同一口径兜底）
  if (!(await validateForm())) return;
  //载荷提到 try 外：并发冲突恢复要拿被拒的脏字段暂存，供重载后对照
  const dirty = collectDirtyFormData();
  submitting.value = true;
  try {
    //「由上一节点指定人员」：本次批准将到达的 prev 人工节点先弹窗选人，取消=终止本次提交
    const nextAssignees = await promptPrevAssignees({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty,
    });
    if (nextAssignees === null) return;
    const { data } = await flowApi().approve({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty,
      version: baselineVersion.value ?? undefined,
      comment: normalizeComment(commentDraft.value),
      nextAssignees,
      removedFileIds: collectRemovedFileIds(),
    });
    commitFileRegistry();
    ElMessage.success("已批准");
    //成功才清空并关上意见对话框；失败路径（并发冲突等恢复）保留内容供重试
    commentDraft.value = "";
    commentDialogVisible.value = false;
    if (data === false) {
      // 实例已无我的办理中任务（办结/下一节点他人），自动关闭页签
      handleClose();
      return;
    }
    normalizeInstanceRoute(currentInstanceId.value);
    await loadInstanceDetail(currentInstanceId.value);
  } catch (err) {
    if (await recoverConcurrentModify(err, dirty)) return;
    if (!(await recoverFieldPermConflict(err))) throw err;
  } finally {
    submitting.value = false;
  }
}

async function handleResubmit() {
  if (submitting.value || saveLoading.value) return;
  if (!(await validateForm())) return;
  const dirty = collectDirtyFormData();
  submitting.value = true;
  try {
    //「由上一节点指定人员」：重提交将到达的 prev 人工节点先弹窗选人，取消=终止本次提交
    const nextAssignees = await promptPrevAssignees({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty,
    });
    if (nextAssignees === null) return;
    await flowApi().submit({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty,
      version: baselineVersion.value ?? undefined,
      comment: normalizeComment(commentDraft.value),
      nextAssignees,
      removedFileIds: collectRemovedFileIds(),
    });
    commitFileRegistry();
    ElMessage.success(isFlowDraftInstance.value ? "已提交" : "已重新提交");
    //成功才清空并关上意见对话框；失败路径（并发冲突等恢复）保留内容供重试
    commentDraft.value = "";
    commentDialogVisible.value = false;
    //提交后 URL 归一为实例入口（草稿可能尚无业务行）：是否仍为审批态由服务端按待办判定
    normalizeInstanceRoute(currentInstanceId.value);
    await loadInstanceDetail(currentInstanceId.value);
  } catch (err) {
    if (await recoverConcurrentModify(err, dirty)) return;
    if (!(await recoverFieldPermConflict(err))) throw err;
  } finally {
    submitting.value = false;
  }
}

async function handleFlowSave() {
  const dirty = collectDirtyFormData();
  saveLoading.value = true;
  try {
    const { data } = await flowApi().save({
      taskId: currentTaskId.value,
      instanceId: currentInstanceId.value,
      data: dirty,
      version: baselineVersion.value ?? undefined,
      removedFileIds: collectRemovedFileIds(),
    });
    commitFileRegistry();
    if (insertedNewSubRows(dirty)) {
      //新增了明细行：重载表单取回服务端分配的行 ID（重载会把基线与版本号一并重置）
      await loadInstanceDetail(currentInstanceId.value, currentTaskId.value);
    } else {
      //保存不重新加载页面，基线与版本号必须就地推进，否则二次保存会撞上自己造出来的假冲突
      advanceBaseline(dirty, data);
    }
    ElMessage.success("已保存");
  } catch (err) {
    if (await recoverConcurrentModify(err, dirty)) return;
    if (!(await recoverFieldPermConflict(err))) throw err;
  } finally {
    saveLoading.value = false;
  }
}

/**
 * 删除（开始节点任务，DRAFT/REJECTED 由开始节点删除策略决定）：
 * 二次确认后删除流程实例并关闭页面回列表；新增已入库渠道会连带删除业务数据，确认文案据此区分。
 * 失败提示由全局拦截器接管。
 */
async function handleCancelDraft() {
  if (actionLoading.value) return;
  try {
    await ElMessageBox.confirm(
      flowData.value?.deleteDataOnCancel ? "删除后流程与业务数据均不可恢复，确定删除？" : "删除后不可恢复，确定删除？",
      "删除",
      {
        confirmButtonText: "删除",
        cancelButtonText: "取消",
        type: "warning",
      },
    );
  } catch {
    return;
  }
  draftDeleting.value = true;
  try {
    await flowApi().cancelDraft({ taskId: currentTaskId.value, instanceId: currentInstanceId.value });
    ElMessage.success("已删除");
    handleClose();
  } finally {
    draftDeleting.value = false;
  }
}

// ==================== 删除流程（发起） ====================

/**
 * 删除流程发起：加载删除工作流（用于校验工作流可用与展示上下文），页面只填删除原因。
 * 未配置工作流/缺数据直接置不可用，不提供提交入口。
 */
async function loadDeleteFlow() {
  if (!workflowId.value || !dataIdQuery.value || !modelId.value) {
    pageMode.value = "unavailable";
    unavailableHint.value = "缺少删除工作流或业务数据，无法发起删除申请";
    return;
  }
  pageMode.value = "deleteFlow";
  const { data } = await bizDataApi().getStartForm({
    businessId: businessId.value,
    workflowId: workflowId.value,
    dataId: dataIdQuery.value,
    device
  });
  startForm.value = data ?? null;
  rendererKey.value++;
  initFormState(data?.data);
}

/**
 * 提交删除申请：数据在途校验（RUNNING/REJECTED）由后端统一把关，存在在途流程即拒绝发起。
 * 成功后进入审批并关闭本页，业务数据在审批通过前保持不变。
 */
async function handleDeleteSubmit() {
  if (actionLoading.value) return;
  if (!workflowId.value) {
    ElMessage.warning("当前入口未配置删除工作流，无法提交");
    return;
  }
  submitting.value = true;
  try {
    //「由上一节点指定人员」：删除提交将到达的 prev 人工节点先弹窗选人，取消=终止本次提交
    const nextAssignees = await promptPrevAssignees({
      workflowId: workflowId.value,
      modelId: modelId.value,
      dataId: dataIdQuery.value,
    });
    if (nextAssignees === null) return;
    await bizDataApi().deleteSubmit({
      modelId: modelId.value,
      dataId: dataIdQuery.value,
      workflowId: workflowId.value,
      reason: deleteReason.value.trim() || undefined,
      nextAssignees,
    });
    ElMessage.success("删除申请已提交");
    handleClose();
  } finally {
    submitting.value = false;
  }
}

function openOperateDialog(action: OperateAction) {
  operateDialog.action = action;
  //意见框与批准入口共用 commentDraft：不回清，用户已填的内容直接带入弹窗
  operateDialog.userIds = [];
  transferUserId.value = "";
  //退回目标默认选中第一个候选（多候选弹窗内可改；单候选不展示控件但同样带上目标）
  operateDialog.targetNodeId = action === "reject" ? rejectTargetOptions.value[0]?.nodeId || "" : "";
  operateDialog.visible = true;
}

async function submitOperateDialog() {
  const { action } = operateDialog;
  if (!action) return;
  if (commentRequired.value && !normalizeComment(commentDraft.value)) {
    ElMessage.warning("请输入意见");
    return;
  }
  if (action === "transfer" && !transferUserId.value) {
    ElMessage.warning("请选择转办人");
    return;
  }
  if ((action === "addSign" || action === "cc") && operateDialog.userIds.length === 0) {
    ElMessage.warning("请选择人员");
    return;
  }
  if (action === "reject" && rejectTargetOptions.value.length > 1 && !operateDialog.targetNodeId) {
    ElMessage.warning("请选择退回目标");
    return;
  }
  const params: FlowOperateParams = {
    taskId: currentTaskId.value,
    instanceId: currentInstanceId.value,
    comment: normalizeComment(commentDraft.value),
  };
  if (action === "transfer") params.assigneeIds = [transferUserId.value];
  if (action === "addSign" || action === "cc") params.assigneeIds = [...operateDialog.userIds];
  //退回目标：候选唯一时也显式带上（后端要求多候选必传，单候选可选）
  if (action === "reject" && operateDialog.targetNodeId) params.targetNodeId = operateDialog.targetNodeId;

  operateDialog.submitting = true;
  try {
    const { data } = await flowApi()[action](params);
    ElMessage.success("操作成功");
    //成功才清空草稿（失败停留重试时保留已填内容）
    commentDraft.value = "";
    operateDialog.visible = false;
    if (action === "reject" && data === false) {
      // 退回后实例已无我的办理中任务，自动关闭页签
      handleClose();
      return;
    }
    if (action === "addSign" || action === "cc") {
      // 本人任务仍在，留在当前页重载
      await loadInstanceDetail(currentInstanceId.value, currentTaskId.value);
    } else {
      // 退回/转办/作废后本人任务结束，URL 归一为实例入口并按服务端判定重载
      normalizeInstanceRoute(currentInstanceId.value);
      await loadInstanceDetail(currentInstanceId.value);
    }
  } finally {
    operateDialog.submitting = false;
  }
}

/**
 * 新浏览器页签打开指定流程实例详情（历史流程页签「查看」/ 数据变更来源链接共用）。
 *
 * 复用 /bizForm 详情直开（仅带 instanceId，业务/模型上下文由实例详情接口按实例回填）；
 * 与 openInstanceDetail 的区别：不原地跳转、不重置当前页面状态。
 *
 * @param instanceId 目标流程实例ID
 */
function openInstanceInNewTab(instanceId?: string) {
  if (!instanceId) return;
  const resolved = router.resolve({ path: "/bizForm", query: { instanceId } });
  window.open(resolved.href, "_blank");
}

/**
 * 直开指定流程实例详情（父实例页子流程区块 / 子实例页父流程链接共用）。
 *
 * 同路由仅 query 变化不会重挂载组件，必须手动重置页面状态并重新加载；
 * 业务/模型上下文由实例详情接口按实例回填（见 loadInstanceDetail）。
 *
 * @param instanceId 目标流程实例ID
 */
async function openInstanceDetail(instanceId?: string) {
  if (!instanceId || instanceId === flowData.value?.instanceId) return;
  await router.replace({ path: "/bizForm", query: { instanceId } });
  // 清空 flowData 会移除流程相关页签面板，先回到表单页签避免内容区空白
  activeTab.value = "form";
  flowData.value = null;
  startForm.value = null;
  detailData.value = null;
  loading.value = true;
  try {
    await loadInstanceDetail(instanceId);
  } finally {
    loading.value = false;
  }
}

function handleClose() {
  window.close();
  // 非脚本打开的页签无法 close，兜底返回上一页
  setTimeout(() => router.back(), 150);
}

// ==================== 初始化 ====================

onMounted(async () => {
  loading.value = true;
  try {
    const mode = route.query.mode as string;
    if (mode === "create") {
      // 发起/删除申请/流程编辑是无实例的入口，仍由 mode 区分请求形态
      await loadCreate();
    } else if (mode === "flowEdit") {
      await loadFlowEdit();
    } else if (mode === "deleteFlow") {
      await loadDeleteFlow();
    } else if (instanceIdQuery.value) {
      // 实例入口：审批还是查看由服务端按「我是否还有该实例待办」判定
      await loadInstanceDetail(instanceIdQuery.value);
    } else if (modelId.value && dataIdQuery.value) {
      // 业务数据入口（列表「详情」）：有实例转实例入口，无实例只读展示数据
      await loadDetail();
    } else {
      pageMode.value = "unavailable";
      unavailableHint.value = "缺少流程实例或业务数据参数，无法打开页面";
    }
  } catch (err) {
    // 加载失败（无权限/数据不存在/接口异常）：降级为不可用页，只保留关闭入口，禁止空表单提交
    pageMode.value = "unavailable";
    unavailableHint.value = "表单加载失败或无权访问该业务数据，请关闭页面后重试";
    console.warn("[biz-form] 页面加载失败", err);
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped lang="scss">
.biz-form-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f5f7fa;
}

.page-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 16px;
  padding: 0 20px;
  min-height: 52px;
  background: #fff;
  border-bottom: 1px solid var(--el-border-color-lighter);

  .header-title {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 0 1 auto;
    min-width: 0;
  }

  .page-title {
    // flex item 默认 min-width:auto 不缩，nowrap 头部下必须归零才能触发 ellipsis
    min-width: 0;
    max-width: 280px;
    font-size: 16px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .el-tag {
    flex-shrink: 0;
  }

  .node-label {
    flex-shrink: 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  // 多待办切换下拉：宽度随节点名自然展开，头部空间不足时允许收缩
  .node-task-select {
    flex: 0 1 auto;
    min-width: 120px;
    max-width: 220px;
  }

  .parent-link {
    flex-shrink: 0;
    max-width: 220px;
    font-size: 13px;

    :deep(.el-link__inner) {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  // 头部页签条：真 el-tabs 空导航；flex:1 吃剩余空间，溢出时 Element 原生出左右箭头横向滚动
  .header-tabs {
    flex: 1 1 0;
    min-width: 140px;
    align-self: stretch;
    min-height: 52px;

    :deep(.el-tabs),
    :deep(.el-tabs__header),
    :deep(.el-tabs__nav-wrap),
    :deep(.el-tabs__nav-scroll),
    :deep(.el-tabs__nav) {
      height: 100%;
    }
    :deep(.el-tabs__header) {
      margin: 0;
    }
    // 灰底线与现头部风格不符，去掉
    :deep(.el-tabs__nav-wrap::after) {
      display: none;
    }
    :deep(.el-tabs__item) {
      display: flex;
      align-items: center;
      height: 100%;
      padding: 0 12px;
      font-size: 14px;

      &.is-active {
        font-weight: 500;
      }
    }
    // 左右箭头随 52px 行高垂直居中（Element 默认按 40px 行高偏上）
    :deep(.el-tabs__nav-prev),
    :deep(.el-tabs__nav-next) {
      display: flex;
      align-items: center;
      height: 100%;
    }
    // pane 仅为导航占位，内容区隐藏
    :deep(.el-tabs__content) {
      display: none;
    }
  }

  // 操作按钮组：靠右；Element 默认兄弟间距 12px 归零，间距统一由 gap 控制
  .header-actions {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    gap: 6px;
    margin-left: auto;

    :deep(.el-button + .el-button) {
      margin-left: 0;
    }

    // 「更多」下拉：外层容器不参与压缩，避免窄屏时触发器被压小
    :deep(.form-action-more) {
      flex-shrink: 0;
    }
  }
}

.page-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 5px;
  overflow: hidden;
}

// 编辑流程在途提示条：页面级状态（不随页签切换），固定在页签内容上方
.pending-edit-alert {
  flex: none;
  margin-bottom: 8px;
}

// 外部只读模型提示：与在途修改提示同占一行的固定高度
.external-readonly-alert {
  flex: none;
  margin-bottom: 8px;
}

// 业务模型已删除降级提示：占满页签区域居中展示（el-result 自带 flex 居中）
.model-missing-result {
  flex: 1;
}

// 删除流程：审批提示与发起表单（只填删除原因）
.delete-flow-review,
.delete-flow-submit {
  padding: 20px;
  background: #fff;
  border-radius: 4px;

  .el-descriptions {
    max-width: 720px;
    margin: 0 auto;
  }
}

.delete-flow-submit {
  display: flex;
  flex-direction: column;
  gap: 16px;

  .el-form {
    max-width: 720px;
  }
}

// 页签撑满页面：面板内容独立滚动；页签头默认隐藏（PC 由头部 el-tabs 导航驱动，移动端下方 override 回显）
.page-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;

  :deep(.el-tabs__header) {
    display: none;
  }

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
  }

  :deep(.el-tab-pane) {
    height: 100%;
  }
}

.main-area {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
}

.form-card {
  flex-shrink: 0;

  :deep(.el-card__body) {
    padding: 0;
  }
}

// 计算字段面板：计算中/试算值/失败原因 + 单条重算（只读展示，不占表单列宽）
.calc-card {
  flex-shrink: 0;

  :deep(.el-card__body) {
    padding: 12px 16px;
  }

  .calc-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;

    .calc-card-title {
      font-weight: 600;
      color: var(--el-text-color-primary);
    }
  }

  .calc-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;

    & + .calc-item {
      border-top: 1px dashed var(--el-border-color-lighter);
    }

    .calc-item-label {
      display: flex;
      flex: none;
      align-items: center;
      gap: 6px;
      width: 220px;
      color: var(--el-text-color-regular);

      .calc-item-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }

    .calc-item-value {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 8px;
      min-width: 0;
      color: var(--el-text-color-primary);
      word-break: break-all;

      .calc-pending {
        color: var(--el-text-color-secondary);
      }

      .calc-failed {
        color: var(--el-color-danger);
      }

      .calc-cost {
        flex: none;
        font-size: 12px;
        color: var(--el-text-color-placeholder);
      }
    }

    .calc-item-actions {
      flex: none;
    }
  }
}

.auto-form {
  max-width: 720px;
}

.flow-pane {
  height: 100%;
  // 同 .records-pane：height 100% 含内边距，避免画布底部溢出被裁
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 8px;
  background: #fff;
  border-radius: 4px;

  .flow-canvas {
    flex: 1;
    min-height: 0;
  }
}

// 「由上一节点指定人员」弹窗：节点名标签在上、选择器在下（长节点名不截断）
.prev-assignee-item {
  &:not(:last-child) {
    margin-bottom: 14px;
  }

  .prev-assignee-label {
    margin-bottom: 6px;
    font-size: 13px;
    color: #606266;
  }

  .prev-assignee-scope-tip {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    color: #909399;
  }
}

.records-pane {
  height: 100%;
  // height 100% 需含内边距：否则总高超出页签内容区，底部（含分页条）被 el-tabs__content 的 overflow:hidden 裁掉
  box-sizing: border-box;
  padding: 16px;
  overflow-y: auto;
  background: #fff;
  border-radius: 4px;
}

// 处理意见页签：容器不滚动（列表区独立滚动、分页条固定底部的分配由 FlowRecordList 承担）
.records-pane--records {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

// 历史流程页签：当前实例标记（标题旁标注，与状态标签区分）
.current-instance-tag {
  margin-left: 6px;
  vertical-align: middle;
}

// ==================== 移动端 ====================
.biz-form-page--mobile {
  height: auto;
  min-height: 100vh;

  // 头部只放标题：头部页签导航不渲染，页签仍由下方 el-tabs 原生页签头承担
  .page-header {
    position: sticky;
    top: 0;
    z-index: 100;
    padding: 0 12px;
    height: 46px;
    min-height: 46px;
  }

  .page-body {
    padding: 12px;
    padding-bottom: 76px;
    overflow: visible;
  }

  // 移动端页签随文档流：页签头回显，面板高度自适应，流程图画布固定高度
  .page-tabs {
    display: block;
    min-height: 0;

    :deep(.el-tabs__header) {
      display: block;
      margin: 0 0 12px;
      padding: 0 12px;
      background: #fff;
      border-radius: 4px;
    }

    :deep(.el-tabs__content),
    :deep(.el-tab-pane) {
      height: auto;
    }
  }

  .main-area {
    height: auto;
    overflow: visible;
  }

  .flow-pane {
    height: auto;

    .flow-canvas {
      flex: none;
      height: 500px;
    }
  }

  .records-pane {
    height: auto;
    overflow: visible;
  }

  // 数据变更：随文档流，表格不锁内高（分页条随内容滚动）
  .changes-pane {
    height: auto;
    overflow: visible;

    :deep(.pro-table-wrapper),
    :deep(.table-main) {
      height: auto;
      overflow: visible;
    }

    :deep(.el-table) {
      flex: none;
    }
  }

  // 处理意见：随文档流滚动（列表区不锁内高，分页条居中避免窄屏溢出）
  .records-pane--records {
    display: block;
    overflow: visible;

    :deep(.flow-record-list__scroll) {
      overflow: visible;
    }

    :deep(.flow-record-list__pager) {
      justify-content: center;
    }
  }

  // 操作按钮组：底部 fixed 通栏（脱离文档流，不挤占头部）
  .header-actions {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 100;
    justify-content: stretch;
    gap: 8px;
    margin-left: 0;
    padding: 10px 12px calc(10px + env(safe-area-inset-bottom));
    background: #fff;
    box-shadow: 0 -2px 8px rgb(0 0 0 / 6%);

    :deep(.el-button) {
      flex: 1;
      margin-left: 0;
    }

    // 「更多」下拉：图标按钮固定小宽不参与均分（与下方意见入口对称）
    :deep(.form-action-more) {
      flex: none;
    }

    :deep(.form-action-more .el-button) {
      flex: none;
      width: 34px;
      margin-left: 0;
      padding-left: 0;
      padding-right: 0;
    }

    // 处理意见入口：图标按钮固定小宽不参与均分（外层 badge 与内层按钮都要钉住，避免多按钮互相挤压）
    :deep(.approve-comment-badge) {
      flex: none;
    }

    :deep(.approve-comment-badge .el-button) {
      flex: none;
      width: 34px;
      padding-left: 0;
      padding-right: 0;
    }
  }
}
</style>
