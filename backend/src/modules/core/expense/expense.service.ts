import { PrismaService } from '@shared/prisma';
import { Expense, Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/client';
import { Injectable } from '@nestjs/common';
import { ExpenseDto, UpdateExpenseDto } from './lib/expense.dto';
import findDiffsForUpdate from '../../../common/findDiffsForUpdate';
import { LogInfo, TActivityLog } from '@shared/activity-log/lib/types';
import { ActivityLogService } from '@shared/activity-log';
import { GetQueryDto } from '../../../common/queryString.dto';
import ExcelJS from 'exceljs';
import { compare } from 'bcrypt';
import { UnauthorizedException } from '@nestjs/common';
import {
  ExpenseExportDto,
  ExpenseExportScope,
} from './lib/expense-export.dto';

@Injectable()
export class ExpenseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLog: ActivityLogService,
  ) {}

  async create(expenseDto: ExpenseDto, createdBy: number) {
    return await this.prisma.expense.create({
      data: {
        date: expenseDto.date,
        nepaliDate: expenseDto.nepaliDate,
        recepientName: expenseDto.recepientName,
        recepientAddress: expenseDto.recepientAddress,
        particulars: expenseDto.particulars,
        quantity: expenseDto.quantity,
        amount: expenseDto.amount,
        paymentMode: expenseDto.paymentMode,
        billNumber: expenseDto.billNumber,
        voucherNumber: expenseDto.voucherNumber,
        payerId: expenseDto.payerId,
        categoryId: expenseDto.categoryId,
        committeeId: expenseDto.committeeId,
        subCommitteeId: expenseDto.subCommitteeId,
        remarks: expenseDto.remarks,
        createdBy,
      },
    });
  }

  async getExpenses(
    whereClause: Prisma.ExpenseWhereInput,
    queryDto: GetQueryDto,
  ) {
    const [data, totalRows] = await Promise.all([
      this.prisma.expense.findMany({
        where: whereClause,
        include: {
          Category: {
            select: {
              id: true,
              name: true,
            },
          },
          Committee: {
            select: {
              id: true,
              name: true,
            },
          },
          AuthorizedOrgMember: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        skip: (queryDto.pageIndex - 1) * queryDto.pageSize,
        take: queryDto.pageSize,
        orderBy: {
          id: queryDto.sortDir,
        },
      }),

      // get rows count
      this.prisma.expense.count({
        where: whereClause,
      }),
    ]);

    return {
      results: data,
      meta: {
        pageIndex: queryDto.pageIndex,
        pageSize: queryDto.pageSize,
        totalPages: Math.ceil(totalRows / queryDto.pageSize),
      },
    };
  }

  async exportFilteredExpenses(
    whereClause: Prisma.ExpenseWhereInput,
    sortDir: 'asc' | 'desc',
    pagination?: Pick<GetQueryDto, 'pageIndex' | 'pageSize'>,
  ): Promise<Buffer> {
    const expenses = await this.prisma.expense.findMany({
      where: whereClause,
      include: {
        Category: {
          select: {
            name: true,
          },
        },
        Committee: {
          select: {
            name: true,
          },
        },
        AuthorizedOrgMember: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        id: sortDir,
      },
      ...(pagination && {
        skip: (pagination.pageIndex - 1) * pagination.pageSize,
        take: pagination.pageSize,
      }),
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Expense');
    worksheet.columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Nepali Date', key: 'nepaliDate', width: 16 },
      { header: 'Category', key: 'category', width: 24 },
      { header: 'Particulars', key: 'particulars', width: 30 },
      { header: 'Quantity', key: 'quantity', width: 16 },
      { header: 'Recipient', key: 'recipient', width: 24 },
      { header: 'Address', key: 'address', width: 30 },
      { header: 'Amount', key: 'amount', width: 16 },
      { header: 'Payment Mode', key: 'paymentMode', width: 16 },
      { header: 'Bill Number', key: 'billNumber', width: 16 },
      { header: 'Voucher Number', key: 'voucherNumber', width: 18 },
      { header: 'Committee', key: 'committee', width: 24 },
      { header: 'Paid By', key: 'paidBy', width: 24 },
      { header: 'Remarks', key: 'remarks', width: 30 },
    ];
    worksheet.getRow(1).font = { bold: true };
    worksheet.views = [{ state: 'frozen', ySplit: 1 }];
    worksheet.autoFilter = 'A1:N1';

    for (const expense of expenses) {
      worksheet.addRow({
        date: expense.date,
        nepaliDate: expense.nepaliDate,
        category: expense.Category.name,
        particulars: expense.particulars,
        quantity: expense.quantity ?? '',
        recipient: expense.recepientName,
        address: expense.recepientAddress,
        amount: Number(expense.amount),
        paymentMode: expense.paymentMode,
        billNumber: expense.billNumber ?? '',
        voucherNumber: expense.voucherNumber ?? '',
        committee: expense.Committee.name,
        paidBy: expense.AuthorizedOrgMember?.name ?? '',
        remarks: expense.remarks ?? '',
      });
    }

    worksheet.getColumn('date').numFmt = 'yyyy-mm-dd';
    worksheet.getColumn('amount').numFmt = '#,##0.00';

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async exportExpenses({
    whereClause,
    query,
    userId,
    organizationId,
    scope,
    password,
    paginate,
  }: {
    whereClause: Prisma.ExpenseWhereInput;
    query: ExpenseExportDto;
    userId: number;
    organizationId: number;
    scope: ExpenseExportScope;
    password: string;
    paginate: boolean;
  }) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { password: true },
    });

    if (!user || !(await compare(password, user.password))) {
      throw new UnauthorizedException('Invalid password.');
    }

    const workbook = await this.exportFilteredExpenses(
      whereClause,
      query.sortDir,
      paginate
        ? { pageIndex: query.pageIndex, pageSize: query.pageSize }
        : undefined,
    );

    await this.prisma.$transaction(async (tx) => {
      const payload: TActivityLog = {
        action: 'EXPORT',
        committeeId: query.committeeId ? Number(query.committeeId) : null,
        currentData: JSON.stringify({
          scope,
          filters: {
            searchKey: query.searchKey,
            searchColumn: query.searchColumn,
            categoryId: query.categoryId || null,
            committeeId: query.committeeId || null,
            fromDate: query.fromDate || null,
            toDate: query.toDate || null,
          },
          ...(paginate && {
            pageIndex: query.pageIndex,
            pageSize: query.pageSize,
          }),
        }),
        description:
          scope === ExpenseExportScope.CURRENT_PAGE
            ? 'Exported current page of expense data.'
            : 'Exported all matching expense data.',
        entityType: 'EXPENSE',
        organizationId,
        previousData: null,
        userId,
      };
      await this.activityLog.create(payload, tx);
    });

    return workbook;
  }

  async getById(id: number, organizationId: number) {
    return await this.prisma.expense.findFirst({
      where: {
        id,
        Committee: {
          organizationId,
        },
      },
      include: {
        Category: true,
        User: {
          select: {
            id: true,
            fullName: true,
            address: true,
            email: true,
          },
        },
        AuthorizedOrgMember: true,
        Committee: true,
      },
    });
  }

  async update(id: number, expenseDto: UpdateExpenseDto, logInfo: LogInfo) {
    return await this.prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        // 1. fetch current row
        const existingData = await tx.expense.findFirstOrThrow({
          where: {
            id,
          },
        });

        const updatePayload: Expense = {
          ...expenseDto,
          amount: Decimal(expenseDto.amount),
          id: existingData.id,
          documentImageUrl: null,
          date: new Date(expenseDto.date),
          recepientAddress: expenseDto.recepientAddress || '',
          createdAt: existingData.createdAt,
          updatedAt: existingData.updatedAt,
          createdBy: existingData.createdBy,
          deletedAt: existingData.deletedAt,
          remarks: existingData.remarks ?? "",
        };

        const { current, previous } = findDiffsForUpdate<Expense>(
          existingData,
          updatePayload,
        );

        const updatedData = await tx.expense.update({
          where: {
            id,
          },
          data: {
            amount: updatePayload.amount,
            billNumber: updatePayload.billNumber,
            categoryId: updatePayload.categoryId,
            committeeId: updatePayload.committeeId,
            createdAt: updatePayload.createdAt,
            createdBy: updatePayload.createdBy,
            date: updatePayload.date,
            deletedAt: updatePayload.deletedAt,
            documentImageUrl: updatePayload.documentImageUrl,
            nepaliDate: updatePayload.nepaliDate,
            particulars: updatePayload.particulars,
            payerId: updatePayload.payerId,
            paymentMode: updatePayload.paymentMode,
            quantity: updatePayload.quantity,
            recepientAddress: updatePayload.recepientAddress,
            recepientName: updatePayload.recepientName,
            subCommitteeId: updatePayload.subCommitteeId,
            voucherNumber: updatePayload.voucherNumber,
            remarks: updatePayload.remarks,
          },
        });

        // create log
        const payload: TActivityLog = {
          action: 'UPDATE',
          committeeId: updatedData.committeeId,
          currentData: JSON.stringify(current),
          description: logInfo.description,
          entityType: 'EXPENSE',
          organizationId: logInfo.organizationId,
          previousData: JSON.stringify(previous),
          userId: logInfo.userId,
        };

        await this.activityLog.create(payload, tx);
        return updatedData;
      },
    );
  }

  async softDelete(id: number, logInfo: LogInfo) {
    return await this.prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const updated = await tx.expense.update({
          where: {
            id,
          },
          data: {
            deletedAt: new Date().toISOString(),
          },
        });

        // activity log here
        const payload: TActivityLog = {
          action: 'DELETE',
          committeeId: updated.committeeId,
          currentData: null,
          description: logInfo.description,
          entityType: 'EXPENSE',
          organizationId: logInfo.organizationId,
          previousData: null,
          userId: logInfo.userId,
        };

        await this.activityLog.create(payload, tx);
        return updated;
      },
    );
  }
}
