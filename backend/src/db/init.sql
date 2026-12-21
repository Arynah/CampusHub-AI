-- ====================================================================
-- CampusHub 校园互助服务平台 —— 数据库初始化脚本
-- 数据库：MySQL 8.0  字符集：utf8mb4
-- 基于：P3 ER 图 + 建表 SQL 设计文档
-- ====================================================================

CREATE DATABASE IF NOT EXISTS campushub
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE campushub;

-- ====================================================================
-- 1. 用户表 user
--    对应 P3 命名规范，用户模块的核心实体
-- ====================================================================
DROP TABLE IF EXISTS user;
CREATE TABLE user (
    user_id         BIGINT          PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    student_id      VARCHAR(20)     NOT NULL UNIQUE             COMMENT '学号，登录凭证，唯一',
    password_hash   VARCHAR(255)    NOT NULL                    COMMENT '密码哈希（bcrypt）',
    nickname        VARCHAR(50)                                 COMMENT '昵称，默认格式"同学+4位随机数字"',
    avatar          VARCHAR(255)                                COMMENT '头像 URL',
    gender          VARCHAR(10)                                 COMMENT '性别：男/女/其他',
    college         VARCHAR(100)                                COMMENT '学院',
    campus          VARCHAR(50)                                 COMMENT '校区',
    dormitory       VARCHAR(50)                                 COMMENT '宿舍楼（如"15栋402"）',
    enrollment_year INT                                         COMMENT '入学年份',
    contact         VARCHAR(50)                                 COMMENT '联系方式（手机号等）',
    bio             TEXT                                        COMMENT '个人简介/擅长领域',
    credit_score    INT             DEFAULT 600                 COMMENT '信用分，初始600，范围0-1000',
    punctuality_score   INT         DEFAULT 500                 COMMENT '守时分（三维信用分维度一）',
    communication_score INT         DEFAULT 500                 COMMENT '沟通分（三维信用分维度二）',
    completion_score    INT         DEFAULT 500                 COMMENT '完成度分（三维信用分维度三）',
    verification_status VARCHAR(20) DEFAULT 'UNVERIFIED'        COMMENT '实名认证：UNVERIFIED/VERIFIED/REJECTED',
    role            VARCHAR(20)     DEFAULT 'USER'              COMMENT '角色：USER/ADMIN',
    status          VARCHAR(20)     DEFAULT 'ACTIVE'            COMMENT '账号状态：ACTIVE/FROZEN/BANNED',
    create_time     DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '注册时间',
    update_time     DATETIME        DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- ====================================================================
-- 2. 任务表 task
--    对应需求发布与浏览模块（task 模块）
--    包含任务模板功能（UR-13）
-- ====================================================================
DROP TABLE IF EXISTS task;
CREATE TABLE task (
    task_id         BIGINT          PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    publisher_id    BIGINT          NOT NULL                    COMMENT '发布者ID',
    title           VARCHAR(100)    NOT NULL                    COMMENT '任务标题',
    description     TEXT                                        COMMENT '任务详细描述',
    reward          DECIMAL(10,2)                               COMMENT '报酬金额（元）',
    category        VARCHAR(30)     NOT NULL                    COMMENT '分类：ERRAND/STUDY/SECOND_HAND/TEAM/OTHER',
    sub_type        VARCHAR(30)                                 COMMENT '子类型（跑腿：EXPRESS/MEAL；组队：COMPETITION/GROUP_BUY/STUDY）',
    location        VARCHAR(100)                                COMMENT '任务地点（快递点/食堂/教学楼/宿舍楼等）',
    gender_limit    VARCHAR(20)     DEFAULT 'NONE'              COMMENT '接单性别限制：NONE/FEMALE_ONLY/MALE_ONLY',
    status          VARCHAR(30)     DEFAULT 'OPEN'              COMMENT '状态：OPEN/IN_PROGRESS/PENDING_CONFIRM/COMPLETED/CANCELLED/DISPUTED',
    publish_time    DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '发布时间',
    deadline        DATETIME                                    COMMENT '截止时间/期望完成时间',

    -- 跑腿子类型专用字段（UR-15~UR-19）
    express_station     VARCHAR(100)                            COMMENT '快递点名称（代取快递）',
    pickup_code         VARCHAR(50)                             COMMENT '取件码',
    package_count       INT                                     COMMENT '包裹数量',
    cafeteria           VARCHAR(100)                            COMMENT '食堂名称（代买饭）',
    food_list           TEXT                                    COMMENT '餐品列表',
    taste_preference    VARCHAR(100)                            COMMENT '口味偏好',

    -- 学习辅导专用字段（UR-20~UR-24）
    course_name         VARCHAR(100)                            COMMENT '课程名称',
    study_mode          VARCHAR(20)                             COMMENT '辅导形式：ONLINE/OFFLINE',
    expected_hours      INT                                     COMMENT '期望时长（小时）',
    hourly_rate         DECIMAL(10,2)                           COMMENT '每小时酬劳',

    -- 二手交易专用字段（UR-25~UR-29）
    item_name           VARCHAR(100)                            COMMENT '商品名称',
    original_price      DECIMAL(10,2)                           COMMENT '原价',
    selling_price       DECIMAL(10,2)                           COMMENT '售价',
    item_condition      VARCHAR(20)                             COMMENT '成色：BRAND_NEW/NINETY_NEW/EIGHTY_NEW/SEVENTY_NEW/OTHER',
    trade_location      VARCHAR(100)                            COMMENT '交易地点',
    product_status      VARCHAR(20)                             COMMENT '商品状态：ON_SALE/RESERVED/SOLD/DELISTED',

    -- 组队匹配专用字段（UR-30~UR-33）
    team_type           VARCHAR(30)                             COMMENT '组队类型：COMPETITION/GROUP_BUY/STUDY',
    member_limit        INT             DEFAULT 2               COMMENT '人数上限（2-10人）',
    current_members     INT             DEFAULT 1               COMMENT '当前成员数',
    join_deadline       DATETIME                                COMMENT '加入截止时间',
    join_requirement    VARCHAR(255)                            COMMENT '加入条件（如"需有Python基础"）',

    CONSTRAINT fk_task_publisher
        FOREIGN KEY (publisher_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='任务表（含跑腿/辅导/二手/组队四类）';

-- ====================================================================
-- 3. 订单表 order_table
--    对应订单流程管理模块（order 模块）
--    一个任务只能生成一个订单（task_id UNIQUE）
-- ====================================================================
DROP TABLE IF EXISTS order_table;
CREATE TABLE order_table (
    order_id            BIGINT      PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    task_id             BIGINT      UNIQUE NOT NULL             COMMENT '任务ID（一对一）',
    publisher_id        BIGINT      NOT NULL                    COMMENT '发布者ID',
    receiver_id         BIGINT                                  COMMENT '接单者ID',
    status              VARCHAR(30) DEFAULT 'PENDING'           COMMENT '状态：PENDING/ACCEPTED/IN_PROGRESS/PENDING_CONFIRM/COMPLETED/CANCELLED/DISPUTED',
    publisher_confirmed TINYINT     DEFAULT 0                   COMMENT '发布者是否确认：0未确认/1已确认',
    receiver_confirmed  TINYINT     DEFAULT 0                   COMMENT '接单者是否确认：0未确认/1已确认',
    receiver_arrived    TINYINT     DEFAULT 0                   COMMENT '接单者是否到达（跑腿场景）',
    cancel_reason       VARCHAR(255)                            COMMENT '取消原因',
    cancel_by           VARCHAR(20)                             COMMENT '取消方：PUBLISHER/RECEIVER/SYSTEM',
    cancel_time         DATETIME                                COMMENT '取消时间（用于计算10分钟宽限期）',
    accept_time         DATETIME                                COMMENT '接单时间',
    finish_time         DATETIME                                COMMENT '完成时间',
    create_time         DATETIME    DEFAULT CURRENT_TIMESTAMP   COMMENT '订单创建时间',
    update_time         DATETIME    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',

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

-- ====================================================================
-- 4. 评价表 review
--    对应评价与信用体系模块（credit 模块）
--    每个订单最多产生两条评价（双方互评）
-- ====================================================================
DROP TABLE IF EXISTS review;
CREATE TABLE review (
    review_id           BIGINT      PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    order_id            BIGINT      NOT NULL                    COMMENT '订单ID',
    reviewer_id         BIGINT      NOT NULL                    COMMENT '评价者ID（谁给出评价）',
    target_user_id      BIGINT      NOT NULL                    COMMENT '被评价者ID（谁收到评价）',
    star                INT         NOT NULL                    COMMENT '总体星级（1-5）',
    punctual_score      INT         DEFAULT 3                   COMMENT '守时评分（1-5）',
    communication_score INT         DEFAULT 3                   COMMENT '沟通评分（1-5）',
    completion_score    INT         DEFAULT 3                   COMMENT '完成度评分（1-5）',
    content             TEXT                                    COMMENT '文字评价',
    create_time         DATETIME    DEFAULT CURRENT_TIMESTAMP   COMMENT '评价时间',

    CONSTRAINT fk_review_order
        FOREIGN KEY (order_id) REFERENCES order_table(order_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_review_reviewer
        FOREIGN KEY (reviewer_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_review_target
        FOREIGN KEY (target_user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT chk_star CHECK (star >= 1 AND star <= 5),
    CONSTRAINT chk_punctual CHECK (punctual_score >= 1 AND punctual_score <= 5),
    CONSTRAINT chk_communication CHECK (communication_score >= 1 AND communication_score <= 5),
    CONSTRAINT chk_completion CHECK (completion_score >= 1 AND completion_score <= 5),

    -- 一个订单中，同一对评价者-被评价者只能有一条评价
    CONSTRAINT uk_order_reviewer_target UNIQUE (order_id, reviewer_id, target_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='评价表';

-- ====================================================================
-- 5. 信用记录表 credit_record
--    记录每次信用分变动的流水
-- ====================================================================
DROP TABLE IF EXISTS credit_record;
CREATE TABLE credit_record (
    record_id       BIGINT          PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    user_id         BIGINT          NOT NULL                    COMMENT '用户ID',
    change_value    INT             NOT NULL                    COMMENT '变动值（正数加分/负数扣分）',
    reason          VARCHAR(255)    NOT NULL                    COMMENT '变动原因',
    related_id      BIGINT                                      COMMENT '关联ID（评价ID/举报ID/管理员操作等）',
    create_time     DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '变动时间',

    CONSTRAINT fk_credit_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='信用记录表';

-- ====================================================================
-- 6. 消息表 message
--    对应消息通知模块（message 模块）
--    覆盖系统通知 + 一对一聊天（私信）
-- ====================================================================
DROP TABLE IF EXISTS message;
CREATE TABLE message (
    message_id      BIGINT          PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    sender_id       BIGINT                                      COMMENT '发送者ID（系统消息时为NULL）',
    receiver_id     BIGINT          NOT NULL                    COMMENT '接收者ID',
    title           VARCHAR(100)                                COMMENT '消息标题',
    content         TEXT            NOT NULL                    COMMENT '消息正文',
    image_url       VARCHAR(255)                                COMMENT '聊天图片URL（私信场景）',
    type            VARCHAR(30)     NOT NULL                    COMMENT '类型：SYSTEM_NOTIFICATION/CHAT/ORDER_UPDATE/REVIEW_NOTICE',
    is_read         TINYINT         DEFAULT 0                   COMMENT '是否已读：0未读/1已读',
    related_id      BIGINT                                      COMMENT '关联实体ID（任务/订单等）',
    send_time       DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '发送时间',

    CONSTRAINT fk_message_sender
        FOREIGN KEY (sender_id) REFERENCES user(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE,

    CONSTRAINT fk_message_receiver
        FOREIGN KEY (receiver_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息表（系统通知+私信聊天）';

-- ====================================================================
-- 7. 举报表 report
--    对应后台管理模块（admin 模块）
-- ====================================================================
DROP TABLE IF EXISTS report;
CREATE TABLE report (
    report_id       BIGINT          PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    reporter_id     BIGINT          NOT NULL                    COMMENT '举报者ID',
    target_type     VARCHAR(30)     NOT NULL                    COMMENT '举报对象类型：TASK/USER/MESSAGE',
    target_id       BIGINT          NOT NULL                    COMMENT '举报对象ID',
    report_type     VARCHAR(30)     NOT NULL                    COMMENT '举报类型：FRAUD/PORNOGRAPHY/ILLEGAL_TRADE/PERSONAL_ATTACK/OTHER',
    reason          TEXT            NOT NULL                    COMMENT '举报原因',
    status          VARCHAR(30)     DEFAULT 'PENDING'           COMMENT '处理状态：PENDING/APPROVED/REJECTED/WARNED/SCORE_DEDUCTED/BANNED',
    handler_id      BIGINT                                      COMMENT '处理人（管理员ID）',
    handle_result   TEXT                                        COMMENT '处理结果说明',
    handle_time     DATETIME                                    COMMENT '处理时间',
    create_time     DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '举报时间',

    CONSTRAINT fk_report_reporter
        FOREIGN KEY (reporter_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_report_handler
        FOREIGN KEY (handler_id) REFERENCES user(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='举报表';

-- ====================================================================
-- 8. 申诉表 appeal
--    用户对不公正评价发起申诉（UR-38）
-- ====================================================================
DROP TABLE IF EXISTS appeal;
CREATE TABLE appeal (
    appeal_id       BIGINT          PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    review_id       BIGINT          NOT NULL                    COMMENT '被申诉的评价ID',
    user_id         BIGINT          NOT NULL                    COMMENT '申诉者ID',
    reason          TEXT            NOT NULL                    COMMENT '申诉原因',
    status          VARCHAR(30)     DEFAULT 'PENDING'           COMMENT '处理状态：PENDING/APPROVED/REJECTED',
    handler_id      BIGINT                                      COMMENT '处理人（管理员ID）',
    handle_result   TEXT                                        COMMENT '处理结果说明',
    handle_time     DATETIME                                    COMMENT '处理时间',
    create_time     DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '申诉时间',

    CONSTRAINT fk_appeal_review
        FOREIGN KEY (review_id) REFERENCES review(review_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_appeal_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_appeal_handler
        FOREIGN KEY (handler_id) REFERENCES user(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='申诉表';

-- ====================================================================
-- 9. 群聊表 group_chat
--    组队成功后自动创建（UR-32），组队结束后24小时自动解散
-- ====================================================================
DROP TABLE IF EXISTS group_chat;
CREATE TABLE group_chat (
    group_id        BIGINT          PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    group_name      VARCHAR(100)    NOT NULL                    COMMENT '群聊名称',
    task_id         BIGINT                                      COMMENT '关联的组队任务ID',
    creator_id      BIGINT          NOT NULL                    COMMENT '创建者ID（队长）',
    status          VARCHAR(20)     DEFAULT 'ACTIVE'            COMMENT '状态：ACTIVE/DISSOLVED',
    create_time     DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '创建时间',
    expire_time     DATETIME                                    COMMENT '过期时间（组队结束后24小时）',

    CONSTRAINT fk_group_task
        FOREIGN KEY (task_id) REFERENCES task(task_id)
        ON DELETE SET NULL ON UPDATE CASCADE,

    CONSTRAINT fk_group_creator
        FOREIGN KEY (creator_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='群聊表';

-- ====================================================================
-- 10. 群成员表 group_member
--     群聊-用户多对多关系
-- ====================================================================
DROP TABLE IF EXISTS group_member;
CREATE TABLE group_member (
    group_id        BIGINT          NOT NULL                    COMMENT '群聊ID',
    user_id         BIGINT          NOT NULL                    COMMENT '用户ID',
    role            VARCHAR(20)     DEFAULT 'MEMBER'             COMMENT '角色：OWNER/MEMBER',
    join_time       DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '加入时间',

    PRIMARY KEY (group_id, user_id),

    CONSTRAINT fk_gm_group
        FOREIGN KEY (group_id) REFERENCES group_chat(group_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_gm_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='群成员表';

-- ====================================================================
-- 11. 任务模板表（UR-13 常用模板一键发布）
-- ====================================================================
DROP TABLE IF EXISTS task_template;
CREATE TABLE task_template (
    template_id     BIGINT          PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    user_id         BIGINT          NOT NULL                    COMMENT '所属用户ID',
    template_name   VARCHAR(50)     NOT NULL                    COMMENT '模板名称（如"每周三代取快递"）',
    category        VARCHAR(30)     NOT NULL                    COMMENT '任务分类',
    title           VARCHAR(100)                                COMMENT '预设标题',
    description     TEXT                                        COMMENT '预设描述',
    reward          DECIMAL(10,2)                               COMMENT '预设报酬',
    location        VARCHAR(100)                                COMMENT '预设地点',
    create_time     DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '创建时间',

    CONSTRAINT fk_template_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='任务模板表';

-- ====================================================================
-- 12. 队伍加入申请表 team_join_application
--     组队匹配——用户申请加入队伍（UR-31）
-- ====================================================================
DROP TABLE IF EXISTS team_join_application;
CREATE TABLE team_join_application (
    application_id  BIGINT          PRIMARY KEY AUTO_INCREMENT  COMMENT '主键，自增',
    task_id         BIGINT          NOT NULL                    COMMENT '组队任务ID',
    applicant_id    BIGINT          NOT NULL                    COMMENT '申请者ID',
    reason          VARCHAR(255)                                COMMENT '申请理由',
    status          VARCHAR(20)     DEFAULT 'PENDING'           COMMENT '状态：PENDING/APPROVED/REJECTED',
    apply_time      DATETIME        DEFAULT CURRENT_TIMESTAMP   COMMENT '申请时间',
    process_time    DATETIME                                    COMMENT '处理时间',

    CONSTRAINT fk_application_task
        FOREIGN KEY (task_id) REFERENCES task(task_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_application_applicant
        FOREIGN KEY (applicant_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    -- 同一用户对同一任务只能申请一次
    CONSTRAINT uk_task_applicant UNIQUE (task_id, applicant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='队伍加入申请表';

-- ====================================================================
-- 索 引
-- 按 P3 索引设计方案创建
-- ====================================================================

-- user 表索引
CREATE INDEX idx_user_credit_score ON user(credit_score);
CREATE INDEX idx_user_dormitory ON user(dormitory);
CREATE INDEX idx_user_status ON user(status);

-- task 表索引
CREATE INDEX idx_task_publisher ON task(publisher_id);
CREATE INDEX idx_task_category ON task(category);
CREATE INDEX idx_task_publish_time ON task(publish_time);
CREATE INDEX idx_task_location ON task(location);
CREATE INDEX idx_task_status ON task(status);
CREATE INDEX idx_task_gender_limit ON task(gender_limit);

-- order_table 索引
CREATE INDEX idx_order_publisher ON order_table(publisher_id);
CREATE INDEX idx_order_receiver ON order_table(receiver_id);
CREATE INDEX idx_order_status ON order_table(status);
CREATE INDEX idx_order_create_time ON order_table(create_time);

-- review 索引
CREATE INDEX idx_review_order ON review(order_id);
CREATE INDEX idx_review_target ON review(target_user_id);
CREATE INDEX idx_review_reviewer ON review(reviewer_id);

-- credit_record 索引
CREATE INDEX idx_credit_user ON credit_record(user_id);
CREATE INDEX idx_credit_create_time ON credit_record(create_time);

-- message 索引
CREATE INDEX idx_message_receiver ON message(receiver_id);
CREATE INDEX idx_message_is_read ON message(is_read);
CREATE INDEX idx_message_send_time ON message(send_time);
CREATE INDEX idx_message_sender_receiver ON message(sender_id, receiver_id);

-- report 索引
CREATE INDEX idx_report_reporter ON report(reporter_id);
CREATE INDEX idx_report_status ON report(status);
CREATE INDEX idx_report_create_time ON report(create_time);

-- appeal 索引
CREATE INDEX idx_appeal_review ON appeal(review_id);
CREATE INDEX idx_appeal_user ON appeal(user_id);
CREATE INDEX idx_appeal_status ON appeal(status);

-- group_member 索引
CREATE INDEX idx_gm_user ON group_member(user_id);

-- task_template 索引
CREATE INDEX idx_template_user ON task_template(user_id);

-- team_join_application 索引
CREATE INDEX idx_application_task ON team_join_application(task_id);
CREATE INDEX idx_application_applicant ON team_join_application(applicant_id);

-- ====================================================================
-- 插入默认管理员账号（密码: admin123，bcrypt hash）
-- ====================================================================
INSERT INTO user (student_id, password_hash, nickname, role, verification_status, status)
VALUES ('admin001', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
        '系统管理员', 'ADMIN', 'VERIFIED', 'ACTIVE');

-- ====================================================================
-- 初始化完成
-- ====================================================================
