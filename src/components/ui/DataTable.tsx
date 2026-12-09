import React from "react";
import { CardListSkeleton, TableSkeletonRows } from "@/components/ui/Skeleton";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  className?: string;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  mobileRender?: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  emptyMessage = "No records found.",
  onRowClick,
  rowClassName,
  mobileRender,
}: DataTableProps<T>) {
  return (
    <>
      {mobileRender && (
        <div className="md:hidden">
          {loading ? (
            <CardListSkeleton rows={4} />
          ) : rows.length === 0 ? (
            <div className="rounded-lg border border-outline-variant bg-surface px-4 py-8 text-center text-[13px] text-on-surface-variant">
              {emptyMessage}
            </div>
          ) : (
            <div className="rounded-lg border border-outline-variant bg-surface divide-y divide-outline-variant overflow-hidden">
              {rows.map((row) => {
                const extra = rowClassName ? rowClassName(row) : "";
                return (
                  <div
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`p-3.5 transition-colors duration-150 ${
                      onRowClick ? "cursor-pointer active:bg-surface-subtle" : ""
                    } ${extra}`}
                  >
                    {mobileRender(row)}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div
        className={`${
          mobileRender ? "hidden md:block" : "block"
        } overflow-x-auto rounded-lg border border-outline-variant bg-surface`}
      >
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-outline-variant bg-background/60">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant whitespace-nowrap ${
                    col.align === "right" ? "text-right" : "text-left"
                  } ${col.className ?? ""}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {loading ? (
              <TableSkeletonRows columns={columns.length} rows={6} />
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-[13px] text-on-surface-variant"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const extra = rowClassName ? rowClassName(row) : "";
                return (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`group transition-colors duration-150 hover:bg-surface-subtle/75 ${
                      onRowClick ? "cursor-pointer" : ""
                    } ${extra}`}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 text-[13px] text-on-surface ${
                          col.align === "right" ? "text-right tabular-nums" : ""
                        } ${col.className ?? ""}`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
