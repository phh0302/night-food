import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { StoresService } from './stores.service';

@Public()
@Controller('stores')
export class PublicStoresController {
  constructor(private readonly stores: StoresService) {}

  @Get()
  list() {
    return this.stores.listPublic();
  }

  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.stores.findPublicBySlug(slug);
  }
}
