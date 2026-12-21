# 交付物4：ER 图与数据库设计

## 4.1 数据库设计目标

本系统数据库设计基于：

- P1 需求规格说明书
- P2 架构设计文档
- P3 核心类图

设计目标：

- 满足校园互助平台核心业务需求
- 保证数据一致性
- 降低数据冗余
- 支持模块化扩展
- 满足 MySQL 关系型数据库规范

系统采用：

```text
MySQL 8.0
```

数据库字符集：

```text
utf8mb4
```

---

## 4.2 核心实体 ER 关系说明

系统核心实体包括：

- User（用户）
- Task（任务）
- Order（订单）
- Review（评价）
- CreditRecord（信用记录）
- Message（消息）
- Report（举报）
- Appeal（申诉）
- GroupChat（群聊）

核心关系：

```text
User 1 ──── * Task           （一个用户发布多个任务）
User 1 ──── * Order          （一个用户参与多个订单）
Task 1 ──── 0..1 Order       （一个任务生成零个或一个订单）
Order 1 ──── 0..2 Review     （一个订单最多产生两条评价）
User 1 ──── * Message        （一个用户接收多条消息）
User 1 ──── * CreditRecord   （一个用户有多条信用记录）
User 1 ──── * Report         （一个用户可以提交多个举报）
Task 1 ──── * Report         （一个任务可以被多次举报）
Review 1 ──── 0..1 Appeal    （一条评价可以被申诉零次或一次）
GroupChat * ──── * User       （群聊与用户多对多关系）
```

---

## 4.3 ER 图（Mermaid）

```mermaid
erDiagram

USER {
    bigint user_id PK
    varchar student_id UK
    varchar password_hash
    varchar nickname
    varchar avatar
    varchar gender
    varchar college
    varchar campus
    varchar dormitory
    varchar contact
    text bio
    int credit_score
    int punctuality_score
    int communication_score
    int completion_score
    varchar role
    varchar status
    varchar verification_status
    datetime create_time
}

TASK {
    bigint task_id PK
    bigint publisher_id FK
    varchar title
    text description
    decimal reward
    varchar category
    varchar location
    varchar gender_limit
    varchar status
    datetime publish_time
    datetime deadline
}

ORDER_TABLE {
    bigint order_id PK
    bigint task_id FK
    bigint publisher_id FK
    bigint receiver_id FK
    varchar status
    tinyint publisher_confirmed
    tinyint receiver_confirmed
    tinyint receiver_arrived
    varchar cancel_reason
    varchar cancel_by
    datetime accept_time
    datetime cancel_time
    datetime create_time
    datetime finish_time
}

REVIEW {
    bigint review_id PK
    bigint order_id FK
    bigint reviewer_id FK
    bigint target_user_id FK
    int star
    int punctual_score
    int communication_score
    int completion_score
    text content
    datetime create_time
}

CREDIT_RECORD {
    bigint record_id PK
    bigint user_id FK
    int change_value
    varchar reason
    datetime create_time
}

MESSAGE {
    bigint message_id PK
    bigint sender_id FK
    bigint receiver_id FK
    varchar title
    text content
    varchar type
    tinyint is_read
    datetime send_time
}

REPORT {
    bigint report_id PK
    bigint reporter_id FK
    bigint task_id FK
    varchar report_type
    text reason
    varchar status
    datetime create_time
}

APPEAL {
    bigint appeal_id PK
    bigint review_id FK
    bigint user_id FK
    text reason
    varchar status
    datetime create_time
}

GROUP_CHAT {
    bigint group_id PK
    varchar group_name
    bigint task_id FK
    datetime create_time
    datetime expire_time
}

GROUP_MEMBER {
    bigint group_id PK_FK
    bigint user_id PK_FK
}

USER ||--o{ TASK : publishes
USER ||--o{ ORDER_TABLE : publisher
USER ||--o{ ORDER_TABLE : receiver
TASK ||--o| ORDER_TABLE : generates
ORDER_TABLE ||--o{ REVIEW : contains
USER ||--o{ REVIEW : writes
USER ||--o{ REVIEW : receives
USER ||--o{ CREDIT_RECORD : owns
USER ||--o{ MESSAGE : sends
USER ||--o{ MESSAGE : receives
USER ||--o{ REPORT : submits
TASK ||--o{ REPORT : reported
REVIEW ||--o| APPEAL : appealed
USER ||--o{ APPEAL : appeals
GROUP_CHAT ||--o{ GROUP_MEMBER : contains
USER ||--o{ GROUP_MEMBER : joins
```

---

## 4.4 数据表设计

### （1）用户表 user

```sql
CREATE TABLE user (
    user_id BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '主键，自增',
    student_id VARCHAR(20) UNIQUE NOT NULL COMMENT '学号，唯一标识',
    password_hash VARCHAR(255) NOT NULL COMMENT '密码哈希值，bcrypt加密存储',
    nickname VARCHAR(50) COMMENT '昵称',
    avatar VARCHAR(255) COMMENT '头像URL',
    gender VARCHAR(10) COMMENT '性别：男/女/其他',
    college VARCHAR(100) COMMENT '学院',
    campus VARCHAR(50) COMMENT '校区',
    dormitory VARCHAR(50) COMMENT '宿舍楼',
    contact VARCHAR(50) COMMENT '联系方式',
    bio TEXT COMMENT '个人简介，描述需求或技能',
    credit_score INT DEFAULT 600 COMMENT '信用分，初始600分，范围0-1000',
    punctuality_score INT DEFAULT 600 COMMENT '守时评分，初始600',
    communication_score INT DEFAULT 600 COMMENT '沟通评分，初始600',
    completion_score INT DEFAULT 600 COMMENT '完成度评分，初始600',
    role VARCHAR(20) DEFAULT 'USER' COMMENT '角色：USER/ADMIN',
    status VARCHAR(20) DEFAULT 'ACTIVE' COMMENT '账号状态：ACTIVE/FROZEN/BANNED',
    verification_status VARCHAR(20) DEFAULT 'UNVERIFIED' COMMENT '实名认证状态：UNVERIFIED/VERIFIED/REJECTED',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '注册时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';
```

---

### （2）任务表 task

```sql
CREATE TABLE task (
    task_id BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '主键，自增',
    publisher_id BIGINT NOT NULL COMMENT '发布者ID',
    title VARCHAR(100) NOT NULL COMMENT '任务标题',
    description TEXT COMMENT '任务详细描述',
    reward DECIMAL(10,2) COMMENT '报酬金额',
    category VARCHAR(30) NOT NULL COMMENT '任务分类：ERRAND/STUDY/SECOND_HAND/TEAM/OTHER',
    location VARCHAR(100) COMMENT '任务地点',
    gender_limit VARCHAR(20) DEFAULT 'NONE' COMMENT '接单性别限制：NONE/FEMALE_ONLY/MALE_ONLY',
    status VARCHAR(30) DEFAULT 'OPEN' COMMENT '任务状态：OPEN/IN_PROGRESS/COMPLETED/CANCELLED',
    publish_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '发布时间',
    deadline DATETIME COMMENT '截止时间',

    CONSTRAINT fk_task_publisher
        FOREIGN KEY (publisher_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='任务表';
```

---

### （3）订单表 order_table

```sql
CREATE TABLE order_table (
    order_id BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '主键，自增',
    task_id BIGINT UNIQUE NOT NULL COMMENT '任务ID，一个任务只能生成一个订单',
    publisher_id BIGINT NOT NULL COMMENT '发布者ID',
    receiver_id BIGINT COMMENT '接单者ID',
    status VARCHAR(30) DEFAULT 'PENDING' COMMENT '订单状态：PENDING/ACCEPTED/IN_PROGRESS/PENDING_CONFIRM/COMPLETED/CANCELLED/DISPUTED',
    publisher_confirmed TINYINT DEFAULT 0 COMMENT '发布者是否确认完成：0未确认/1已确认',
    receiver_confirmed TINYINT DEFAULT 0 COMMENT '接单者是否确认完成：0未确认/1已确认',
    receiver_arrived TINYINT DEFAULT 0 COMMENT '接单者是否已出发/到达：0未到达/1已到达',
    cancel_reason VARCHAR(255) COMMENT '取消原因',
    cancel_by VARCHAR(20) COMMENT '取消方：PUBLISHER/RECEIVER',
    accept_time DATETIME COMMENT '接单时间，用于10分钟无责取消窗口计算',
    cancel_time DATETIME COMMENT '取消时间',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '订单创建时间',
    finish_time DATETIME COMMENT '订单完成时间',

    CONSTRAINT fk_order_task
        FOREIGN KEY (task_id) REFERENCES task(task_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_order_publisher
        FOREIGN KEY (publisher_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_order_receiver
        FOREIGN KEY (receiver_id) REFERENCES user(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='订单表';
```

---

### （4）评价表 review

```sql
CREATE TABLE review (
    review_id BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '主键，自增',
    order_id BIGINT NOT NULL COMMENT '订单ID',
    reviewer_id BIGINT NOT NULL COMMENT '评价者ID',
    target_user_id BIGINT NOT NULL COMMENT '被评价者ID',
    star INT NOT NULL COMMENT '星级评分1-5',
    punctual_score INT DEFAULT 3 COMMENT '守时评分1-5',
    communication_score INT DEFAULT 3 COMMENT '沟通评分1-5',
    completion_score INT DEFAULT 3 COMMENT '完成度评分1-5',
    content TEXT COMMENT '文字评价内容',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '评价时间',

    CONSTRAINT fk_review_order
        FOREIGN KEY (order_id) REFERENCES order_table(order_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_review_reviewer
        FOREIGN KEY (reviewer_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_review_target
        FOREIGN KEY (target_user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT chk_star CHECK (star >= 1 AND star <= 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='评价表';
```

---

### （5）信用记录表 credit_record

```sql
CREATE TABLE credit_record (
    record_id BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '主键，自增',
    user_id BIGINT NOT NULL COMMENT '用户ID',
    change_value INT NOT NULL COMMENT '变动值，正数加分，负数扣分',
    reason VARCHAR(255) NOT NULL COMMENT '变动原因',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '变动时间',

    CONSTRAINT fk_credit_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='信用记录表';
```

---

### （6）消息表 message

```sql
CREATE TABLE message (
    message_id BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '主键，自增',
    sender_id BIGINT COMMENT '发送者ID，系统消息时为空',
    receiver_id BIGINT NOT NULL COMMENT '接收者ID',
    title VARCHAR(100) COMMENT '消息标题',
    content TEXT NOT NULL COMMENT '消息内容',
    type VARCHAR(30) NOT NULL COMMENT '消息类型：SYSTEM_NOTIFICATION/CHAT/ORDER_UPDATE/REVIEW_NOTICE',
    is_read TINYINT DEFAULT 0 COMMENT '是否已读：0未读/1已读',
    send_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '发送时间',

    CONSTRAINT fk_message_sender
        FOREIGN KEY (sender_id) REFERENCES user(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE,

    CONSTRAINT fk_message_receiver
        FOREIGN KEY (receiver_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息表';
```

---

### （7）举报表 report

```sql
CREATE TABLE report (
    report_id BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '主键，自增',
    reporter_id BIGINT NOT NULL COMMENT '举报者ID',
    task_id BIGINT COMMENT '被举报任务ID',
    report_type VARCHAR(30) NOT NULL COMMENT '举报类型：FRAUD/PORNOGRAPHY/ILLEGAL_TRADE/PERSONAL_ATTACK/OTHER',
    reason TEXT NOT NULL COMMENT '举报原因',
    status VARCHAR(30) DEFAULT 'PENDING' COMMENT '处理状态：PENDING/APPROVED/REJECTED',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '举报时间',

    CONSTRAINT fk_report_reporter
        FOREIGN KEY (reporter_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_report_task
        FOREIGN KEY (task_id) REFERENCES task(task_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='举报表';
```

---

### （8）申诉表 appeal

```sql
CREATE TABLE appeal (
    appeal_id BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '主键，自增',
    review_id BIGINT NOT NULL COMMENT '被申诉的评价ID',
    user_id BIGINT NOT NULL COMMENT '申诉者ID',
    reason TEXT NOT NULL COMMENT '申诉原因',
    status VARCHAR(30) DEFAULT 'PENDING' COMMENT '处理状态：PENDING/APPROVED/REJECTED',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '申诉时间',

    CONSTRAINT fk_appeal_review
        FOREIGN KEY (review_id) REFERENCES review(review_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_appeal_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='申诉表';
```

---

### （9）群聊表 group_chat

```sql
CREATE TABLE group_chat (
    group_id BIGINT PRIMARY KEY AUTO_INCREMENT COMMENT '主键，自增',
    group_name VARCHAR(100) NOT NULL COMMENT '群聊名称',
    task_id BIGINT COMMENT '关联的组队任务ID',
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    expire_time DATETIME COMMENT '过期时间，组队结束后24小时自动解散',

    CONSTRAINT fk_group_task
        FOREIGN KEY (task_id) REFERENCES task(task_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='群聊表';
```

---

### （10）群成员表 group_member

```sql
CREATE TABLE group_member (
    group_id BIGINT NOT NULL COMMENT '群聊ID',
    user_id BIGINT NOT NULL COMMENT '用户ID',

    PRIMARY KEY (group_id, user_id),

    CONSTRAINT fk_group_member_group
        FOREIGN KEY (group_id) REFERENCES group_chat(group_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_group_member_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='群成员表';
```

---

## 4.5 索引设计

| 表 | 索引字段 | 索引类型 | 用途说明 |
|---|---|---|---|
| user | student_id | UNIQUE INDEX | 学号唯一约束，学号登录时快速查找 |
| user | credit_score | INDEX | 按信用分排序查询 |
| user | status | INDEX | 管理员按账号状态筛选（正常/冻结/封禁） |
| user | role | INDEX | 管理员按角色筛选 |
| task | publisher_id | INDEX | 查询用户发布的任务列表 |
| task | category | INDEX | 按分类筛选任务 |
| task | publish_time | INDEX | 按发布时间排序，获取最新任务 |
| task | location | INDEX | 按地点筛选，支持附近任务查询 |
| task | status | INDEX | 按状态筛选（待接单/进行中） |
| order_table | task_id | UNIQUE INDEX | 确保一个任务只能生成一个订单 |
| order_table | receiver_id | INDEX | 查询用户的接单历史 |
| order_table | publisher_id | INDEX | 查询用户的发布历史 |
| order_table | status | INDEX | 按订单状态筛选 |
| review | order_id | INDEX | 通过订单查询评价 |
| review | target_user_id | INDEX | 查询用户收到的评价列表 |
| review | reviewer_id | INDEX | 查询用户发出的评价列表 |
| message | receiver_id | INDEX | 查询用户的消息列表，按时间排序 |
| message | is_read | INDEX | 查询未读消息 |
| report | reporter_id | INDEX | 查询用户的举报历史 |
| report | status | INDEX | 管理员按状态筛选举报 |
| appeal | review_id | INDEX | 通过评价查询申诉 |
| appeal | user_id | INDEX | 查询用户的申诉历史 |
| group_member | user_id | INDEX | 查询用户加入的群聊列表 |

**索引创建示例：**

```sql
CREATE INDEX idx_user_status ON user(status);
CREATE INDEX idx_user_role ON user(role);
CREATE INDEX idx_task_category ON task(category);
CREATE INDEX idx_task_publish_time ON task(publish_time);
CREATE INDEX idx_task_location ON task(location);
CREATE INDEX idx_task_status ON task(status);
CREATE INDEX idx_order_receiver ON order_table(receiver_id);
CREATE INDEX idx_order_publisher ON order_table(publisher_id);
CREATE INDEX idx_order_status ON order_table(status);
CREATE INDEX idx_review_target ON review(target_user_id);
CREATE INDEX idx_review_reviewer ON review(reviewer_id);
CREATE INDEX idx_message_receiver ON message(receiver_id);
CREATE INDEX idx_message_is_read ON message(is_read);
CREATE INDEX idx_report_status ON report(status);
```

---

## 4.6 隐私数据处理说明

### 密码存储

用户密码采用 **bcrypt** 单向哈希加密存储，不可逆。建表时存储的是 `password_hash` 而非明文密码。

- 注册时：`password_hash = bcrypt.hashSync(password, 10)`
- 登录时：`bcrypt.compareSync(inputPassword, password_hash)`
- 数据库泄露时：攻击者无法从哈希值反推出明文密码

### 手机号处理

根据 P2 用户模块设计，系统注册时不需要手机号。如后续版本引入手机号用于找回密码等功能，建议对手机号进行 **AES-256 对称加密** 存储：

```sql
-- 如需存储手机号，建议使用以下方式
phone_encrypted VARCHAR(255) COMMENT '手机号加密存储'
```

加密原因：手机号属于个人隐私信息，数据库泄露时明文手机号可被用于诈骗和骚扰。加密后即使数据库被导出，手机号也无法直接读取。

### 敏感信息访问控制

- `password_hash` 仅认证模块可访问
- 用户敏感信息（学号、联系方式）仅用户本人和管理员可查看
- 所有数据访问操作通过日志中间件记录，保留90天

---

## 4.7 数据库规范化说明

本数据库设计满足：

- **第一范式（1NF）**：所有字段均为原子值，无重复组
- **第二范式（2NF）**：所有非主键字段完全依赖于主键，无部分依赖
- **第三范式（3NF）**：所有非主键字段直接依赖于主键，无传递依赖

设计特点：

- 使用外键维护实体间引用完整性
- 联合主键处理多对多关系（group_member 表）
- 适当的冗余控制（credit_score 存储在 user 表而非每次从 credit_record 聚合计算，因为信用分是高频读取字段）

---

## 4.8 数据库设计总结

本数据库设计：

- 覆盖10个核心业务实体
- 建立完整的实体关系（一对多、多对多）
- 包含完整的 SQL 建表语句
- 设计合理的索引方案
- 明确隐私数据处理方案
- 满足 MySQL 关系型数据库规范

满足：

- P3 ER 图要求
- P3 建表 SQL 要求
- 模块化架构设计要求
- 后续后端开发需求