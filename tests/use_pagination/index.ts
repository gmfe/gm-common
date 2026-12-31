// 仅检查类型：tsc -p tests/use_pagination
import {
  Params,
  usePagination,
  UsePaginationResult,
  UsePaginationService,
} from '../../packages/hooks'

interface PagingParams {
  offset?: number
  sequence?: string
  all?: boolean
  limit: number
  need_count?: boolean
}

type Result = { paging: { has_more: boolean }; items: string[] }

declare function getBatches(params: {
  sku_id: string
  paging: PagingParams
}): Promise<Result>

// 业务只传 sku_id，分页参数由 hook 补全后再交给接口。
const batches = usePagination<Params & { sku_id: string }>(getBatches, {
  paginationKey: 'ProductDetailsModal',
  defaultPaging: { need_count: true },
})
batches.run({ sku_id: 'sku' })
batches.run({ sku_id: 'sku', paging: { offset: 10 } })
batches.runChangePaging({ offset: 20 })
// @ts-expect-error 与 Params 组合后仍然校验 sku_id 的类型
batches.run({ sku_id: 1 })

// 兼容已有的自定义参数类型，不要求调用方把 limit 改成必填。
type Query = { sku_id: string; paging?: Partial<PagingParams> }
const service: UsePaginationService<Query, Result> = getBatches
const page = usePagination<Query, Result>(getBatches)
page.run({ sku_id: 'sku', paging: { offset: 10 } })
service(page.params)
page.params.paging.limit.toFixed()

// @ts-expect-error 调用接口时分页信息已经补全，不能缺少 limit
service({ sku_id: 'sku', paging: { offset: 10 } })
// @ts-expect-error 仍然校验必填业务字段
page.run({ paging: { limit: 10 } })
// @ts-expect-error limit 只能是数字
page.run({ sku_id: 'sku', paging: { limit: '10' } })
// @ts-expect-error 补齐后的 limit 也不能退化为 any
page.params.paging.limit.toUpperCase()

// 只在类型层检查：输入的 paging 可省略，传入时 sequence 却是必填的。
type SequenceQuery = {
  sku_id: string
  paging?: { limit?: number; sequence: string }
}
type SequencePage = UsePaginationResult<SequenceQuery, Result>
type SequenceService = UsePaginationService<SequenceQuery, Result>
type ServicePaging = Parameters<SequenceService>[0]['paging']
type StandardPaging = { offset: number; limit: number; need_count: boolean }
type NeedsSequence = (p: { paging: { sequence: string } }) => Promise<Result>
type Check<Expected, Actual extends Expected> = Actual

export type PaginationChecks = [
  Check<Parameters<SequencePage['run']>[0], { sku_id: string }>,
  Check<StandardPaging, ServicePaging>,
  Check<ServicePaging, StandardPaging>,
  Check<ServicePaging, StandardPaging & { sequence: string }>,
  Check<string | undefined, ServicePaging['sequence']>,
  // @ts-expect-error 省略分页、翻页或刷新后，不能直接当作 string 使用
  Check<string, ServicePaging['sequence']>,
  // @ts-expect-error 接口不能要求 hook 保证 sequence 一定存在
  Check<SequenceService, NeedsSequence>,
  // @ts-expect-error 单独缺少 limit
  Check<ServicePaging, Omit<StandardPaging, 'limit'>>,
  // @ts-expect-error 单独缺少 need_count
  Check<ServicePaging, Omit<StandardPaging, 'need_count'>>,
]

declare function getWarehouseBatches(
  params: Query & { warehouse: string },
): Promise<Result>
// @ts-expect-error 接口不能要求 hook 未提供的业务字段
usePagination<Query, Result>(getWarehouseBatches)

// 用 service 的实际参数类型检查调用，不增加运行时代码。
type ServiceArg<P> = Parameters<UsePaginationService<P, Result>>[0]
type ServiceCall<P, Arg extends ServiceArg<P>> = Arg
type WithPaging = { paging: StandardPaging }

type Sku = { kind: 'sku'; sku_id: string }
type Warehouse = { kind: 'warehouse'; warehouse_id: string }
type UnionQuery = (Params & Sku) | (Params & Warehouse)
type OriginalService = (query: UnionQuery) => Promise<Result>
type SkuCall = ServiceCall<UnionQuery, Sku & WithPaging>
type WarehouseCall = ServiceCall<UnionQuery, Warehouse & WithPaging>
type UnionParams = UsePaginationResult<UnionQuery, Result>['params']
type SkuParams = Extract<UnionParams, { kind: 'sku' }>
type WarehouseParams = Extract<UnionParams, { kind: 'warehouse' }>

export type UnionChecks = [
  Check<UsePaginationService<UnionQuery, Result>, OriginalService>,
  // @ts-expect-error sku 分支必须有 sku_id
  ServiceCall<UnionQuery, WithPaging & { kind: 'sku' }>,
  // @ts-expect-error warehouse 分支必须有 warehouse_id
  ServiceCall<UnionQuery, WithPaging & { kind: 'warehouse' }>,
  // 双向检查，避免分支丢失时 Extract 返回 never 也能通过。
  Check<SkuCall, SkuParams>,
  Check<SkuParams, SkuCall>,
  Check<WarehouseCall, WarehouseParams>,
  Check<WarehouseParams, WarehouseCall>,
]

interface IndexedQuery extends Params {
  [key: string]: unknown
  sku_id: string
}

export type IndexedChecks = [
  ServiceCall<IndexedQuery, WithPaging & { sku_id: 'ok' }>,
  // @ts-expect-error 索引签名不能让 sku_id 变成可选
  ServiceCall<IndexedQuery, WithPaging>,
  // @ts-expect-error sku_id 的类型仍是 string 而不是 unknown
  ServiceCall<IndexedQuery, WithPaging & { sku_id: 123 }>,
  Check<string, ServiceArg<IndexedQuery>['sku_id']>,
  Check<ServiceArg<IndexedQuery>['other'], unknown>,
]

// 即使输入中没有 paging 键，请求也必须包含完整的标准分页字段。
export type PlainCheck = Check<WithPaging, ServiceArg<{ sku_id: string }>>
