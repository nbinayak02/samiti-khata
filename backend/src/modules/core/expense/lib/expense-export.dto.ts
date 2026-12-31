import { IsEnum, IsString, MinLength } from 'class-validator';
import { ExpenseQueryDto } from './expense.query.dto';

export enum ExpenseExportScope {
  ALL_MATCHING = 'all-matching',
  CURRENT_PAGE = 'current-page',
}

export class ExpenseExportDto extends ExpenseQueryDto {
  @IsString()
  @MinLength(1)
  password!: string;

  @IsEnum(ExpenseExportScope)
  scope!: ExpenseExportScope;
}
