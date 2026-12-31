import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Response } from 'express';
import { type UserJwtPayload } from '@shared/auth';
import { ExpenseService } from './expense.service';
import { ExpenseDto, UpdateExpenseDto } from './lib/expense.dto';
import { GetUser } from '@shared/auth/decorators/getUser.decorator';
import { RequireAdminOrOperator } from '@shared/auth/decorators/adminOrOperator.decorator';
import { ExpenseQueryDto } from './lib/expense.query.dto';
import buildExpenseWhereClause from './lib/buildExpenseWhereClause';
import { ExpenseExportDto, ExpenseExportScope } from './lib/expense-export.dto';

@Controller('expense')
@RequireAdminOrOperator()
export class ExpenseController {
  constructor(private readonly expenseService: ExpenseService) {}

  @Post()
  async create(
    @Body() expenseDto: ExpenseDto,
    @GetUser('userId') userId: number,
  ) {
    return await this.expenseService.create(expenseDto, userId);
  }

  @Get()
  async getExpenses(
    @GetUser('organizationId') organizationId: number,
    @Query() query: ExpenseQueryDto,
  ) {
    const whereClause = buildExpenseWhereClause(organizationId, query);
    return await this.expenseService.getExpenses(whereClause, query);
  }

  @Post('export')
  async exportExpenses(
    @GetUser() user: UserJwtPayload,
    @Body() exportDto: ExpenseExportDto,
    @Res() response: Response,
  ) {
    if (!user.organizationId)
      throw new UnprocessableEntityException('Organization Id not found.');

    const whereClause = buildExpenseWhereClause(user.organizationId, exportDto);
    const workbook = await this.expenseService.exportExpenses({
      whereClause,
      query: exportDto,
      userId: user.userId,
      organizationId: user.organizationId,
      scope: exportDto.scope,
      password: exportDto.password,
      paginate: exportDto.scope === ExpenseExportScope.CURRENT_PAGE,
    });

    response.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="expense-export.xlsx"',
      'Content-Length': workbook.length,
    });

    return response.send(workbook);
  }

  @Get(':id')
  async getById(
    @Param('id', ParseIntPipe) id: number,
    @GetUser('organizationId') organizationId: number,
  ) {
    return await this.expenseService.getById(id, organizationId);
  }

  @Put(':id')
  async update(
    @Body() updateExpenseDto: UpdateExpenseDto,
    @Param('id', ParseIntPipe) id: number,
    @GetUser() user: UserJwtPayload,
  ) {
    if (!user.organizationId)
      throw new UnprocessableEntityException('Organization Id not found.');
    return await this.expenseService.update(id, updateExpenseDto, {
      description: updateExpenseDto.description,
      organizationId: user.organizationId,
      userId: user.userId,
    });
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async softDelete(
    @Param('id', ParseIntPipe) id: number,
    @Body('reason') description: string,
    @GetUser() user: UserJwtPayload,
  ) {
    if (!user.organizationId)
      throw new UnprocessableEntityException('Organization Id not found.');
    return await this.expenseService.softDelete(id, {
      description,
      organizationId: user.organizationId,
      userId: user.userId,
    });
  }
}
