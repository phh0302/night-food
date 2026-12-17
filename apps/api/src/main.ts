import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { ConfiguredIoAdapter } from './realtime/io-adapter';
import { UPLOAD_DIR } from './uploads/uploads.controller';
import type { Env } from './config/env';

export function configureApp(app: NestExpressApplication) {
  const config = app.get(ConfigService<Env, true>);
  app.use(cookieParser());
  app.useWebSocketAdapter(new ConfiguredIoAdapter(app));
  // Sau này chạy sau Nginx: lấy đúng IP thật của client cho rate limit
  app.set('trust proxy', 1);
  app.enableCors({
    origin: config.get('CORS_ORIGIN', { infer: true }).split(','),
    credentials: true,
  });
  // Ảnh món ăn: phục vụ tĩnh, cache lâu vì tên file là UUID không bao giờ đổi nội dung
  app.useStaticAssets(UPLOAD_DIR, { prefix: '/uploads/', maxAge: '30d', immutable: true });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  return app;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  app.enableShutdownHooks();

  const port = app.get(ConfigService<Env, true>).get('API_PORT', { infer: true });
  await app.listen(port);
  Logger.log(`API đang chạy tại http://localhost:${port}`, 'Bootstrap');
}

if (require.main === module) void bootstrap();
