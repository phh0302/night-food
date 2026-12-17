import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  CreateCategoryDto,
  CreateMenuItemDto,
  SetAvailabilityDto,
  UpdateCategoryDto,
  UpdateMenuItemDto,
} from './dto/menu.dto';
import { MenuService } from './menu.service';

const Id = () => Param('id', ParseUUIDPipe);

@Roles('merchant')
@Controller('merchant')
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  @Get('menu')
  getMenu(@CurrentUser() u: AuthUser) {
    return this.menu.getMenu(u.id);
  }

  @Post('categories')
  createCategory(@CurrentUser() u: AuthUser, @Body() dto: CreateCategoryDto) {
    return this.menu.createCategory(u.id, dto);
  }

  @Patch('categories/:id')
  updateCategory(@CurrentUser() u: AuthUser, @Id() id: string, @Body() dto: UpdateCategoryDto) {
    return this.menu.updateCategory(u.id, id, dto);
  }

  @HttpCode(204)
  @Delete('categories/:id')
  deleteCategory(@CurrentUser() u: AuthUser, @Id() id: string) {
    return this.menu.deleteCategory(u.id, id);
  }

  @Post('menu-items')
  createItem(@CurrentUser() u: AuthUser, @Body() dto: CreateMenuItemDto) {
    return this.menu.createItem(u.id, dto);
  }

  @Patch('menu-items/:id')
  updateItem(@CurrentUser() u: AuthUser, @Id() id: string, @Body() dto: UpdateMenuItemDto) {
    return this.menu.updateItem(u.id, id, dto);
  }

  @Patch('menu-items/:id/availability')
  setAvailability(@CurrentUser() u: AuthUser, @Id() id: string, @Body() dto: SetAvailabilityDto) {
    return this.menu.setAvailability(u.id, id, dto.isAvailable);
  }

  @HttpCode(204)
  @Delete('menu-items/:id')
  deleteItem(@CurrentUser() u: AuthUser, @Id() id: string) {
    return this.menu.deleteItem(u.id, id);
  }
}
