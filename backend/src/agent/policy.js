const { z } = require('zod');

function fail(message, statusCode = 400, reason = 'INVALID_INPUT') {
  throw Object.assign(new Error(message), { statusCode, reason });
}

const sensitive =
  /取件码|提货码|验证码|密码|电话|手机|学号|微信|邮箱|@|https?:|(?:\d[ -]?){7}|[零一二三四五六七八九十\d]+(?:栋|幢|室|单元|号楼)|(?:宿舍|寝室|门牌|房间|楼)\s*号?\s*(?:是|为|:|：)?\s*\d|(?:快递|包裹|提取|收件|取货)码|[A-Za-z]?\d{1,3}-\d+-\d+/;
const publicText = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .transform((s) => s.normalize('NFKC'))
  .refine((s) => !sensitive.test(s) && !/\d{3}|宿舍|寝室|门牌/.test(s));
const place = publicText.refine((s) => !/下课|受伤|保密/.test(s));
const shape = {
  category: z.literal('ERRAND'),
  subType: z.literal('EXPRESS'),
  expressStation: place,
  location: place,
  title: publicText,
  packageCount: z.int().min(1).max(999),
  rewardFen: z.int().min(1).max(99999999),
  deadline: z.iso.datetime({ offset: true }),
  hideDorm: z.boolean(),
};
const editable = Object.keys(shape);
const patchSchema = z.strictObject(
  Object.fromEntries(editable.map((k) => [k, shape[k].nullable().optional()])),
);
const turnSchema = z.strictObject({
  draftId: z.int().positive().optional(),
  version: z.int().nonnegative(),
  text: z.string().trim().min(1).max(500).optional(),
  patch: patchSchema.optional(),
});

function validate(body, key) {
  if (!key || !/^[a-zA-Z0-9._:-]{1,128}$/.test(key)) fail('需要有效的 Idempotency-Key');
  const parsed = turnSchema.safeParse(body);
  if (!parsed.success) fail('请检查公开字段、正整数件数和金额（分）及带时区的截止时间');
  const { text, patch, version, draftId } = parsed.data;
  if (!!text === !!patch || (patch && !Object.keys(patch).length) || !!draftId !== version > 0) {
    fail('首轮版本为 0，后续需草稿编号和版本。只提交 text 或非空 patch');
  }
  return parsed.data;
}

function checkTime(time, now) {
  if (!time) return;
  const ms = Date.parse(time);
  if (!Number.isFinite(ms) || ms <= now || ms > now + 366 * 86400000)
    fail('截止时间须在未来一年内');
}

const labels = {
  subType: '是否代取快递',
  expressStation: '取件点',
  packageCount: '件数',
  location: '公开交接点',
  deadline: '最晚送达时间',
  rewardFen: '报酬',
};

function merge(old, change, now) {
  const fields = { hideDorm: true, ...old?.snapshot.fields };
  const sources = { hideDorm: 'rule', ...old?.sources };
  const conflicts = new Set(old?.snapshot.conflicts || []);
  for (const [k, value] of Object.entries(change.patch)) {
    fields[k] = value;
    sources[k] = change.sources[k];
    conflicts.delete(k);
  }
  for (const k of change.conflicts) conflicts.add(k);
  if (change.patch.category === null) {
    fields.subType = null;
    sources.subType = 'user';
  }
  if (fields.subType === 'EXPRESS') {
    fields.category = 'ERRAND';
    if (!change.patch.category) sources.category = 'rule';
  }
  if (fields.hideDorm === null) {
    fields.hideDorm = true;
    sources.hideDorm = 'rule';
  }
  if (change.patch.deadline) checkTime(change.patch.deadline, now);
  if (fields.deadline && Date.parse(fields.deadline) <= now) {
    fields.deadline = null;
    conflicts.add('deadline');
  }
  if (!fields.title || sources.title === 'rule') {
    fields.title = fields.subType ? (fields.expressStation || '') + '代取快递' : '待确认需求';
    sources.title = 'rule';
  }
  const missing = Object.keys(labels).filter((k) => fields[k] == null);
  for (const k of missing) fields[k] = null;
  const ready = !missing.length && !conflicts.size;
  const title = conflicts.size
    ? '请确认' + [...conflicts].map((k) => labels[k]).join('、')
    : ready
      ? '请核对代取需求'
      : '请补充' + missing.map((k) => labels[k]).join('、');
  const version = (old?.version || 0) + 1;
  const snapshot = {
    version,
    phase: ready ? 'READY' : 'DRAFT',
    fields,
    missing,
    conflicts: [...conflicts],
    mode: change.mode,
    fallbackReason: change.fallbackReason || null,
    card: {
      schemaVersion: 1,
      kind: ready ? 'PUBLISH_PREVIEW' : 'CLARIFY',
      title,
      editable,
      actions: ready ? ['PATCH', 'PUBLISH', 'DISCARD'] : ['PATCH', 'DISCARD'],
    },
  };
  return { snapshot, sources };
}

module.exports = { fail, validate, shape, sensitive, checkTime, merge };
