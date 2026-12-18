import type { Table } from "./interface";
import { computed, reactive, toRefs } from "vue";

/**
 * @description table 页面操作方法封装
 * @param {Function} api 获取表格数据 api 方法 (必传)
 * @param {Object} initParam 获取数据初始化参数 (非必传，默认为{})
 * @param {Boolean} isPageable 是否有分页 (非必传，默认为true)
 * @param {Number} pageSize 每页显示条数 (非必传，默认为25)
 * @param {Function} dataCallBack 对后台返回的数据进行处理的方法 (非必传)
 * @param requestError
 * */
export const useTable = (
  api?: (params: any) => Promise<any>,
  initParam: object = {},
  isPageable: boolean = true,
  pageSize: number = 25,
  dataCallBack?: (data: any) => any,
  requestError?: (error: any) => void
) => {
  const state = reactive<Table.StateProps>({
    // 表格数据
    tableData: [],
    // 分页数据
    pageable: {
      // 当前页数
      pageNum: 1,
      // 每页显示条数
      pageSize: pageSize,
      // 总条数
      total: 0
    },
    // 查询参数(只包括查询)
    searchParam: {},
    // 初始化默认的查询参数
    searchInitParam: {},
    // 总参数(包含分页和查询参数)
    totalParam: {},
    loading: false, //查询中
    sortParam: null //排序参数
  });

  /**
   * @description 分页查询参数(只包括分页和表格字段排序,其他排序方式可自行配置)
   * */
  const pageParam = computed({
    get: () => {
      return {
        pageNum: state.pageable.pageNum,
        pageSize: state.pageable.pageSize
      };
    },
    set: val => {}
  });

  /**
   * @description 获取表格数据
   * @return void
   * */
  const getTableList = async () => {
    if (!api) return;
    try {
      updatedTotalParam();
      state.loading = true;
      let params: any = {
        ...state.searchInitParam,
        ...state.totalParam,
        sortParam: state.sortParam
      };
      if (isPageable) {
        params.pageNum = state.pageable.pageNum;
        params.pageSize = state.pageable.pageSize;
      }
      let { data } = await api(params);
      state.loading = false;
      dataCallBack && (data = dataCallBack(data));
      state.tableData = isPageable ? data.data : data;
      if (isPageable) {
        state.pageable.total = parseInt(data.total);
      }
    } catch (error) {
      state.loading = false;
      requestError && requestError(error);
    }
  };

  /**
   * @description 更新查询参数
   * @return void
   * */
  const updatedTotalParam = () => {
    state.totalParam = {};
    // 处理查询参数，可以给查询参数加自定义前缀操作
    let nowSearchParam: Table.StateProps["searchParam"] = {};
    // 防止手动清空输入框携带参数（这里可以自定义查询参数前缀）
    for (let key in state.searchParam) {
      // 某些情况下参数为 false/0 也应该携带参数
      if (state.searchParam[key] || state.searchParam[key] === false || state.searchParam[key] === 0) {
        nowSearchParam[key] = state.searchParam[key];
      }
    }
    Object.assign(state.totalParam, initParam, nowSearchParam, isPageable ? pageParam.value : {});
  };

  /**
   * @description 表格数据查询
   * @return void
   * */
  const search = async () => {
    state.pageable.pageNum = 1;
    await getTableList();
  };

  /**
   * @description 表格数据重置
   * @return void
   * */
  const reset = async () => {
    state.pageable.pageNum = 1;
    // 重置搜索表单的时，如果有默认搜索参数，则重置默认的搜索参数
    state.searchParam = { ...state.searchInitParam };
    await getTableList();
  };

  /**
   * @description 每页条数改变
   * @param {Number} val 当前条数
   * @return void
   * */
  const handleSizeChange = async (val: number) => {
    state.pageable.pageNum = 1;
    state.pageable.pageSize = val;
    await getTableList();
  };

  /**
   * @description 当前页改变
   * @param {Number} val 当前页
   * @return void
   * */
  const handleCurrentChange = async (val: number) => {
    state.pageable.pageNum = val;
    await getTableList();
  };

  const handleSortChange = async ({ column, prop, order }) => {
    if (order === null) {
      state.sortParam = null;
    } else {
      state.sortParam = { prop: prop, asc: order === "ascending" };
    }
    await getTableList();
  };
  return {
    ...toRefs(state),
    getTableList,
    search,
    reset,
    handleSizeChange,
    handleCurrentChange,
    updatedTotalParam,
    handleSortChange
  };
};
