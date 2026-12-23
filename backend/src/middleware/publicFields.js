// Defense in depth for legacy task, template, notification and order serializers.
const { sensitive } = require('../agent/policy');
const text = /title|description|location|station|content|template_?name|preference|food_?list|item_?name|requirement|dormitory|nickname|address|remark|reason|course_?name/i;
module.exports = function publicFields(key, value) {
  if (/pickup_?code|room_?(number|no)|handoff|ciphertext/i.test(key)) return undefined;
  if (typeof value === 'string' && text.test(key)) {
    const normalized = value.normalize('NFKC');
    if (sensitive.test(normalized) || /(?:宿舍|寝室|房间|门牌|楼|栋).{0,6}\d|\d{3,4}(?:号|房|寝)|[A-Za-z][- ]?\d{3,4}(?!\d)|^\d{3,4}$/.test(normalized))
      return '已隐藏';
  }
  return value;
};
