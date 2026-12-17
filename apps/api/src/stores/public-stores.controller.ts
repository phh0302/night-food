import { Controller, Get, Param, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude, IsOptional } from 'class-validator';
import { Public } from '../auth/decorators/public.decorator';
import { StoresService } from './stores.service';

class NearQuery {
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  lng?: number;
}

@Public()
@Controller('stores')
export class PublicStoresController {
  constructor(private readonly stores: StoresService) {}

  /** GET /stores?lat=10.77&lng=106.70 → kèm khoảng cách, quán gần lên trước */
  @Get()
  list(@Query() q: NearQuery) {
    const near =
      q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : undefined;
    return this.stores.listPublic(near);
  }

  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.stores.findPublicBySlug(slug);
  }
}
