# 生活而已

类似朋友圈交互形态的**个人私密日记**应用：单人使用、多设备同步，记录文字、图片、视频、心情、天气与位置。视觉借鉴朋友圈，内容只属于自己。

线上地址：<https://www.example.com:5350>

## 功能

- 时间线首页：日记卡片、心情、天气、地点、九宫格图片/视频
- 发布页：文字、多图（≤9）、单段视频（≤3 分钟 / ≤500MB）、自动定位与天气快照
- 图片灯箱、评论（长按删除）、日记删除（软删除）
- 设置：昵称、头像、封面（前端裁剪）、深浅主题、JSON 数据导入导出
- 登录注册：httpOnly Cookie 会话 + refresh token 轮换，路由保护与限流
- PWA：可安装、离线打开应用外壳
- Android App：Capacitor 壳加载线上站点，支持系统返回手势

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | React 19、Vite 7、Tailwind CSS 4、React Router 7、vite-plugin-pwa |
| 后端 | Fastify 5、TypeScript、Zod、Drizzle ORM |
| 数据库 | PostgreSQL 16（启动时自动建库/扩展/迁移） |
| 对象存储 | MinIO（图片 sharp 转 WebP、视频 ffmpeg 转 H.264/AAC） |
| 移动端 | Capacitor 8（Android）、@capacitor/app（返回手势） |
| 包管理 | pnpm 11（workspace） |

## 目录结构

```
.
├─ apps/
│  ├─ api/               Fastify API（路由、服务、Drizzle、MinIO）
│  └─ web/               React SPA + PWA + Capacitor Android 工程
├─ infra/                Nginx 配置、PostgreSQL 初始化脚本
├─ docs/                 产品、接口、数据模型、部署与安卓文档
├─ release/              已打包的安卓 APK
├─ docker-compose.yml    本地依赖（PostgreSQL + MinIO）
└─ docker-compose.prod.yml 生产编排（api + web）
```

## 快速开始

**环境要求**：Node 22+、pnpm 11.6、Docker；上传视频另需本机安装 `ffmpeg` / `ffprobe`。

```bash
# 1. 安装依赖
pnpm install

# 2. 启动本地 PostgreSQL + MinIO（自动创建 bucket）
docker compose up -d

# 3. 配置并启动 API
cp apps/api/.env.example apps/api/.env
pnpm dev:api                 # 默认 http://localhost:3100

# 4. 启动前端
pnpm dev                     # http://localhost:5173
```

前端通过 `VITE_API_URL` 找后端，写入 `apps/web/.env.local`：

```bash
VITE_API_URL=http://localhost:3100/api
```

> 该地址必须与 `apps/api/.env` 中的 `PORT` 保持一致（仓库内 `apps/web/.env.example` 是 4370，对应本地已有配置；新环境请按实际端口修改）。

服务启动时会自动建库、启用 `citext` / `pgcrypto` 扩展、执行 Drizzle 迁移，并自动创建 MinIO bucket。数据库与 MinIO 都不可用时 API 会启动失败。

## 环境变量

后端变量见 [`apps/api/.env.example`](apps/api/.env.example)，关键项：

| 变量 | 说明 |
| --- | --- |
| `PORT` | API 端口，默认 3100 |
| `DATABASE_URL` | PostgreSQL 连接串 |
| `MINIO_ENDPOINT` / `MINIO_PORT` | MinIO 地址；`MINIO_PORT` 是 S3 API 端口，不是 Console |
| `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` / `MINIO_BUCKET` | 对象存储凭证与桶名 |
| `CORS_ORIGIN` | 允许的前端来源，默认 `http://localhost:5173` |
| `JWT_SECRET` | 签名密钥，生产必须替换 |
| `ACCESS_TOKEN_TTL` / `REFRESH_TOKEN_TTL_DAYS` | 访问令牌（秒）与刷新令牌（天）有效期 |
| `COOKIE_SECURE` / `TRUST_PROXY` | HTTPS 与反向代理部署时开启 |
| `ORPHAN_GRACE_HOURS` | 孤儿对象清理宽限期 |

## 常用命令

```bash
pnpm dev            # 前端开发服务器
pnpm dev:api        # 后端开发服务器（watch）
pnpm build          # 构建全部
pnpm typecheck      # TypeScript 检查

pnpm --filter api db:generate    # 生成迁移
pnpm --filter api db:push        # 同步到开发库
pnpm --filter api db:studio      # Drizzle Studio
pnpm --filter api cleanup:orphans:dry   # 预览孤儿文件
```

## 接口

`/api` 下提供认证、用户资料、日记与评论、图片/视频上传、逆地理编码、天气代理。完整契约见 [docs/04-接口设计.md](docs/04-接口设计.md)，路由清单见 [apps/api/README.md](apps/api/README.md)。

## 部署

- 生产环境：Docker Compose（`docker-compose.prod.yml`），Nginx 托管静态站点并同源反代 `/api`。流程与回滚见 [docs/08-部署与发布.md](docs/08-部署与发布.md)。
- 安卓：Capacitor 壳加载线上站点，网页发版后 App 无需重打包；改原生插件、图标或权限才需要重新出包。环境与命令见 [docs/09-安卓打包.md](docs/09-安卓打包.md)，产物在 `release/`。

## 已知限制

- 首页只加载首屏 20 条，无限滚动未实现。
- 数据导入只替换当前视图，不写回数据库。
- 仓库暂无自动化测试。
- Android App 本质是网页壳，必须联网，不适合上架应用商店。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/README.md](docs/README.md) | 文档索引与当前进度 |
| [01-产品需求](docs/01-产品需求.md) | 定位、场景、页面与功能清单 |
| [02-技术选型](docs/02-技术选型.md) | 架构、选型、工程规范 |
| [03-数据模型](docs/03-数据模型.md) | 表结构与设计说明 |
| [04-接口设计](docs/04-接口设计.md) | REST 契约、示例、错误码 |
| [05-前端实现](docs/05-前端实现.md) | 组件映射、布局与适配 |
| [08-部署与发布](docs/08-部署与发布.md) | 服务器拓扑、发布、回滚 |
| [09-安卓打包](docs/09-安卓打包.md) | APK 构建与分发 |
| [10-视频支持方案](docs/10-视频支持方案.md) | 视频上传、转码与部署 |
