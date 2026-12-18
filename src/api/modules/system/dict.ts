import http from "@/api";

export const dyDictApi = () => {
  return {
    addOrUpdate: (data: Dict) => {
      return http.post(`/dict/addOrUpdate`, data);
    },
    delete: (id: string) => {
      return http.post(`/dict/delete`, { id });
    },
    getAll: () => {
      return http.post<DictVO[]>(`/dict/getAll`);
    },
    getList: (params: any) => {
      return http.post<DictVO[]>(`/dict/getList`, params);
    },
    getByCode: (code: string) => {
      return http.post<DictVO>(`/dict/getByCode`, { code });
    },
    getById: (id: string) => {
      return http.post<DictVO>(`/dict/getById`, { id });
    },
    addOrUpdateItem: (data: DictItem) => {
      return http.post(`/dict/addOrUpdateItem`, data);
    },
    deleteItem: (itemId: string) => {
      return http.post(`/dict/deleteItem`, { itemId });
    },
    getItemById: (itemId: string) => {
      return http.post<DictItemVO>(`/dict/getItemById`, { itemId });
    },
    getItemListById: (dictId: string) => {
      return http.post<DictItemVO[]>(`/dict/getItemListById`, { dictId });
    },
    getItemListByCode: (code: string) => {
      return http.post<DictItemVO[]>(`/dict/getItemListByCode`, { code });
    }
  };
};
