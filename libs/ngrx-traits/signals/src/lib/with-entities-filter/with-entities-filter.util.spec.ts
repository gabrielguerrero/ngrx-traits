import { Signal, signal } from '@angular/core';
import { TestScheduler } from 'rxjs/testing';

import {
  debounceFilterPipe,
  fillMissingFilterKeys,
  toFilterOptions,
} from './with-entities-filter.util';

describe('toFilterOptions', () => {
  it('should wrap raw Filter when no filter key exists', () => {
    const defaultFilter = { search: '' };
    const result = toFilterOptions({ search: 'hello' }, defaultFilter);
    expect(result).toEqual({ filter: { search: 'hello' } });
  });

  it('should pass through FilterOptions with filter key', () => {
    const defaultFilter = { search: '' };
    const result = toFilterOptions(
      { filter: { search: 'hello' } },
      defaultFilter,
    );
    expect(result).toEqual({ filter: { search: 'hello' } });
  });

  it('should pass through FilterOptions with debounce', () => {
    const defaultFilter = { search: '' };
    const result = toFilterOptions(
      { filter: { search: 'hello' }, debounce: 300 },
      defaultFilter,
    );
    expect(result).toEqual({ filter: { search: 'hello' }, debounce: 300 });
  });

  it('should pass through FilterOptions with patch', () => {
    const defaultFilter = { search: '', name: '' };
    const result = toFilterOptions(
      { filter: { search: 'hello' }, patch: true },
      defaultFilter,
    );
    expect(result).toEqual({ filter: { search: 'hello' }, patch: true });
  });

  it('should pass through FilterOptions with empty filter in patch mode', () => {
    const defaultFilter = { search: '', name: '' };
    const result = toFilterOptions({ filter: {}, patch: true }, defaultFilter);
    expect(result).toEqual({ filter: {}, patch: true });
  });

  it('should pass through FilterOptions with forceLoad', () => {
    const defaultFilter = { search: '' };
    const result = toFilterOptions(
      { filter: { search: 'hello' }, forceLoad: true },
      defaultFilter,
    );
    expect(result).toEqual({ filter: { search: 'hello' }, forceLoad: true });
  });

  it('should pass through FilterOptions with skipLoadingCall', () => {
    const defaultFilter = { search: '' };
    const result = toFilterOptions(
      { filter: { search: 'hello' }, skipLoadingCall: true },
      defaultFilter,
    );
    expect(result).toEqual({
      filter: { search: 'hello' },
      skipLoadingCall: true,
    });
  });

  it('should wrap raw Filter when filter key has null value', () => {
    const defaultFilter = { filter: '' };
    const result = toFilterOptions({ filter: null } as any, defaultFilter);
    expect(result).toEqual({ filter: { filter: null } });
  });

  it('should wrap raw Filter when filter key has undefined value', () => {
    const defaultFilter = { filter: '' };
    const result = toFilterOptions({ filter: undefined } as any, defaultFilter);
    expect(result).toEqual({ filter: { filter: undefined } });
  });

  it('should wrap raw Filter when Filter = {filter: string} and value is primitive', () => {
    const defaultFilter = { filter: '' };
    const result = toFilterOptions({ filter: 'hello' } as any, defaultFilter);
    expect(result).toEqual({ filter: { filter: 'hello' } });
  });

  it('should wrap raw Filter when Filter = {filter: number} and value is primitive', () => {
    const defaultFilter = { filter: 0 };
    const result = toFilterOptions({ filter: 42 } as any, defaultFilter);
    expect(result).toEqual({ filter: { filter: 42 } });
  });

  it('should wrap raw Filter when Filter = {filter: {name: string}} and value keys dont match defaultFilter', () => {
    const defaultFilter = { filter: { name: '' } };
    const result = toFilterOptions(
      { filter: { name: 'hello' } },
      defaultFilter,
    );
    expect(result).toEqual({ filter: { filter: { name: 'hello' } } });
  });

  it('should pass through FilterOptions when Filter = {filter: {name: string}} and value keys match defaultFilter', () => {
    const defaultFilter = { filter: { name: '' } };
    const result = toFilterOptions(
      { filter: { filter: { name: 'hello' } } },
      defaultFilter,
    );
    expect(result).toEqual({ filter: { filter: { name: 'hello' } } });
  });

  it('should wrap raw Filter with multiple keys', () => {
    const defaultFilter = { search: '', category: '' };
    const result = toFilterOptions(
      { search: 'text', category: 'books' },
      defaultFilter,
    );
    expect(result).toEqual({
      filter: { search: 'text', category: 'books' },
    });
  });
});

describe('debounceFilterPipe', () => {
  let testScheduler: TestScheduler;
  let mockSignal: Signal<any>;

  beforeEach(() => {
    testScheduler = new TestScheduler((actual, expected) => {
      expect(actual).toEqual(expected);
    });
  });

  it('should debounce emissions by the default debounce time', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      mockSignal = signal({ filter: { search: 'initial' } });

      const source$ = hot('-a-b-c---|', {
        a: { filter: { search: 'a' } },
        b: { filter: { search: 'b' } },
        c: { filter: { search: 'c' } },
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 2));

      expectObservable(result$).toBe('-------c-|', {
        c: { filter: { search: 'c' } },
      });
    });
  });

  it('should emit immediately and bypass distinctUntilChanged when forceLoad is true', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      mockSignal = signal({ filter: { search: 'initial' } });

      const source$ = hot('-a-b-c|', {
        a: { filter: { search: 'a' } },
        b: { filter: { search: 'b' }, forceLoad: true }, // This should emit immediately
        c: { filter: { search: 'c' } },
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 100));

      // 'a' is debounced. 'b' emits immediately. 'c' is debounced.
      expectObservable(result$).toBe('---b--(c|)', {
        b: { filter: { search: 'b' }, forceLoad: true },
        c: { filter: { search: 'c' } },
      });
    });
  });

  it('should patch the filter with the signal value when patch is true', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      const mockSignal = signal({
        search: 'initial',
        newProp: '',
      });

      const source$ = hot('-a-b|', {
        a: { filter: { search: 'query1', newProp: '' } },
        b: { filter: { newProp: 'value' }, patch: true } as any,
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 10));

      expectObservable(result$).toBe('----(b|)', {
        b: {
          filter: { search: 'initial', newProp: 'value' },
          patch: true,
        },
      });
    });
  });

  it('should patch the filter with the signal value when patch is true', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      // Simulate the signal changing over time
      mockSignal = signal({ search: 'initial' });

      const source$ = hot('-a-b|', {
        a: { filter: { search: 'query1' } }, // Not patched
        b: { filter: { newProp: 'value' }, patch: true }, // Should patch
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 10)); // Short debounce for quick test

      // After 'b' emits, the signal's current value ({ search: 'initial' })
      // should be merged with { newProp: 'value' }
      expectObservable(result$).toBe('----(b|)', {
        b: {
          filter: { search: 'initial', newProp: 'value' },
          patch: true,
        },
      });
    });
  });

  it('should not emit if the filter is identical and forceLoad is false', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      mockSignal = signal({ search: 'initial' });

      const source$ = hot('-a---b----------c---d|', {
        a: { filter: { search: 'test' } },
        b: { filter: { search: 'test' } }, // Identical to 'a', should be distinct
        c: { filter: { search: 'another' } }, // Different, should emit
        d: { filter: { search: 'another' } }, // Identical to 'c', should be distinct
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 10));

      expectObservable(result$).toBe('---------------a-----(c|)', {
        a: { filter: { search: 'test' } },
        c: { filter: { search: 'another' } },
      });
    });
  });

  it('should emit even if filter is identical when forceLoad is true', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      mockSignal = signal({ search: 'initial' });

      const source$ = hot('-a-b|', {
        a: { filter: { search: 'test' } },
        b: { filter: { search: 'test' }, forceLoad: true },
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 1));

      expectObservable(result$).toBe('--ab|', {
        a: { filter: { search: 'test' } },
        b: { filter: { search: 'test' }, forceLoad: true },
      });
    });
  });

  it('should use the custom debounce time provided in the payload', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      mockSignal = signal({ search: 'initial' });
      const source$ = hot('-a-b------c|', {
        a: { filter: { id: 1 } },
        b: { filter: { id: 2 }, debounce: 5 },
        c: { filter: { id: 3 } },
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 2));

      expectObservable(result$).toBe('--------b--(c|)', {
        b: { filter: { id: 2 }, debounce: 5 },
        c: { filter: { id: 3 } },
      });
    });
  });

  it('should only emit the last value after a series of rapid emissions', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      mockSignal = signal({ search: 'initial' });

      const source$ = hot('abcde----|', {
        a: { filter: { val: 1 } },
        b: { filter: { val: 2 } },
        c: { filter: { val: 3 } },
        d: { filter: { val: 4 } },
        e: { filter: { val: 5 } },
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 2));

      expectObservable(result$).toBe('------e--|', {
        e: { filter: { val: 5 } },
      });
    });
  });

  it('should emit immediately when debounce is 0', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      mockSignal = signal({ filter: { search: 'initial' } });

      const source$ = hot('-a|', {
        a: { filter: { search: 'instant' }, debounce: 0 },
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 100));

      expectObservable(result$).toBe('-a|', {
        a: { filter: { search: 'instant' }, debounce: 0 },
      });
    });
  });

  it('should emit all values when debounce is 0 and multiple values are synchronous', () => {
    testScheduler.run(({ hot, expectObservable }) => {
      mockSignal = signal({ filter: { search: 'initial' } });

      // 'a' and 'b' are emitted synchronously (at 0ms relative to hot observable start)
      const source$ = hot('(ab)|', {
        a: { filter: { id: 1 }, debounce: 0 },
        b: { filter: { id: 2 }, debounce: 0 },
      });

      const result$ = source$.pipe(debounceFilterPipe(mockSignal, 100));

      // Expected: Both 'a' and 'b' should be emitted immediately after their synchronous emissions.
      expectObservable(result$).toBe('(ab)|', {
        a: { filter: { id: 1 }, debounce: 0 },
        b: { filter: { id: 2 }, debounce: 0 },
      });
    });
  });

  describe('with callStatus signal', () => {
    it('should allow second value to pass through when skipLoadingCall is true', () => {
      testScheduler.run(({ hot, expectObservable }) => {
        mockSignal = signal({ search: 'initial' });

        const source$ = hot('-a------b--d|', {
          a: { filter: { search: 'test' }, skipLoadingCall: true },
          b: { filter: { search: 'test' } }, // same filter should pass because skipLoading skips distinctUntilChange
          c: { filter: { search: 'test' } }, // skip because identical to 'b'
          d: { filter: { search: 'test2' } }, // should pass because is different from  'c'
        });

        const result$ = source$.pipe(debounceFilterPipe(mockSignal, 1));

        // When callStatus is 'init', first value passes through
        // Second value also passes since it's different
        expectObservable(result$).toBe('--a------b--(d|)', {
          a: { filter: { search: 'test' }, skipLoadingCall: true },
          b: { filter: { search: 'test' } },
          d: { filter: { search: 'test2' } },
        });
      });
    });

    it('should work normally when skipLoading is false', () => {
      testScheduler.run(({ hot, expectObservable }) => {
        mockSignal = signal({ search: 'initial' });

        const source$ = hot('-a---b----------c---d|', {
          a: { filter: { search: 'test' } },
          b: { filter: { search: 'test' } }, // Identical to 'a', should be distinct
          c: { filter: { search: 'another' } }, // Different, should emit
          d: { filter: { search: 'another' } }, // Identical to 'c', should be distinct
        });

        const result$ = source$.pipe(debounceFilterPipe(mockSignal, 10));

        expectObservable(result$).toBe('---------------a-----(c|)', {
          a: { filter: { search: 'test' } },
          c: { filter: { search: 'another' } },
        });
      });
    });
  });
});

describe('fillMissingFilterKeys', () => {
  type F = { search: string; category: string | null; page: number };
  const defaultFilter: F = { search: '', category: 'all', page: 1 };

  it('should fill a key missing from the url with the current value', () => {
    const current: F = { search: 'x', category: 'books', page: 3 };
    expect(
      fillMissingFilterKeys({ search: 'foo' }, current, defaultFilter),
    ).toEqual({ search: 'foo', category: 'books', page: 3 });
  });

  it('should fall back to the default when the current filter lacks the key', () => {
    const current = { search: 'x' } as F;
    expect(
      fillMissingFilterKeys({ search: 'foo' }, current, defaultFilter),
    ).toEqual({ search: 'foo', category: 'all', page: 1 });
  });

  it('should fall back to the default when there is no current filter', () => {
    expect(
      fillMissingFilterKeys({ search: 'foo' }, undefined, defaultFilter),
    ).toEqual({ search: 'foo', category: 'all', page: 1 });
  });

  it('should keep the url values, null included', () => {
    const current: F = { search: 'x', category: 'books', page: 3 };
    expect(
      fillMissingFilterKeys(
        { search: 'foo', category: null, page: 2 },
        current,
        defaultFilter,
      ),
    ).toEqual({ search: 'foo', category: null, page: 2 });
  });

  it('should keep a current value that is null or undefined, not the default', () => {
    const current = { search: 'x', category: null, page: undefined } as any;
    expect(
      fillMissingFilterKeys({ search: 'foo' }, current, defaultFilter),
    ).toEqual({ search: 'foo', category: null, page: undefined });
  });

  it('should leave keys that are not in the default filter alone', () => {
    expect(
      fillMissingFilterKeys(
        { search: 'foo', removedField: 1 } as any,
        undefined,
        defaultFilter,
      ),
    ).toEqual({ search: 'foo', category: 'all', page: 1, removedField: 1 });
  });

  it('should return the filter as is when there is no default filter', () => {
    const filter = { search: 'foo' };
    expect(
      fillMissingFilterKeys<{ search: string }>(filter, undefined, undefined),
    ).toBe(filter);
  });

  it('should not mutate the given filter', () => {
    const filter = { search: 'foo' };
    fillMissingFilterKeys(filter, undefined, defaultFilter);
    expect(filter).toEqual({ search: 'foo' });
  });

  describe('deep', () => {
    type N = {
      search: string;
      range: { min: number; max: number };
      tags: string[];
      from: Date | null;
      meta: { a: { b: number; c: number } } | null;
    };
    const from = new Date('2026-01-01');
    const def: N = {
      search: '',
      range: { min: 0, max: 100 },
      tags: ['x'],
      from,
      meta: { a: { b: 1, c: 2 } },
    };
    const deep = { deep: true };

    it('should fill a nested missing key from the current value', () => {
      const current: N = {
        ...def,
        range: { min: 10, max: 50 },
      };
      const result = fillMissingFilterKeys(
        { search: 'a', range: { min: 5 } } as any,
        current,
        def,
        deep,
      );
      expect(result.range).toEqual({ min: 5, max: 50 });
    });

    it('should fill a nested missing key from the default when current lacks it', () => {
      const current = { ...def, range: { min: 10 } } as any;
      expect(
        fillMissingFilterKeys({ range: { min: 5 } } as any, current, def, deep)
          .range,
      ).toEqual({ min: 5, max: 100 });
      expect(
        fillMissingFilterKeys(
          { range: { min: 5 } } as any,
          undefined,
          def,
          deep,
        ).range,
      ).toEqual({ min: 5, max: 100 });
    });

    it('should recurse several levels', () => {
      const result = fillMissingFilterKeys(
        { meta: { a: { b: 9 } } } as any,
        undefined,
        def,
        deep,
      );
      expect(result.meta).toEqual({ a: { b: 9, c: 2 } });
    });

    it('should keep a nested null from the url', () => {
      const result = fillMissingFilterKeys(
        { meta: null } as any,
        undefined,
        def,
        deep,
      );
      expect(result.meta).toBeNull();
    });

    it('should keep arrays as leaves, never merged', () => {
      const result = fillMissingFilterKeys(
        { tags: ['y'] } as any,
        undefined,
        def,
        deep,
      );
      expect(result.tags).toEqual(['y']);
    });

    it('should treat a Date default as a leaf', () => {
      const urlDate = '2026-02-02T00:00:00.000Z';
      const result = fillMissingFilterKeys(
        { from: urlDate } as any,
        undefined,
        def,
        deep,
      );
      expect(result.from).toBe(urlDate);
      const withDateObj = new Date('2026-03-03');
      expect(
        fillMissingFilterKeys(
          { from: withDateObj } as any,
          undefined,
          def,
          deep,
        ).from,
      ).toBe(withDateObj);
      expect(
        fillMissingFilterKeys({ from: { x: 1 } } as any, undefined, def, deep)
          .from,
      ).toEqual({ x: 1 });
    });

    it('should not recurse when the current nested value is not a plain object', () => {
      const current = { ...def, range: null } as any;
      expect(
        fillMissingFilterKeys({ range: { min: 5 } } as any, current, def, deep)
          .range,
      ).toEqual({ min: 5, max: 100 });
    });

    it('should recurse into a null-prototype url object', () => {
      const range = Object.assign(Object.create(null), { min: 5 });
      expect(
        fillMissingFilterKeys({ range } as any, undefined, def, deep).range,
      ).toEqual({ min: 5, max: 100 });
    });

    it('should keep the url value when the default is not a plain object', () => {
      const result = fillMissingFilterKeys(
        { search: { x: 1 } } as any,
        undefined,
        def,
        deep,
      );
      expect(result.search).toEqual({ x: 1 });
    });

    it('should keep the url value when the url value is not a plain object', () => {
      const result = fillMissingFilterKeys(
        { range: 5 } as any,
        undefined,
        def,
        deep,
      );
      expect(result.range).toBe(5);
    });

    it('should not recurse when deep is false or omitted', () => {
      expect(
        fillMissingFilterKeys({ range: { min: 5 } } as any, undefined, def)
          .range,
      ).toEqual({ min: 5 });
      expect(
        fillMissingFilterKeys({ range: { min: 5 } } as any, undefined, def, {
          deep: false,
        }).range,
      ).toEqual({ min: 5 });
    });

    it('should leave nested keys not in the default alone', () => {
      const result = fillMissingFilterKeys(
        { range: { min: 5, extra: 1 } } as any,
        undefined,
        def,
        deep,
      );
      expect(result.range).toEqual({ min: 5, max: 100, extra: 1 });
    });

    it('should not mutate the inputs', () => {
      const filter = { range: { min: 5 } } as any;
      const current = { ...def, range: { min: 10, max: 50 } };
      const defCopy = structuredClone(def);
      fillMissingFilterKeys(filter, current, def, deep);
      expect(filter).toEqual({ range: { min: 5 } });
      expect(current.range).toEqual({ min: 10, max: 50 });
      expect(def).toEqual(defCopy);
    });
  });
});
