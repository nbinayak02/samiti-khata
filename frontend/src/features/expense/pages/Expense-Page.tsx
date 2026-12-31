import {
  type SearchableColumn,
  type SortDir,
} from "@/components/shared/data-table";
import {
  PageHeader,
  PageHeading,
  PageLayout,
  PageSection,
} from "@/components/shared/page";
import { useState } from "react";
import NepaliDate from "nepali-date-converter";
import { useDebounce } from "@/hooks/use-debounce";
import useGetExpenses from "../hooks/useGetExpenses";
import AddExpenseBillSheet from "../components/Add-Expense-Bill-Sheet";
import { expenseDataTableColumns } from "../components/Expense-Columns";
import ExpenseDataTable from "../components/Expense-Data-Table";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import ExpenseExportDialog from "../components/Expense-Export-Dialog";

const BS_DATE_PATTERN = /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[02])$/;

function toIsoDate(date: string): string | undefined {
  if (!BS_DATE_PATTERN.test(date)) {
    return undefined;
  }

  return new NepaliDate(date).toJsDate().toISOString();
}

export default function ExpensePage() {
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: 25,
  });

  const [searchKey, setSearchKey] = useState<string>("");
  const [searchColumn, setSearchColumn] = useState<string>("");
  const [sortDirection, setSortDirection] = useState<SortDir | null>("desc");
  const [committeeId, setCommitteeId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const debouncedFromDate = useDebounce(fromDate);
  const debouncedToDate = useDebounce(toDate);

  const { data: expenseResponse, isPending } = useGetExpenses({
    pageIndex: pagination.pageIndex + 1,
    pageSize: pagination.pageSize,
    sortDir: sortDirection ?? "desc",
    searchKey,
    searchColumn,
    committeeId: committeeId ?? "",
    categoryId: categoryId ?? "",
    fromDate: toIsoDate(debouncedFromDate),
    toDate: toIsoDate(debouncedToDate),
  });

  const searchableColumns: SearchableColumn[] = [
    {
      id: "name",
      label: "Name",
    },
    {
      id: "address",
      label: "Address",
    },
  ];

  return (
    <PageLayout>
      <PageHeader>
        <PageHeading
          title="Expense"
          description="Manage organization expense."
        />
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setIsExportDialogOpen(true)}>
            <Download />
            Export Excel
          </Button>
          <AddExpenseBillSheet />
        </div>
      </PageHeader>
      <ExpenseExportDialog
        open={isExportDialogOpen}
        onOpenChange={setIsExportDialogOpen}
        query={{
          pageIndex: pagination.pageIndex + 1,
          pageSize: pagination.pageSize,
          sortDir: sortDirection ?? "desc",
          searchKey,
          searchColumn,
          committeeId: committeeId ?? "",
          categoryId: categoryId ?? "",
          fromDate: toIsoDate(debouncedFromDate),
          toDate: toIsoDate(debouncedToDate),
        }}
      />
      <PageSection className="flex min-h-0 flex-1 flex-col">
        <ExpenseDataTable
          data={expenseResponse?.data}
          columns={expenseDataTableColumns}
          isLoading={isPending}
          search={{
            searchKey,
            searchColumn,
            searchableColumns,
            setSearchKey,
            setSearchColumn,
          }}
          sorting={{
            sortDirection,
            setSortDirection,
          }}
          pagination={{
            pageCount: expenseResponse?.meta.totalPages ?? 1,
            pagination,
            setPagination,
          }}
          categoryId={categoryId}
          setCategoryId={setCategoryId}
          committeeId={committeeId}
          setCommitteeId={setCommitteeId}
          fromDate={fromDate}
          setFromDate={setFromDate}
          toDate={toDate}
          setToDate={setToDate}
        />
      </PageSection>
    </PageLayout>
  );
}
