import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@night-food/shared'],
  // Build ra thư mục .next/standalone chỉ gồm đúng những gì cần để chạy → image Docker nhỏ
  output: 'standalone',
  // Monorepo: gốc để Next tìm package dùng chung (packages/shared)
  outputFileTracingRoot: path.join(__dirname, '../../'),
  poweredByHeader: false,
};

export default nextConfig;
