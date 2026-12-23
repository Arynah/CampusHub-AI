CREATE TABLE IF NOT EXISTS ai_flow (
 task_id BIGINT PRIMARY KEY,
 draft_id BIGINT NOT NULL UNIQUE,
 version INT NOT NULL DEFAULT 1,
 phase VARCHAR(32) NOT NULL DEFAULT 'OPEN',
 selected_helper_id BIGINT,
 order_id BIGINT UNIQUE,
 flow_version INT NOT NULL DEFAULT 1,
 FOREIGN KEY (draft_id) REFERENCES ai_draft(id),
 FOREIGN KEY (task_id) REFERENCES task(task_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ai_response (
 task_id BIGINT NOT NULL,
 helper_id BIGINT NOT NULL,
 PRIMARY KEY(task_id,helper_id),
 FOREIGN KEY(task_id) REFERENCES ai_flow(task_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ai_action (
 actor BIGINT NOT NULL,
 verb VARCHAR(24) NOT NULL,
 request_key VARBINARY(128) NOT NULL,
 digest CHAR(64) NOT NULL,
 result JSON,
 PRIMARY KEY(actor,verb,request_key)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ai_event (
 seq BIGINT PRIMARY KEY AUTO_INCREMENT,
 actor BIGINT NOT NULL,
 kind VARCHAR(32) NOT NULL,
 payload JSON NOT NULL,
 INDEX(actor,seq)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ai_handoff (
 order_id BIGINT PRIMARY KEY,
 ciphertext BLOB NOT NULL,
 FOREIGN KEY(order_id) REFERENCES order_table(order_id)
) ENGINE=InnoDB;
