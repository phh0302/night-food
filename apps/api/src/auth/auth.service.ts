import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { UserRole } from '@night-food/shared';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import type { Env } from '../config/env';
import { normalizeVnPhone } from '../common/phone';
import { InjectDb, type Database } from '../db/database.module';
import { refreshTokens, type User } from '../db/schema';
import { toPublicUser, UsersService, type PublicUser } from '../users/users.service';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: PublicUser;
}

const BCRYPT_ROUNDS = 10;
/**
 * Token vừa bị xoay vòng trong khoảng này mà bị dùng lại thì coi là 2 tab refresh cùng lúc
 * (chỉ trả 401, tab đó thử lại với cookie mới), không coi là bị đánh cắp.
 */
const REUSE_GRACE_MS = 60_000;
// Hash giả để so sánh khi không tìm thấy user, tránh lộ "số này có tồn tại không" qua thời gian phản hồi.
const DUMMY_HASH = bcrypt.hashSync('dummy-password', BCRYPT_ROUNDS);

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    @InjectDb() private readonly db: Database,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async register(dto: RegisterDto, userAgent?: string): Promise<AuthResult> {
    const phone = normalizeVnPhone(dto.phone);
    if (!phone) throw new BadRequestException('Số điện thoại không hợp lệ');
    if (await this.users.findByPhone(phone)) {
      throw new ConflictException('Số điện thoại này đã được đăng ký');
    }

    const user = await this.users.create({
      phone,
      name: dto.name,
      role: dto.role,
      passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
    });
    return this.issueTokens(user, userAgent);
  }

  async login(dto: LoginDto, userAgent?: string): Promise<AuthResult> {
    const phone = normalizeVnPhone(dto.phone);
    const user = phone ? await this.users.findByPhone(phone) : undefined;
    const ok = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Sai số điện thoại hoặc mật khẩu');
    if (!user.isActive) throw new ForbiddenException('Tài khoản đã bị khoá');
    return this.issueTokens(user, userAgent);
  }

  /**
   * Đổi refresh token cũ lấy cặp token mới (rotation).
   * Nếu một token ĐÃ thu hồi bị dùng lại → nghi bị đánh cắp → thu hồi mọi phiên của user đó.
   */
  async refresh(rawToken: string | undefined, userAgent?: string): Promise<AuthResult> {
    if (!rawToken) throw new UnauthorizedException('Bạn chưa đăng nhập');

    const stored = await this.db.query.refreshTokens.findFirst({
      where: eq(refreshTokens.tokenHash, sha256(rawToken)),
      with: { user: true },
    });
    if (!stored) throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');

    if (stored.revokedAt) {
      const isRace = Date.now() - stored.revokedAt.getTime() < REUSE_GRACE_MS;
      if (!isRace) await this.revokeAllForUser(stored.userId);
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại');
    }
    if (stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
    }
    if (!stored.user.isActive) throw new ForbiddenException('Tài khoản đã bị khoá');

    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.id, stored.id));
    return this.issueTokens(stored.user, userAgent);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.tokenHash, sha256(rawToken)), isNull(refreshTokens.revokedAt)));
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user || !user.isActive) throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    return toPublicUser(user);
  }

  private async revokeAllForUser(userId: string) {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }

  private async issueTokens(user: User, userAgent?: string): Promise<AuthResult> {
    const payload: AccessTokenPayload = { sub: user.id, role: user.role };
    const accessToken = await this.jwt.signAsync(payload);

    const refreshToken = randomBytes(48).toString('base64url');
    const ttlDays = this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    const refreshExpiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    await this.db.insert(refreshTokens).values({
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt: refreshExpiresAt,
      userAgent: userAgent?.slice(0, 255),
    });

    return { accessToken, refreshToken, refreshExpiresAt, user: toPublicUser(user) };
  }
}
