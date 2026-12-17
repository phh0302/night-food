import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { UserRole } from '@night-food/shared';

/** Thông tin lấy từ access token, gắn vào request.user bởi JwtAuthGuard. */
export interface AuthUser {
  id: string;
  role: UserRole;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest<{ user: AuthUser }>().user,
);
