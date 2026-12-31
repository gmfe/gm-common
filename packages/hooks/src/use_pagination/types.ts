import { UseAsyncService, UseAsyncOptions } from '../use_async/types'
import { PagingReq } from '../types'

// usePagination 提供的，用于给 Pagination 展现，只有 count 可能无，其他都有
interface UsePaginationPaging {
  offset: number
  limit: number
  need_count: boolean
  has_more: boolean
  /** 注意，为了性能考虑，count 只有 offset = 0 need_count = true 时才返回 */
  count?: number
}

// run 的调用方可以只传业务参数，或只覆盖部分分页字段。
interface Params {
  paging?: PagingReq
}

// run 可能带入扩展字段，但翻页和刷新只重建三个标准字段。
type PagingExtras<P> = P extends { paging?: infer Fields }
  ? Partial<Omit<NonNullable<Fields>, keyof PagingReq>>
  : unknown

type PagingRequestShape<P> = PagingReq &
  Pick<Required<PagingReq>, 'offset' | 'limit' | 'need_count'> &
  PagingExtras<P>

// 同态映射保留联合分支和索引签名中的显式字段，只替换原 paging 的值类型。
// 另行要求 paging 必填，兼容输入中未声明 paging 的情况。
type UsePaginationRequest<P> = {
  [K in keyof P]: K extends 'paging' ? PagingRequestShape<P> : P[K]
} & { paging: PagingRequestShape<P> }

type UsePaginationService<P, D> = UseAsyncService<UsePaginationRequest<P>, D>

interface UsePaginationOptions<P, D>
  extends Omit<UseAsyncOptions<UsePaginationRequest<P>, D>, 'defaultParams'> {
  defaultParams?: P
  /** 默认 offset 0 limit 10 need_count false */
  defaultPaging?: PagingReq
  /** 页码key，目前用来记忆 limit */
  paginationKey?: string
}

interface UsePaginationResult<P = any, D = any> {
  data?: D
  /** 返回有 params，带有 paging */
  params: UsePaginationRequest<P>
  loading: boolean
  error?: Error

  paging: UsePaginationPaging

  /** 用此方法 默认翻页信息回到默认 */
  run: (params?: P) => Promise<D>
  /** 会带上当前的翻页信息 */
  refresh: () => Promise<D>
  /** 只用来翻页 */
  runChangePaging: (paging: PagingReq) => Promise<D>
  pagination: {
    paging: UsePaginationPaging
    onChange: (paging: PagingReq) => Promise<D>
  }
  /** 对应删除的刷新，如果当前页有10条数据，一次性删除了10条，那么会调用run跳到第一条，否则调用refresh刷新当前页 */
  refreshAfterDelete: (list: any[], delNum: number) => Promise<D>
}

export type {
  Params,
  UsePaginationRequest,
  UsePaginationService,
  UsePaginationPaging,
  UsePaginationOptions,
  UsePaginationResult,
}
