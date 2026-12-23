# 数据隔离与启动前检查

A 负责 DB。旧 P0 库名 campushub，旧应用端口 3000。教师版的 backend/src/db/init-v2.sql 明确 USE campushub 并 DROP TABLE，严禁直接运行。改 .env 不能覆盖 SQL 中的 USE。

1. 在已获授权的独立 MySQL 实例上确认地址和端口，开发库 campushub_ai_v3，测试库 campushub_ai_v3_test。用 SELECT DATABASE() 和 SHOW TABLES 核对。不要把旧库管理员文件复制进仓库。
2. 对照 backend/src/models 和两份 SQL 抽取无 DROP、TRUNCATE、旧 USE 的建表迁移，在新空库验证。首次迁移及脚本仍为 ENV-01 待办，不能用未经审查的脚本替代。
3. 只给应用账号所需权限。复制 backend/.env.example 为 backend/.env，填写 DB、JWT 配置。不要覆盖已有文件。模型变量是未来约定。
4. 在 backend 运行 npm start，使用 http://127.0.0.1:3100/api/ping 和登录、任务列表依次验证。教师入口当前未显式限制绑定地址，A 在联调前限制回环接口；不要开放数据库端口。
