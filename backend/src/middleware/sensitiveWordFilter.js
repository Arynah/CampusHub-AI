/**
 * 敏感词过滤工具
 * 用于任务发布、私信聊天等内容审核
 *
 * 当前使用基础关键词列表，后续可扩展为 DFA 算法或接入第三方审核 API
 */

// 基础敏感词列表（示例，实际应由运营团队维护）
const SENSITIVE_WORDS = [
  // 违规交易
  '代写论文', '代写作业', '代考', '代做毕设', '代做大作业',
  '替考', '买论文', '卖论文',
  // 色情
  '约炮', '裸聊', '色情',
  // 欺诈
  '刷单', '兼职刷单', '日赚',
  // 违规药品
  '迷药', '春药',
];

/**
 * 检查内容是否包含敏感词
 * @param {string} content  待检测文本
 * @returns {{ passed: boolean, hitWord?: string }}
 */
function containsSensitiveWord(content) {
  if (!content) return { passed: true };

  const lowerContent = content.toLowerCase();
  for (const word of SENSITIVE_WORDS) {
    if (lowerContent.includes(word.toLowerCase())) {
      return { passed: false, hitWord: word };
    }
  }
  return { passed: true };
}

/**
 * 过滤敏感词（替换为 **）
 * @param {string} content
 * @returns {string}
 */
function filter(content) {
  if (!content) return content;

  let result = content;
  for (const word of SENSITIVE_WORDS) {
    const regex = new RegExp(word, 'gi');
    result = result.replace(regex, '**'.repeat(word.length / 2 || 1));
  }
  return result;
}

module.exports = { containsSensitiveWord, filter };
