import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Đọc .env ở gốc monorepo (chạy từ apps/api) hoặc ở thư mục hiện tại
      envFilePath: ['../../.env', '.env'],
      validate: validateEnv,
    }),
  ],
  controllers: [HealthController],
})
export class AppModule {}
