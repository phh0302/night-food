import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@night-food/shared';

export const ROLES_KEY = 'roles';
/** Chỉ cho phép các vai trò này, vd @Roles('merchant', 'admin') */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
