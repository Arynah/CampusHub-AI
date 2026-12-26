CREATE TABLE IF NOT EXISTS ai_chat (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 task_id BIGINT NOT NULL,
 order_id BIGINT NOT NULL,
 sender_id BIGINT NOT NULL,
 body VARCHAR(500) NOT NULL,
 created_at BIGINT NOT NULL,
 INDEX(task_id,order_id,id),
 FOREIGN KEY(order_id) REFERENCES order_table(order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS ai_cursor (
 actor BIGINT PRIMARY KEY,
 position_id BIGINT NOT NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ai_feed (
 actor BIGINT NOT NULL,
 position_id BIGINT NOT NULL,
 event_id BIGINT NOT NULL,
 PRIMARY KEY(actor,position_id),
 FOREIGN KEY(event_id) REFERENCES ai_event(seq)
) ENGINE=InnoDB;
