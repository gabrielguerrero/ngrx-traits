import { computed, Signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  SignalStoreFeature,
  signalStoreFeature,
  SignalStoreFeatureResult,
  type,
  withHooks,
} from '@ngrx/signals';
import { concatMap, first } from 'rxjs';

import {
  LiteralCollection,
  NamedEntitiesCallStatusRequirement,
  NamedEntitiesRequirement,
  RequireEntities,
  RequireEntitiesCallStatus,
} from '../feature-requirements.model';
import { getWithCallStatusKeys } from '../with-call-status/with-call-status.util';
import {
  FilterQueryMapper,
  getQueryMapperForEntitiesFilter,
} from '../with-entities-filter/with-entities-filter.util';
import { getQueryMapperForEntitiesPagination } from '../with-entities-pagination/with-entities-local-pagination.util';
import { getQueryMapperForMultiSelection } from '../with-entities-selection/with-entities-multi-selection.util';
import { getQueryMapperForSingleSelection } from '../with-entities-selection/with-entities-single-selection.util';
import { getQueryMapperForEntitiesSort } from '../with-entities-sort/with-entities-local-sort.util';
import { StoreSource } from '../with-feature-factory/with-feature-factory.model';
import { withSyncToRouteQueryParams } from './with-sync-to-route-query-params';
import { ParseId, QueryMapper } from './with-sync-to-route-query-params.util';

/**
 * Syncs entities filter, pagination, sort and single selection to route query params for local or remote entities store features. If a collection is provided, it will be used as a prefix (if non is provided) for the query params.
 * The prefix can be disabled by setting it to false, or changed by providing a string. The filterMapper can be used to customize how the filter object is map to a query params object,
 * when is not provided the filter will use JSON.stringify to serialize the filter object.
 *
 * Requires withEntities and withCallStatus to be present in the store.
 *
 * @param config - The full feature config or — in the two-argument form — just the entityConfig (`entityConfig({ entity, collection })`)
 * @param config.collection The collection name to use as a prefix for the query params. If not provided, the collection name will be used.
 * @param config.filterMapper A function to map the filter object to a query params object.
 * @param config.prefix The prefix to use for the query params. If set to false, the prefix will be disabled.
 * @param config.onQueryParamsLoaded A function to be called when the query params are loaded into the store, (only gets called once).
 * @param config.defaultDebounce The default debounce time to use sync the store changes back to the route query params.
 * @param config.skipLoadingCall When true, restoring state from query params will update the store state but will not trigger a backend call to fetch entities. Default is false.
 * @param config.fillMissingFilterKeys When true, the default filter mapper fills the fields of defaultFilter that the restored url filter does not carry, with their current value or else their default (top level only, extra url fields are kept). Use 'deep' to also fill missing keys inside nested filter objects (warning: map shaped nested fields like { tags: { a: true } } get default keys injected, use true or a custom filterMapper for those). Keeps old links working when fields are added to the filter. Has no effect with a custom filterMapper (see fillMissingFilterKeys to do it by hand). Default is false.
 * @param config.parseId How the selected ids read from the url (always strings) are turned back into entity ids: 'string' (default), 'number', or a function returning the id, or undefined to ignore it.
 * @param options - Two-argument form only: the behavior options listed above
 *
 * @example
 * const productEntityConfig = entityConfig({
 *   entity: type<Product>(),
 *   collection: 'product',
 * });
 * export const ProductsRemoteStore = signalStore(
 *   { providedIn: 'root' },
 *   // requires at least withEntities and withCallStatus
 *   withEntities(productEntityConfig),
 *   withCallStatus(productEntityConfig, { initialValue: 'loading' }),
 *   withEntitiesRemoteFilter(productEntityConfig, {
 *     defaultFilter: { name: '' },
 *   }),
 *   withEntitiesRemotePagination(productEntityConfig),
 *   withEntitiesRemoteSort(productEntityConfig, {
 *     defaultSort: { field: 'name', direction: 'asc' },
 *   }),
 *   withEntitiesLoadingCall(productEntityConfig, ({ productEntitiesFilter, productEntitiesPagedRequest, productEntitiesSort }) => ({
 *     fetchEntities: () => {
 *       return inject(ProductService)
 *         .getProducts({
 *           search: productEntitiesFilter().name,
 *           take: productEntitiesPagedRequest().size,
 *           skip: productEntitiesPagedRequest().startIndex,
 *           sortColumn: productEntitiesSort().field,
 *           sortAscending: productEntitiesSort().direction === 'asc',
 *         })
 *         .pipe(
 *           map((d) => ({
 *             entities: d.resultList,
 *             total: d.total,
 *           })),
 *         );
 *     },
 *   })),
 *   // syncs the entities filter, pagination, sort and single selection to the route query params
 *   withEntitiesSyncToRouteQueryParams(productEntityConfig)
 *);
 *
 * @example
 * // this feature only covers the entities params, any other state that should
 * // survive a reload is synced by adding withSyncToRouteQueryParams with a
 * // mapper generated by getQueryMapperForState, the two live side by side
 * const productEntityConfig = entityConfig({
 *   entity: type<Product>(),
 *   collection: 'product',
 * });
 * export const ProductsRemoteStore = signalStore(
 *   { providedIn: 'root' },
 *   withEntities(productEntityConfig),
 *   withCallStatus(productEntityConfig, { initialValue: 'loading' }),
 *   withEntitiesRemoteFilter(productEntityConfig, {
 *     defaultFilter: { name: '' },
 *   }),
 *   withEntitiesRemotePagination(productEntityConfig),
 *   withEntitiesLoadingCall(productEntityConfig, { fetchEntities: () => ... }),
 *   withState({
 *     view: 'grid' as 'grid' | 'list',
 *     showSold: false,
 *     day: new Date(),
 *   }),
 *   // 👇 product-filter, product-page, product-pageSize, product-selectedId
 *   withEntitiesSyncToRouteQueryParams(productEntityConfig),
 *   // 👇 view, showSold and day, the prop names and their types are checked
 *   // against the state above
 *   withSyncToRouteQueryParams({
 *     mappers: [
 *       getQueryMapperForState({
 *         view: 'string',
 *         showSold: 'boolean',
 *         day: 'date',
 *       }),
 *     ],
 *   }),
 *);
 * // ?product-filter=%7B%22search%22%3A%22tv%22%7D&product-page=2
 * //  &view=grid&showSold=true&day=2026-08-11
 *
 * @example
 * // the filter is serialized with JSON.stringify by default, which makes it
 * // the longest param in the url. getFilterQueryMapper builds a filterMapper
 * // that spreads it over one param per field instead, the filter type has to
 * // be given since it cannot be inferred from the store
 * type ProductFilter = { search: string; maxPrice: number; from: Date };
 *
 * const productEntityConfig = entityConfig({
 *   entity: type<Product>(),
 *   collection: 'product',
 * });
 * export const ProductsRemoteStore = signalStore(
 *   { providedIn: 'root' },
 *   withEntities(productEntityConfig),
 *   withCallStatus(productEntityConfig, { initialValue: 'loading' }),
 *   withEntitiesRemoteFilter(productEntityConfig, {
 *     defaultFilter: { search: '', maxPrice: 0, from: new Date() },
 *   }),
 *   withEntitiesLoadingCall(productEntityConfig, { fetchEntities: () => ... }),
 *   withEntitiesSyncToRouteQueryParams(productEntityConfig, {
 *     filterMapper: getFilterQueryMapper<ProductFilter>({
 *       search: 'string',
 *       maxPrice: 'number',
 *       from: 'date',
 *     }),
 *   }),
 *);
 * // ?product-search=tv&product-maxPrice=100&product-from=2026-08-11
 * // instead of ?product-filter=%7B%22search%22%3A%22tv%22%2C%22maxPrice%22...
 *
 * @example
 * // fillMissingFilterKeys keeps old links working when fields are added to
 * // the filter
 * const productEntityConfig = entityConfig({
 *   entity: type<Product>(),
 *   collection: 'product',
 * });
 * export const ProductsRemoteStore = signalStore(
 *   { providedIn: 'root' },
 *   withEntities(productEntityConfig),
 *   withCallStatus(productEntityConfig, { initialValue: 'loading' }),
 *   withEntitiesRemoteFilter(productEntityConfig, {
 *     defaultFilter: { search: '', categoryId: null as number | null, maxPrice: 0 },
 *   }),
 *   withEntitiesLoadingCall(productEntityConfig, { fetchEntities: () => ... }),
 *   withEntitiesSyncToRouteQueryParams(productEntityConfig, {
 *     fillMissingFilterKeys: true,
 *   }),
 *);
 * // an old url like ?product-filter={"search":"a"} restores search: 'a', and
 * // the fields it does not carry (categoryId, maxPrice) take their current
 * // value in the store, or their default if the store has none
 * // use fillMissingFilterKeys: 'deep' to also fill missing keys inside nested
 * // filter objects, e.g. { range: { min: 0, max: 100 } }
 */
export function withEntitiesSyncToRouteQueryParams<
  Input extends SignalStoreFeatureResult,
  Entity,
  Filter,
  const Collection extends string = '',
>(config: {
  entity: Entity;
  // a generic collection skips this overload, so a { entity, collection }
  // config without options resolves to the two args overloads (issue #92),
  // it can not be declared after them like in other features, the inline
  // parseId and onQueryParamsLoaded would lose their contextual types
  collection?: LiteralCollection<Collection>;
  filterMapper?: FilterQueryMapper<Filter>;
  prefix?: string | false;
  onQueryParamsLoaded?: (store: StoreSource<Input>) => void;
  defaultDebounce?: number;
  restoreOnInit?: boolean;
  skipLoadingCall?: boolean;
  syncFilter?: boolean;
  fillMissingFilterKeys?: boolean | 'deep';
  syncPagination?: boolean;
  syncSort?: boolean;
  syncSingleSelection?: boolean;
  syncMultiSelection?: boolean;
  parseId?: ParseId;
}): SignalStoreFeature<
  Input &
    RequireEntities<
      Input,
      Entity,
      Collection,
      'withEntitiesSyncToRouteQueryParams'
    > &
    RequireEntitiesCallStatus<
      Input,
      Collection,
      'withEntitiesSyncToRouteQueryParams'
    >,
  {
    state: {};
    props: {};
    methods: {
      loadFromQueryParams: () => void;
    };
  }
>;
// the two args version is split into literal collection, generic collection
// and no collection overloads instead of using a Collection extends ''
// conditional, typescript can not resolve that conditional when Collection is
// a generic param, which breaks custom generic store features (issue #92), the
// literal overload keeps the readable missing feature error
export function withEntitiesSyncToRouteQueryParams<
  Input extends SignalStoreFeatureResult,
  Entity,
  Filter,
  const Collection extends string,
>(
  entityConfig: {
    entity: Entity;
    collection: LiteralCollection<Collection>;
  },
  options?: {
    filterMapper?: FilterQueryMapper<Filter>;
    prefix?: string | false;
    onQueryParamsLoaded?: (store: StoreSource<Input>) => void;
    defaultDebounce?: number;
    restoreOnInit?: boolean;
    skipLoadingCall?: boolean;
    syncFilter?: boolean;
    fillMissingFilterKeys?: boolean | 'deep';
    syncPagination?: boolean;
    syncSort?: boolean;
    syncSingleSelection?: boolean;
    syncMultiSelection?: boolean;
    parseId?: ParseId;
    entity?: never;
    collection?: never;
  },
): SignalStoreFeature<
  Input &
    RequireEntities<
      Input,
      Entity,
      Collection,
      'withEntitiesSyncToRouteQueryParams'
    > &
    RequireEntitiesCallStatus<
      Input,
      Collection,
      'withEntitiesSyncToRouteQueryParams'
    >,
  {
    state: {};
    props: {};
    methods: {
      loadFromQueryParams: () => void;
    };
  }
>;
export function withEntitiesSyncToRouteQueryParams<
  Input extends SignalStoreFeatureResult,
  Entity,
  Filter,
  const Collection extends string,
>(
  entityConfig: {
    entity: Entity;
    collection: Collection;
  },
  options?: {
    filterMapper?: FilterQueryMapper<Filter>;
    prefix?: string | false;
    onQueryParamsLoaded?: (store: StoreSource<Input>) => void;
    defaultDebounce?: number;
    restoreOnInit?: boolean;
    skipLoadingCall?: boolean;
    syncFilter?: boolean;
    fillMissingFilterKeys?: boolean | 'deep';
    syncPagination?: boolean;
    syncSort?: boolean;
    syncSingleSelection?: boolean;
    syncMultiSelection?: boolean;
    parseId?: ParseId;
    entity?: never;
    collection?: never;
  },
): SignalStoreFeature<
  Input &
    NamedEntitiesRequirement<Entity, Collection> &
    NamedEntitiesCallStatusRequirement<Collection>,
  {
    state: {};
    props: {};
    methods: {
      loadFromQueryParams: () => void;
    };
  }
>;
export function withEntitiesSyncToRouteQueryParams<
  Input extends SignalStoreFeatureResult,
  Entity,
  Filter,
>(
  entityConfig: {
    entity: Entity;
    collection?: never;
  },
  options?: {
    filterMapper?: FilterQueryMapper<Filter>;
    prefix?: string | false;
    onQueryParamsLoaded?: (store: StoreSource<Input>) => void;
    defaultDebounce?: number;
    restoreOnInit?: boolean;
    skipLoadingCall?: boolean;
    syncFilter?: boolean;
    fillMissingFilterKeys?: boolean | 'deep';
    syncPagination?: boolean;
    syncSort?: boolean;
    syncSingleSelection?: boolean;
    syncMultiSelection?: boolean;
    parseId?: ParseId;
    entity?: never;
    collection?: never;
  },
): SignalStoreFeature<
  Input &
    RequireEntities<Input, Entity, '', 'withEntitiesSyncToRouteQueryParams'> &
    RequireEntitiesCallStatus<Input, '', 'withEntitiesSyncToRouteQueryParams'>,
  {
    state: {};
    props: {};
    methods: {
      loadFromQueryParams: () => void;
    };
  }
>;
export function withEntitiesSyncToRouteQueryParams<
  Input extends SignalStoreFeatureResult,
  Entity,
  Filter,
  const Collection extends string = '',
>(
  configOrEntityConfig: Record<string, any>,
  options?: Record<string, any>,
): SignalStoreFeature<any, any> {
  const config = { ...configOrEntityConfig, ...options } as {
    entity: Entity;
    collection?: Collection;
    filterMapper?: FilterQueryMapper<Filter>;
    prefix?: string | false;
    onQueryParamsLoaded?: (store: StoreSource<Input>) => void;
    defaultDebounce?: number;
    restoreOnInit?: boolean;
    skipLoadingCall?: boolean;
    syncFilter?: boolean;
    fillMissingFilterKeys?: boolean | 'deep';
    syncPagination?: boolean;
    syncSort?: boolean;
    syncSingleSelection?: boolean;
    syncMultiSelection?: boolean;
    parseId?: ParseId;
  };
  const mappers = [
    ...(config?.syncSort !== false
      ? [
          getQueryMapperForEntitiesSort({
            collection: config?.collection,
            skipLoadingCall: config?.skipLoadingCall ?? false,
          }),
        ]
      : []),
    ...(config?.syncFilter !== false
      ? [
          getQueryMapperForEntitiesFilter({
            collection: config?.collection,
            filterMapper: config?.filterMapper,
            fillMissingFilterKeys: config?.fillMissingFilterKeys,
            skipLoadingCall: config?.skipLoadingCall ?? false,
          }),
        ]
      : []),
    ...(config?.syncSingleSelection !== false
      ? [getQueryMapperForSingleSelection(config)]
      : []),
    ...(config?.syncMultiSelection === true
      ? [getQueryMapperForMultiSelection(config)]
      : []),
    ...(config?.syncPagination !== false
      ? [
          getQueryMapperForEntitiesPagination({
            collection: config?.collection,
            skipLoadingCall: config?.skipLoadingCall ?? false,
          }),
        ]
      : []),
  ];
  const prefixString =
    config?.prefix === false ? undefined : config?.prefix ?? config?.collection;

  const { loadingKey, loadedKey, setLoadingKey } = getWithCallStatusKeys({
    collection: config?.collection,
  });

  return signalStoreFeature(
    type<Input>(),
    withSyncToRouteQueryParams({
      defaultDebounce: config?.defaultDebounce,
      mappers: prefixString
        ? mappers.map((mapper) =>
            getQueryMapperWithPrefix({ prefix: prefixString, mapper }),
          )
        : mappers,

      restoreOnInit: config?.restoreOnInit ?? true,
    }),
    withHooks((store) => {
      return {
        onInit: () => {
          if (config?.onQueryParamsLoaded) {
            const loading = store[loadingKey] as unknown as Signal<boolean>;
            const loaded = store[loadedKey] as unknown as Signal<boolean>;
            const loaded$ = toObservable(loaded);

            toObservable(loading)
              .pipe(
                first((v) => v),
                concatMap(() => loaded$.pipe(first((v) => v))),
                takeUntilDestroyed(),
              )
              .subscribe(() => {
                config?.onQueryParamsLoaded?.(store);
              });
          }
        },
      };
    }),
  ) as any;
}

export function getQueryMapperWithPrefix(config: {
  prefix: string;
  mapper: QueryMapper<any>;
}): QueryMapper<any> {
  return {
    queryParamsToState: (query, store, firstLoad) => {
      const newQuery = Object.entries(query).reduce(
        (acc, [key, value]) => {
          if (key.startsWith(config.prefix + '-')) {
            const keyWithoutPrefix = key.replace(config?.prefix + '-', '');
            acc[keyWithoutPrefix] = value;
            return acc;
          }
          return acc;
        },
        {} as Record<string, any>,
      );
      config.mapper.queryParamsToState(newQuery, store, firstLoad);
    },
    stateToQueryParams: (store) => {
      const query = config.mapper.stateToQueryParams(store);
      return query
        ? computed(() => {
            return Object.entries(query()).reduce(
              (acc, [key, value]) => {
                acc[config.prefix + '-' + key] = value;
                return acc;
              },
              {} as Record<string, any>,
            );
          })
        : undefined;
    },
  };
}
