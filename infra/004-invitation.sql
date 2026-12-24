CREATE TABLE IF NOT EXISTS ai_invitation (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 task_id BIGINT NOT NULL,
 helper_id BIGINT NOT NULL,
 state VARCHAR(12) NOT NULL DEFAULT 'PENDING',
 UNIQUE(task_id,helper_id),
 FOREIGN KEY(task_id) REFERENCES ai_flow(task_id),
 FOREIGN KEY(helper_id) REFERENCES user(user_id)
) ENGINE=InnoDB;
