import http from "@/api";
import type { PostType } from "@/typings/platform/post";

export const postApi = () => {
  return {
    getSimpleTree: (compId?: string) => {
      return http.post<SimpleTreeType[]>(`/post/getSimpleTree` + (compId ? `?compId=${compId}` : ""));
    },
    getPostList: params => {
      return http.post<PostType[]>(`/post/getList`, params);
    },
    deletePosts: (ids: string[]) => {
      return http.post(`/post/delete`, ids);
    },
    addOrUpdate: (params: PostType) => {
      return http.post(`/post/addOrUpdate`, params);
    },
    changeStatus: (id: string, enable: boolean) => {
      return http.post(`/post/changeStatus`, { id, enable });
    },
    getUserList: (params: any) => {
      return http.post<UserType[]>(`/post/getUserList?postId=` + params.postId);
    }
  };
};
