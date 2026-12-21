-- ====================================================================
-- CampusHub 数据库重建脚本 (v2)
-- 用法: mysql -u root -p < backend/src/db/init-v2.sql
--
-- 此脚本与所有后端 Model 的 INSERT/UPDATE 列定义逐列对齐
-- 表名: user / task / order_table / review / credit_record / message
--       report / appeal / group_chat / group_member / task_template
--       team_join_application
-- ====================================================================

SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS campushub
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE campushub;

-- ====================================================================
-- 0. 删除旧表（按依赖倒序）
-- ====================================================================
DROP TABLE IF EXISTS team_join_application;
DROP TABLE IF EXISTS task_template;
DROP TABLE IF EXISTS group_member;
DROP TABLE IF EXISTS group_chat;
DROP TABLE IF EXISTS appeal;
DROP TABLE IF EXISTS report;
DROP TABLE IF EXISTS message;
DROP TABLE IF EXISTS credit_record;
DROP TABLE IF EXISTS review;
DROP TABLE IF EXISTS order_table;
DROP TABLE IF EXISTS task;
DROP TABLE IF EXISTS user;

-- ====================================================================
-- 1. 用户表 user
--    对应 UserModel.create() —— 14 个插入列
--    INSERT: student_id, password_hash, nickname, gender, college,
--            campus, dormitory, enrollment_year, contact, bio,
--            credit_score, verification_status, role, status
--    + user_id (PK AUTO), punctuality/communication/completion_score,
--      avatar, create_time, update_time
-- ====================================================================
CREATE TABLE user (
    user_id             BIGINT          PRIMARY KEY AUTO_INCREMENT,
    student_id          VARCHAR(20)     NOT NULL UNIQUE,
    password_hash       VARCHAR(255)    NOT NULL,
    nickname            VARCHAR(50),
    avatar              VARCHAR(255),
    gender              VARCHAR(10),
    college             VARCHAR(100),
    campus              VARCHAR(50),
    dormitory           VARCHAR(50),
    enrollment_year     INT,
    contact             VARCHAR(50),
    bio                 TEXT,
    credit_score        INT             DEFAULT 600,
    punctuality_score   INT             DEFAULT 500,
    communication_score INT             DEFAULT 500,
    completion_score    INT             DEFAULT 500,
    verification_status VARCHAR(20)     DEFAULT 'UNVERIFIED',
    role                VARCHAR(20)     DEFAULT 'USER',
    status              VARCHAR(20)     DEFAULT 'ACTIVE',
    create_time         DATETIME        DEFAULT CURRENT_TIMESTAMP,
    update_time         DATETIME        DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- ====================================================================
-- 2. 任务表 task
--    对应 TaskModel.create() —— 31 个插入列
--    INSERT: publisher_id, title, description, reward, category,
--            sub_type, location, gender_limit, status, deadline,
--            express_station, pickup_code, package_count,
--            cafeteria, food_list, taste_preference,
--            course_name, study_mode, expected_hours, hourly_rate,
--            item_name, original_price, selling_price,
--            item_condition, trade_location, product_status,
--            team_type, member_limit, current_members,
--            join_deadline, join_requirement
--    + task_id (PK AUTO), publish_time (DEFAULT)
-- ====================================================================
CREATE TABLE task (
    task_id             BIGINT          PRIMARY KEY AUTO_INCREMENT,
    publisher_id        BIGINT          NOT NULL,
    title               VARCHAR(100)    NOT NULL,
    description         TEXT,
    reward              DECIMAL(10,2),
    category            VARCHAR(30)     NOT NULL,
    sub_type            VARCHAR(30),
    location            VARCHAR(100),
    gender_limit        VARCHAR(20)     DEFAULT 'NONE',
    status              VARCHAR(30)     DEFAULT 'OPEN',
    publish_time        DATETIME        DEFAULT CURRENT_TIMESTAMP,
    deadline            DATETIME,
    -- 跑腿子类型
    express_station     VARCHAR(100),
    pickup_code         VARCHAR(50),
    package_count       INT,
    cafeteria           VARCHAR(100),
    food_list           TEXT,
    taste_preference    VARCHAR(100),
    -- 学习辅导
    course_name         VARCHAR(100),
    study_mode          VARCHAR(20),
    expected_hours      INT,
    hourly_rate         DECIMAL(10,2),
    -- 二手交易
    item_name           VARCHAR(100),
    original_price      DECIMAL(10,2),
    selling_price       DECIMAL(10,2),
    item_condition      VARCHAR(20),
    trade_location      VARCHAR(100),
    product_status      VARCHAR(20),
    -- 组队匹配
    team_type           VARCHAR(30),
    member_limit        INT             DEFAULT 2,
    current_members     INT             DEFAULT 1,
    join_deadline       DATETIME,
    join_requirement    VARCHAR(255),

    CONSTRAINT fk_task_publisher
        FOREIGN KEY (publisher_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='任务表';

-- ====================================================================
-- 3. 订单表 order_table
--    对应 OrderModel.create() —— 5 个插入列
--    INSERT: task_id, publisher_id, receiver_id, status, accept_time
--    + order_id (PK AUTO), publisher/receiver_confirmed,
--      receiver_arrived, cancel_reason, cancel_by, cancel_time,
--      finish_time, create_time, update_time
-- ====================================================================
CREATE TABLE order_table (
    order_id            BIGINT          PRIMARY KEY AUTO_INCREMENT,
    task_id             BIGINT          UNIQUE NOT NULL,
    publisher_id        BIGINT          NOT NULL,
    receiver_id         BIGINT,
    status              VARCHAR(30)     DEFAULT 'PENDING',
    publisher_confirmed TINYINT         DEFAULT 0,
    receiver_confirmed  TINYINT         DEFAULT 0,
    receiver_arrived    TINYINT         DEFAULT 0,
    cancel_reason       VARCHAR(255),
    cancel_by           VARCHAR(20),
    cancel_time         DATETIME,
    accept_time         DATETIME,
    finish_time         DATETIME,
    create_time         DATETIME        DEFAULT CURRENT_TIMESTAMP,
    update_time         DATETIME        DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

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
--    对应 ReviewModel.create() —— 8 个插入列
--    INSERT: order_id, reviewer_id, target_user_id, star,
--            punctual_score, communication_score, completion_score, content
--    + review_id (PK AUTO), create_time (DEFAULT)
-- ====================================================================
CREATE TABLE review (
    review_id           BIGINT          PRIMARY KEY AUTO_INCREMENT,
    order_id            BIGINT          NOT NULL,
    reviewer_id         BIGINT          NOT NULL,
    target_user_id      BIGINT          NOT NULL,
    star                INT             NOT NULL,
    punctual_score      INT             DEFAULT 3,
    communication_score INT             DEFAULT 3,
    completion_score    INT             DEFAULT 3,
    content             TEXT,
    create_time         DATETIME        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_review_order
        FOREIGN KEY (order_id) REFERENCES order_table(order_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_review_reviewer
        FOREIGN KEY (reviewer_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_review_target
        FOREIGN KEY (target_user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uk_review_uniq UNIQUE (order_id, reviewer_id, target_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='评价表';

-- ====================================================================
-- 5. 信用记录表 credit_record
--    对应 CreditService._changeCredit() / _applyReviewScore() 的 INSERT
--    INSERT: user_id, change_value, reason, related_id
--    + record_id (PK AUTO), create_time (DEFAULT)
-- ====================================================================
CREATE TABLE credit_record (
    record_id           BIGINT          PRIMARY KEY AUTO_INCREMENT,
    user_id             BIGINT          NOT NULL,
    change_value        INT             NOT NULL,
    reason              VARCHAR(255)    NOT NULL,
    related_id          BIGINT,
    create_time         DATETIME        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_credit_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='信用记录表';

-- ====================================================================
-- 6. 消息表 message
--    对应 MessageModel.create() —— 7 个插入列
--    INSERT: sender_id, receiver_id, title, content,
--            image_url, type, related_id
--    + message_id (PK AUTO), is_read (DEFAULT), send_time (DEFAULT)
-- ====================================================================
CREATE TABLE message (
    message_id          BIGINT          PRIMARY KEY AUTO_INCREMENT,
    sender_id           BIGINT,
    receiver_id         BIGINT          NOT NULL,
    title               VARCHAR(100),
    content             TEXT            NOT NULL,
    image_url           VARCHAR(255),
    type                VARCHAR(30)     NOT NULL,
    is_read             TINYINT         DEFAULT 0,
    related_id          BIGINT,
    send_time           DATETIME        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_message_sender
        FOREIGN KEY (sender_id) REFERENCES user(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_message_receiver
        FOREIGN KEY (receiver_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息表';

-- ====================================================================
-- 7. 举报表 report
--    对应 ReportModel.create() —— 5 个插入列
--    INSERT: reporter_id, target_type, target_id, report_type, reason
-- ====================================================================
CREATE TABLE report (
    report_id           BIGINT          PRIMARY KEY AUTO_INCREMENT,
    reporter_id         BIGINT          NOT NULL,
    target_type         VARCHAR(30)     NOT NULL,
    target_id           BIGINT          NOT NULL,
    report_type         VARCHAR(30)     NOT NULL,
    reason              TEXT            NOT NULL,
    status              VARCHAR(30)     DEFAULT 'PENDING',
    handler_id          BIGINT,
    handle_result       TEXT,
    handle_time         DATETIME,
    create_time         DATETIME        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_report_reporter
        FOREIGN KEY (reporter_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_report_handler
        FOREIGN KEY (handler_id) REFERENCES user(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='举报表';

-- ====================================================================
-- 8. 申诉表 appeal
--    对应 ReviewModel.createAppeal() —— 3 个插入列
--    INSERT: review_id, user_id, reason
-- ====================================================================
CREATE TABLE appeal (
    appeal_id           BIGINT          PRIMARY KEY AUTO_INCREMENT,
    review_id           BIGINT          NOT NULL,
    user_id             BIGINT          NOT NULL,
    reason              TEXT            NOT NULL,
    status              VARCHAR(30)     DEFAULT 'PENDING',
    handler_id          BIGINT,
    handle_result       TEXT,
    handle_time         DATETIME,
    create_time         DATETIME        DEFAULT CURRENT_TIMESTAMP,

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
-- ====================================================================
CREATE TABLE group_chat (
    group_id            BIGINT          PRIMARY KEY AUTO_INCREMENT,
    group_name          VARCHAR(100)    NOT NULL,
    task_id             BIGINT,
    creator_id          BIGINT          NOT NULL,
    status              VARCHAR(20)     DEFAULT 'ACTIVE',
    create_time         DATETIME        DEFAULT CURRENT_TIMESTAMP,
    expire_time         DATETIME,

    CONSTRAINT fk_group_task
        FOREIGN KEY (task_id) REFERENCES task(task_id)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_group_creator
        FOREIGN KEY (creator_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='群聊表';

-- ====================================================================
-- 10. 群成员表 group_member
-- ====================================================================
CREATE TABLE group_member (
    group_id            BIGINT          NOT NULL,
    user_id             BIGINT          NOT NULL,
    role                VARCHAR(20)     DEFAULT 'MEMBER',
    join_time           DATETIME        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (group_id, user_id),

    CONSTRAINT fk_gm_group
        FOREIGN KEY (group_id) REFERENCES group_chat(group_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_gm_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='群成员表';

-- ====================================================================
-- 11. 任务模板表 task_template
--     对应 TaskModel.saveTemplate() —— 7 个插入列
--     INSERT: user_id, template_name, category, title, description, reward, location
-- ====================================================================
CREATE TABLE task_template (
    template_id         BIGINT          PRIMARY KEY AUTO_INCREMENT,
    user_id             BIGINT          NOT NULL,
    template_name       VARCHAR(50)     NOT NULL,
    category            VARCHAR(30)     NOT NULL,
    title               VARCHAR(100),
    description         TEXT,
    reward              DECIMAL(10,2),
    location            VARCHAR(100),
    create_time         DATETIME        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_template_user
        FOREIGN KEY (user_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='任务模板表';

-- ====================================================================
-- 12. 队伍加入申请表 team_join_application
-- ====================================================================
CREATE TABLE team_join_application (
    application_id      BIGINT          PRIMARY KEY AUTO_INCREMENT,
    task_id             BIGINT          NOT NULL,
    applicant_id        BIGINT          NOT NULL,
    reason              VARCHAR(255),
    status              VARCHAR(20)     DEFAULT 'PENDING',
    apply_time          DATETIME        DEFAULT CURRENT_TIMESTAMP,
    process_time        DATETIME,

    CONSTRAINT fk_application_task
        FOREIGN KEY (task_id) REFERENCES task(task_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_application_applicant
        FOREIGN KEY (applicant_id) REFERENCES user(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uk_task_applicant UNIQUE (task_id, applicant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='队伍加入申请表';

-- ====================================================================
-- 索 引
-- ====================================================================
CREATE INDEX idx_user_credit_score    ON user(credit_score);
CREATE INDEX idx_user_dormitory       ON user(dormitory);
CREATE INDEX idx_user_status          ON user(status);

CREATE INDEX idx_task_publisher       ON task(publisher_id);
CREATE INDEX idx_task_category        ON task(category);
CREATE INDEX idx_task_publish_time    ON task(publish_time);
CREATE INDEX idx_task_location        ON task(location);
CREATE INDEX idx_task_status          ON task(status);
CREATE INDEX idx_task_gender_limit    ON task(gender_limit);

CREATE INDEX idx_order_publisher      ON order_table(publisher_id);
CREATE INDEX idx_order_receiver       ON order_table(receiver_id);
CREATE INDEX idx_order_status         ON order_table(status);
CREATE INDEX idx_order_create_time    ON order_table(create_time);

CREATE INDEX idx_review_order         ON review(order_id);
CREATE INDEX idx_review_target        ON review(target_user_id);
CREATE INDEX idx_review_reviewer      ON review(reviewer_id);

CREATE INDEX idx_credit_user          ON credit_record(user_id);
CREATE INDEX idx_credit_create_time   ON credit_record(create_time);

CREATE INDEX idx_message_receiver     ON message(receiver_id);
CREATE INDEX idx_message_is_read      ON message(is_read);
CREATE INDEX idx_message_send_time    ON message(send_time);
CREATE INDEX idx_message_pair         ON message(sender_id, receiver_id);

CREATE INDEX idx_report_reporter      ON report(reporter_id);
CREATE INDEX idx_report_status        ON report(status);
CREATE INDEX idx_report_create_time   ON report(create_time);

CREATE INDEX idx_appeal_review        ON appeal(review_id);
CREATE INDEX idx_appeal_user          ON appeal(user_id);
CREATE INDEX idx_appeal_status        ON appeal(status);

CREATE INDEX idx_gm_user              ON group_member(user_id);

CREATE INDEX idx_template_user        ON task_template(user_id);

CREATE INDEX idx_application_task     ON team_join_application(task_id);
CREATE INDEX idx_application_applicant ON team_join_application(applicant_id);

-- ====================================================================
-- 默认管理员 (学号: admin001  密码: admin123)
-- ====================================================================
INSERT INTO user (student_id, password_hash, nickname, role, verification_status, status)
VALUES ('admin001',
        '$2a$10$r2DD9I9PHiEdA3Bnu4B22erBy7GGJSr.tBWwjpP1FRuOYI8/BmKFa',
        '系统管理员', 'ADMIN', 'VERIFIED', 'ACTIVE');

SET FOREIGN_KEY_CHECKS = 1;

-- ====================================================================
-- 初始化完成
-- 验证: SELECT COUNT(*) FROM user; → 应返回 1（管理员）
--       SHOW TABLES; → 应显示 12 张表
-- ====================================================================
