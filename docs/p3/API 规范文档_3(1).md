# 交付物3：API 规范文档

# 3.1 API 设计目标

本系统 API 采用：

- RESTful 风格
- JSON 数据交换格式
- JWT 身份认证
- 前后端分离架构

设计目标：

- 提供统一接口规范
- 降低前后端耦合
- 支持模块化开发
- 支持后续微服务扩展

---

# 3.2 通用接口规范

## （1）请求格式

### 请求头

```http
Content-Type: application/json
Authorization: Bearer <jwt-token>
```

---

## （2）统一响应格式

### 成功响应

```json
{
  "code": 200,
  "message": "success",
  "data": {}
}
```

---

### 失败响应

```json
{
  "code": 400,
  "message": "error message",
  "data": null
}
```

---

# 3.3 错误码规范

| 错误码 | 含义 |
|---|---|
| 200 | 请求成功 |
| 400 | 请求参数错误 |
| 401 | 未登录或 Token 无效 |
| 403 | 权限不足 |
| 404 | 资源不存在 |
| 409 | 资源冲突 |
| 429 | 请求过于频繁 |
| 500 | 服务器内部错误 |

---

# 3.4 用户模块 API

## （1）学校统一身份认证

### POST /api/auth/verify

### 请求参数

```json
{
  "studentId": "241880001",
  "password": "******"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "verify success",
  "data": {
    "verified": true
  }
}
```

### 错误响应

```json
{
  "code": 401,
  "message": "学号或密码错误",
  "data": null
}
```

---

## （2）用户注册

### POST /api/users/register

### 请求参数

```json
{
  "studentId": "241880001",
  "password": "123456",
  "nickname": "Tom"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "register success",
  "data": {
    "studentId": "241880001"
  }
}
```

### 错误响应

```json
{
  "code": 409,
  "message": "学号已注册",
  "data": null
}
```

---

## （3）用户登录

### POST /api/auth/login

### 请求参数

```json
{
  "studentId": "241880001",
  "password": "123456"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "login success",
  "data": {
    "token": "jwt-token"
  }
}
```

### 错误响应

```json
{
  "code": 401,
  "message": "学号或密码错误",
  "data": null
}
```

---

## （4）找回密码

### POST /api/users/reset-password

### 请求参数

```json
{
  "studentId": "241880001",
  "schoolPassword": "******",
  "newPassword": "654321"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "password reset success"
}
```

### 错误响应

```json
{
  "code": 401,
  "message": "学校认证失败",
  "data": null
}
```

---

## （5）查询用户信息

### GET /api/users/profile

### 请求头

```http
Authorization: Bearer jwt-token
```

### 成功响应

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "studentId": "241880001",
    "nickname": "Tom",
    "avatar": "url",
    "gender": "男",
    "college": "计算机学院",
    "contact": "13800000000",
    "bio": "擅长Java和跑步",
    "creditScore": 95
  }
}
```

---

# 3.5 任务模块 API

## （1）发布任务

### POST /api/tasks

### 请求参数

```json
{
  "title": "代取快递",
  "description": "帮我取一下快递",
  "category": "ERRAND",
  "location": "菜鸟驿站",
  "deadline": "2026-05-20",
  "reward": 5,
  "genderLimit": "FEMALE_ONLY"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "task created",
  "data": {
    "taskId": 1
  }
}
```

### 错误响应

```json
{
  "code": 400,
  "message": "invalid task category",
  "data": null
}
```

---

## （2）查询任务列表

### GET /api/tasks

### 请求参数

| 参数 | 类型 | 说明 |
|---|---|---|
| page | Integer | 页码 |
| size | Integer | 每页数量 |
| category | String | 任务分类 |
| keyword | String | 搜索关键词 |
| location | String | 按距离筛选 |
| genderLimit | String | 按性别限制筛选 |
| sortBy | String | 排序方式（distance/time/credit） |

### 成功响应

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "records": []
  }
}
```

---

## （3）查询任务详情

### GET /api/tasks/{taskId}

### 成功响应

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "taskId": 1,
    "title": "代取快递",
    "description": "帮我取一下快递",
    "category": "ERRAND",
    "location": "菜鸟驿站",
    "deadline": "2026-05-20",
    "reward": 5,
    "genderLimit": "FEMALE_ONLY",
    "publisherId": "241880001",
    "status": "OPEN"
  }
}
```

### 错误响应

```json
{
  "code": 404,
  "message": "task not found",
  "data": null
}
```

---

## （4）删除任务

### DELETE /api/tasks/{taskId}

### 成功响应

```json
{
  "code": 200,
  "message": "task deleted"
}
```

---

# 3.6 订单模块 API

## （1）接单

### POST /api/tasks/{taskId}/accept

### 请求参数

无（taskId 从路径获取，接单人从 JWT Token 获取）

### 成功响应

```json
{
  "code": 200,
  "message": "order created",
  "data": {
    "orderId": 1
  }
}
```

### 错误响应

```json
{
  "code": 400,
  "message": "信用分不足，无法接单",
  "data": null
}
```

```json
{
  "code": 409,
  "message": "task already accepted",
  "data": null
}
```

---

## （2）取消订单

### POST /api/orders/{orderId}/cancel

### 请求参数

```json
{
  "reason": "时间冲突"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "order cancelled"
}
```

### 错误响应

```json
{
  "code": 400,
  "message": "已超过10分钟无责取消时间，将扣除信用分20",
  "data": null
}
```

---

## （3）确认完成

### POST /api/orders/{orderId}/complete

### 请求参数

无（orderId 从路径获取）

### 成功响应

```json
{
  "code": 200,
  "message": "order completed"
}
```

### 错误响应

```json
{
  "code": 400,
  "message": "订单状态不允许此操作",
  "data": null
}
```

---

## （4）查询订单详情

### GET /api/orders/{orderId}

### 成功响应

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "orderId": 1,
    "taskId": 1,
    "publisherId": "241880001",
    "takerId": "241880002",
    "status": "IN_PROGRESS",
    "createdAt": "2026-05-16T10:00:00",
    "completedAt": null
  }
}
```

---

## （5）查询订单历史

### GET /api/orders/history

### 成功响应

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "records": []
  }
}
```

---

# 3.7 信用评价模块 API

## （1）提交评价

### POST /api/reviews

### 请求参数

```json
{
  "orderId": 1,
  "star": 5,
  "content": "服务很好",
  "punctualScore": 5,
  "communicationScore": 4,
  "completionScore": 5
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "review submitted"
}
```

---

## （2）查询信用分

### GET /api/users/{userId}/credit

### 成功响应

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "totalScore": 600,
    "punctualityScore": 580,
    "communicationScore": 590,
    "completionScore": 595
  }
}
```

---

## （3）发起申诉

### POST /api/appeals

### 请求参数

```json
{
  "reviewId": 1,
  "reason": "恶意差评"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "appeal submitted"
}
```

---

# 3.8 消息模块 API

## （1）查询消息列表

### GET /api/messages

### 成功响应

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "records": []
  }
}
```

---

## （2）查询未读消息数量

### GET /api/messages/unread

### 成功响应

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "count": 3
  }
}
```

---

## （3）发送聊天消息

### POST /api/chat/send

### 请求参数

```json
{
  "receiverId": 2,
  "content": "你好"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "message sent"
}
```

---

# 3.9 举报与后台管理 API

## （1）提交举报

### POST /api/reports

### 请求参数

```json
{
  "taskId": 1,
  "reason": "违规内容"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "report submitted"
}
```

---

## （2）管理员封禁用户

### POST /api/admin/users/ban

### 请求参数

```json
{
  "userId": 1,
  "reason": "恶意刷单"
}
```

### 成功响应

```json
{
  "code": 200,
  "message": "user banned"
}
```

---

# 3.10 API 安全设计

系统 API 安全机制包括：

- JWT 身份认证
- 密码加密存储
- 接口权限校验
- 请求频率限制
- 敏感词过滤
- 非法请求拦截

---

# 3.11 API 设计总结

本系统 API：

- 覆盖核心业务模块
- 采用 RESTful 风格
- 提供统一响应结构
- 包含错误码规范
- 支持模块化开发
- 支持后续扩展与维护

满足：

- P3 API 文档要求
- 前后端联调需求
- 模块化架构设计要求