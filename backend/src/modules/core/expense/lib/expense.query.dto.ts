import { IsDateString, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { GetQueryDto } from '../../../../common/queryString.dto';

export class ExpenseQueryDto extends GetQueryDto {
  @ApiPropertyOptional({
    description: 'Category ID',
  })
  @IsString()
  categoryId: string = '';

  @ApiPropertyOptional({
    description: 'Committee ID',
  })
  @IsString()
  committeeId: string = '';

  @ApiPropertyOptional({
    description: 'Inclusive start date in ISO 8601 format',
  })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional({
    description: 'Inclusive end date in ISO 8601 format',
  })
  @IsOptional()
  @IsDateString()
  toDate?: string;
}
