/**
 * 默认昵称生成工具
 * 格式："同学" + 4位随机数字
 */
function generateNickname() {
  const digits = Math.floor(1000 + Math.random() * 9000); // 1000-9999
  return `同学${digits}`;
}

module.exports = { generateNickname };
