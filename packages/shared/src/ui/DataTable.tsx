import type { Key, ReactNode } from 'react';

import { cx } from './cx';
import { Empty } from './Feedback';

/**
 * A `DataTable` column. `hideStackedLabel` leaves out the column name when rows are stacked on
 * phones, for columns that speak for themselves (a name, a row's buttons).
 */
export interface Column<T> {
  cell: (row: T) => ReactNode;
  className?: string;
  header: string;
  hideHeader?: boolean;
  hideOnMobile?: boolean;
  hideStackedLabel?: boolean;
}

/**
 * A table of `rows`, or `empty` when there are none. On phones each row stacks into a block of
 * label and value pairs instead of squeezing the columns; the visible labels stand in for the
 * table semantics some browsers drop once the cells are no longer laid out as a table.
 */
export function DataTable<T>({
  columns,
  empty,
  mobileRowClassName = 'max-md:block max-md:space-y-2 max-md:py-3',
  rowKey,
  rows,
  stackOnMobile = true,
}: {
  columns: Column<T>[];
  empty: ReactNode;
  mobileRowClassName?: string;
  rowKey: (row: T) => Key;
  rows: T[];
  stackOnMobile?: boolean;
}) {
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  return (
    <table className={cx('w-full text-left text-sm', stackOnMobile && 'max-md:block')}>
      <thead
        className={cx(
          'border-b border-line text-xs tracking-wide text-muted uppercase',
          stackOnMobile && 'max-md:hidden',
        )}
      >
        <tr>
          {columns.map((column) => (
            <th
              key={column.header}
              scope="col"
              className={cx(
                'px-3 py-2 font-semibold',
                column.className,
                column.hideOnMobile && 'max-md:hidden',
              )}
            >
              <span className={column.hideHeader ? 'sr-only' : undefined}>{column.header}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody className={cx('divide-y divide-line', stackOnMobile && 'max-md:block')}>
        {rows.map((row) => (
          <tr key={rowKey(row)} className={stackOnMobile ? mobileRowClassName : undefined}>
            {columns.map((column) => (
              <td
                key={column.header}
                className={cx(
                  'p-3 align-middle',
                  stackOnMobile && 'max-md:gap-3 max-md:p-0',
                  stackOnMobile && (column.hideOnMobile ? 'max-md:hidden' : 'max-md:flex'),
                  column.className,
                )}
              >
                {stackOnMobile && !column.hideStackedLabel && (
                  <span className="w-24 shrink-0 pt-0.5 text-xs font-semibold tracking-wide text-muted uppercase md:hidden">
                    {column.header}
                  </span>
                )}
                <div className={cx('min-w-0 wrap-anywhere', stackOnMobile && 'max-md:flex-1')}>
                  {column.cell(row)}
                </div>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
