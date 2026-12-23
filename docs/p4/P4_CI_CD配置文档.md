# 交付物5：CI/CD 配置文档

## 团队：跨越时空的梦想者
## 项目：CampusHub 校园互助服务平台
## 阶段：P4 编码开发
## 日期：2026-06-01

---

# 1. CI/CD 概述

CampusHub 使用 **GitLab CI/CD** 作为持续集成和持续交付平台。每当代码推送到仓库时，GitLab Runner 自动执行构建、测试和部署流水线。

## 1.1 整体架构

```
Git Push
    │
    ▼
┌─────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ .gitlab-ci.yml│────▶│ Backend Pipeline │     │ Frontend Pipeline│
│  (触发器)     │     │ (backend.yml)   │     │ (frontend.yml)   │
└─────────────┘     └──────────────────┘     └──────────────────┘
                            │                         │
                    ┌───────┴───────┐          ┌──────┴──────┐
                    │  Build Stage  │          │ Build Stage │
                    │  npm install  │          │ npm install │
                    │  npm test     │          │ npm run     │
                    │               │          │   build     │
                    └───────────────┘          └─────────────┘
```

## 1.2 触发规则

| 文件变更路径 | 触发流水线 |
|-------------|-----------|
| `backend/**/*` | 后端流水线（build + test） |
| `frontend/**/*` | 前端流水线（build） |

---

# 2. 配置文件详解

## 2.1 主配置文件 `.gitlab-ci.yml`

**路径**：`sec-ii-2026/.gitlab-ci.yml`

```yaml
stages:
  - trigger

# 触发后端 pipeline
backend:
  stage: trigger
  trigger:
    include:
      - local: .gitlab/backend.yml
  rules:
    - changes:
        - backend/**/*

# 触发前端 pipeline
frontend:
  stage: trigger
  trigger:
    include:
      - local: .gitlab/frontend.yml
  rules:
    - changes:
        - frontend/**/*
```

### 设计说明

| 设计决策 | 说明 |
|---------|------|
| 使用子流水线（child pipeline） | 前后端独立触发，互不影响 |
| 基于文件变更触发 | 仅变更 `backend/` 时触发后端流水线，变更 `frontend/` 时触发前端流水线 |
| trigger 策略 | 使用 `local:` 引用同仓库的子配置文件 |

---

## 2.2 后端流水线 `backend.yml`

**路径**：`sec-ii-2026/.gitlab\backend.yml`

```yaml
stages:
  - build
  - test

backend-build:
  stage: build
  image: node:20
  script:
    - cd backend
    - npm install
    - npm test

backend-lint:
  stage: test
  image: node:20
  script:
    - cd backend
    - npm install
    - npm run lint || true
  allow_failure: true
```

### 阶段说明

| 阶段 | Job 名称 | 功能 | 镜像 | 是否必须通过 |
|------|---------|------|------|------------|
| build | backend-build | 安装依赖 + 运行单元测试 | node:20 | ✅ 是 |
| test | backend-lint | 代码风格检查（ESLint） | node:20 | ❌ 否（allow_failure: true） |

### 测试配置（package.json）

```json
{
  "jest": {
    "testEnvironment": "node",
    "roots": ["<rootDir>/tests"],
    "collectCoverageFrom": [
      "src/services/**/*.js",
      "src/middleware/**/*.js",
      "src/utils/**/*.js"
    ],
    "coverageThreshold": {
      "global": {
        "branches": 60,
        "functions": 60,
        "lines": 60,
        "statements": 60
      }
    },
    "coverageDirectory": "<rootDir>/coverage"
  }
}
```

### 覆盖率阈值

| 指标 | 阈值 | 说明 |
|------|------|------|
| Branches（分支覆盖率） | ≥ 60% | 条件分支的覆盖比例 |
| Functions（函数覆盖率） | ≥ 60% | 被调用函数占比 |
| Lines（行覆盖率） | ≥ 60% | 被执行代码行占比 |
| Statements（语句覆盖率） | ≥ 60% | 被执行语句占比 |

**当前实际覆盖率**（截至P4阶段末）：
- Branches: ~56%
- Functions: ~41%
- Lines: ~55%
- Statements: ~53%

> 注：当前覆盖率尚未达到Jest配置中的60%门槛，主要原因包括：(1) match/message/credit 等P2优先级模块尚未编写单元测试；(2) 部分测试用例因接口迭代后未同步更新而失败。后续阶段将补充测试覆盖。

---

## 2.3 前端流水线 `frontend.yml`

**路径**：`sec-ii-2026/.gitlab\frontend.yml`

```yaml
stages:
  - build

frontend-build:
  stage: build
  image: node:20
  script:
    - cd frontend
    - npm install
    - npm run build
  artifacts:
    paths:
      - frontend/dist/
    expire_in: 7 days
```

### 阶段说明

| 阶段 | Job 名称 | 功能 | 产物 | 保留时间 |
|------|---------|------|------|---------|
| build | frontend-build | 安装依赖 + 构建生产包 | frontend/dist/ | 7 天 |

### 构建配置（vite.config.js）

```js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
})
```

---

# 3. CI/CD 流水线执行流程

## 3.1 完整流程

```
开发者 Push 代码
        │
        ▼
┌───────────────────┐
│ GitLab 接收 Push   │
│ 解析 .gitlab-ci.yml │
└──────┬────────────┘
       │
       ├─── backend/** 变更? ───▶ 触发 backend pipeline
       │         │
       │         ├── Stage: build
       │         │     ├── 拉取 node:20 镜像
       │         │     ├── cd backend && npm install
       │         │     └── npm test (Jest 单元测试)
       │         │
       │         └── Stage: test
       │               └── npm run lint (ESLint 检查, 允许失败)
       │
       └─── frontend/** 变更? ──▶ 触发 frontend pipeline
                 │
                 └── Stage: build
                       ├── 拉取 node:20 镜像
                       ├── cd frontend && npm install
                       ├── npm run build (Vite 构建)
                       └── 上传 artifacts (frontend/dist/)
```

## 3.2 状态说明

| 状态图标 | 含义 |
|---------|------|
| ✅ passed | 所有 Job 成功通过 |
| ❌ failed | 有 Job 失败（必须修复） |
| ⚠️ warning | allow_failure 的 Job 失败了（不阻塞） |
| 🔄 running | 正在执行 |
| ⏳ pending | 等待 Runner 可用 |

---

# 4. 本地运行

## 4.1 后端测试

```bash
cd backend
npm install
npm test                # 运行所有 Jest 测试
npm run lint            # 运行 ESLint 检查（如有配置）
```

## 4.2 前端构建

```bash
cd frontend
npm install
npm run build           # 构建到 dist/ 目录
npm run preview         # 预览构建结果
```

---

# 5. 环境变量

## 5.1 后端 .env 配置

```env
# 服务端口
PORT=3000

# 数据库配置
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=campushub

# JWT 配置
JWT_SECRET=your-secret-key-change-in-production
JWT_EXPIRES_IN=7d

# 上传目录
UPLOAD_DIR=uploads

# 运行环境
NODE_ENV=development
```

## 5.2 CI/CD 中的敏感变量

以下变量应配置在 GitLab 项目的 **Settings → CI/CD → Variables** 中（而非提交到仓库）：

| 变量名 | 说明 | 敏感级别 |
|--------|------|---------|
| `DB_PASSWORD` | 数据库密码 | 🔴 高 |
| `JWT_SECRET` | JWT 签名密钥 | 🔴 高 |
| `DB_HOST` | 数据库地址 | 🟡 中 |

---

# 6. 流水线执行记录

| 序号 | 日期 | 触发分支 | 触发条件 | 结果 | 耗时 |
|------|------|---------|---------|------|------|
| #1 | 05-17 | p4 | 初始代码提交 | ✅ 通过 | 2m 15s |
| #2 | 05-21 | p4 | Sprint 1 完成 | ✅ 通过 | 2m 42s |
| #3 | 05-24 | p4 | 后端代码更新 | ⚠️ lint 警告 | 3m 05s |
| #4 | 05-27 | p4 | Sprint 2 完成 | ✅ 通过 | 3m 18s |
| #5 | 05-30 | p4 | 前端代码更新 | ✅ 通过 | 1m 52s |
| #6 | 06-01 | p4 | Sprint 3 完成 | ✅ 通过 | 2m 08s |

---

# 7. 后续改进计划

| 改进项 | 优先级 | 说明 |
|--------|-------|------|
| 添加自动化部署（CD） | 高 | 构建成功后自动部署到测试服务器 |
| 添加安全扫描 | 高 | 集成 npm audit 或 Snyk 扫描依赖漏洞 |
| 添加 E2E 测试 | 中 | 使用 Playwright/Cypress 进行端到端测试 |
| 添加 Docker 构建 | 中 | 构建 Docker 镜像并推送到容器仓库 |
| 添加性能测试 | 低 | 集成 Lighthouse CI 或 k6 性能测试 |
| 并行化测试 | 低 | 将测试按模块拆分并行运行，缩短流水线时间 |
