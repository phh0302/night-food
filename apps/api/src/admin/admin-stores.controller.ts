import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { IsIn, IsOptional } from 'class-validator';
import { Roles } from '../auth/decorators/roles.decorator';
import { StoresService } from '../stores/stores.service';

const STATUSES = ['pending', 'approved', 'suspended'] as const;
type Status = (typeof STATUSES)[number];

class ListQuery {
  @IsOptional()
  @IsIn(STATUSES)
  status?: Status;
}

class SetStatusDto {
  @IsIn(STATUSES, { message: 'Trạng thái không hợp lệ' })
  status: Status;
}

@Roles('admin')
@Controller('admin/stores')
export class AdminStoresController {
  constructor(private readonly stores: StoresService) {}

  @Get()
  list(@Query() q: ListQuery) {
    return this.stores.listForAdmin(q.status);
  }

  @Patch(':id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetStatusDto) {
    return this.stores.setStatus(id, dto.status);
  }
}
