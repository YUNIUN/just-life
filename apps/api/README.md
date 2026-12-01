# API 服务

Fastify + TypeScript + Drizzle ORM + PostgreSQL + MinIO。

## 启动

在仓库根目录：

```bash
pnpm install
docker compose up -d        # PostgreSQL + MinIO + 自动创建 bucket
pnpm dev:api                # http://localhost:3100
```

环境变量可参考 [`.env.example`](.env.example)，不配置时使用与 docker-compose 一致的默认值。

服务启动时会自动检查目标数据库：不存在则创建（`UTF8` 编码），并启用 `citext`、`pgcrypto` 扩展。PostgreSQL 的 `UTF8` 原生支持 emoji。

同时会检查 MinIO bucket，不存在则自动创建。`MINIO_REGION` 必须与 MinIO 服务端配置一致（部分自托管环境会要求如 `zh-east-1`）。

> 注意：`MINIO_PORT` 填 **S3 API 端口**，不是 MinIO Console 端口。

视频转码依赖本机的 `ffmpeg` / `ffprobe`（Docker 镜像已内置）。本地开发需先安装 ffmpeg 才能使用视频上传接口。

## 接口

- `GET /api/health` — 健康检查
- `POST /api/auth/register` — 注册（用户名 3–20 位字母/数字/下划线，密码 ≥ 8 位）
- `POST /api/auth/login` — 登录，设置认证 Cookie（httpOnly）
- `POST /api/auth/refresh` — 轮换刷新令牌
- `POST /api/auth/logout` — 撤销刷新令牌并清除 Cookie
- `GET` / `PATCH /api/me` — 当前用户资料读取、修改昵称
- `GET` / `POST /api/entries`、`DELETE /api/entries/:id` — 日记列表（游标分页）、创建、软删除
- `POST /api/entries/:id/comments`、`DELETE /api/entries/:entryId/comments/:commentId` — 评论新增、软删除
- `POST /api/uploads/image`、`/api/uploads/avatar`、`/api/uploads/cover` — 图片 / 头像 / 封面上传
- `POST /api/uploads/video` — 视频上传（≤500MB、≤3 分钟），ffmpeg 转 H.264/AAC MP4 并生成封面
- `GET /api/geo/reverse`、`GET /api/weather` — 逆地理编码、天气代理

接口契约见 [docs/04-接口设计.md](../../docs/04-接口设计.md)。

## 数据库

表结构定义在 `src/db/schema.ts`，与 [docs/03-数据模型.md](../../docs/03-数据模型.md) 对应。

```bash
pnpm --filter api db:generate   # 生成迁移
pnpm --filter api db:push       # 直接同步到开发库
pnpm --filter api db:studio     # Drizzle Studio
```

## 目录

```
src/
├─ app.ts            # Fastify 实例、插件与路由注册
├─ server.ts         # 启动与优雅退出
├─ config.ts         # 环境变量校验
├─ db/
│  ├─ schema.ts      # Drizzle 表定义
│  ├─ client.ts      # pg Pool + drizzle
│  ├─ bootstrap.ts   # 启动时建库与扩展
│  └─ migrate.ts     # 启动时自动执行 drizzle 迁移
├─ storage.ts        # MinIO 客户端与签名 URL
├─ lib/              # Cookie 等通用工具
├─ services/         # auth / entries / profile
└─ routes/           # health / auth / me / entries / uploads / geo / weather
```
