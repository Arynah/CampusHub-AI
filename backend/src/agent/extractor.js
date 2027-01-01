const { z } = require('zod');
const { propose } = require('./provider');
const { shape, fail, sensitive, checkTime } = require('./policy');

const keys = ['expressStation', 'location', 'packageCount', 'rewardFen', 'deadline'];
const field = z.enum(keys);
const candidate = z.strictObject({
  set: z.strictObject(Object.fromEntries(keys.map((k) => [k, shape[k].optional()]))),
  clear: z.array(field),
  evidence: z.partialRecord(field, z.string().min(1).max(500)),
  conflicts: z.array(field),
});

function number(s) {
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  const digits = '零一二三四五六七八九';
  const [a, b] = s.replaceAll('两', '二').split('十');
  if (a.length > 1 || (b && b.length > 1) || s.split('十').length > 2) fail('请用阿拉伯数字填写');
  return b === undefined
    ? digits.indexOf(a)
    : (a ? digits.indexOf(a) : 1) * 10 + (b ? digits.indexOf(b) : 0);
}

// Hold only unresolved clauses. A model must not choose a value for them.
function unresolvedFields(clause, previous, now) {
  const withdraw = /撤销|撤回|删掉|删除|清空|取消|去掉|作废|不要了/.test(clause);
  const choice = /(?:或者|或是|二选一|任选|选一个|两个说法|两种说法)|.(?:或|还是)./.test(clause)
    && !/^(?:件数|数量|报酬|金额|时间|取件点|交接点)?还是/.test(clause);
  const pause = /先缓|缓一缓|暂缓|先等等|先放放|稍后再|回头再|没定|没决定|没确定|不确定|没想好|还在选|待确认/.test(clause);
  const range = /[0-9一二两三四五六七八九十](?:到|至|~)[0-9一二两三四五六七八九十]+(?:件|元|块)/.test(clause);
  if (!withdraw && !choice && !pause && !range) return [];
  const targets = [];
  if (/取件|取货|取包裹|取快递|取的地方|从.+取/.test(clause)) targets.push('expressStation');
  if (/交接|送到|送往|送至|送达地|收货|碰面/.test(clause)) targets.push('location');
  if (!targets.length && /地点|地址|位置|地方|[东西南北]门|驿站|快递站/.test(clause))
    targets.push('expressStation', 'location');
  if (/报酬|金额|费用|酬金|跑腿费|元|块钱?/.test(clause)) targets.push('rewardFen');
  if (/数量|件数|几件|[0-9一二两三四五六七八九十]件/.test(clause)) targets.push('packageCount');
  if (/时间|截止|期限|几点|[0-9一二两三四五六七八九十]点/.test(clause)) targets.push('deadline');
  if (choice || pause || range) return targets;
  if (!previous || /取消代取/.test(clause)) return [];
  if (targets.length > 1) return targets;
  if (targets.length === 1) {
    // An unrecognised withdrawal must not silently preserve a ready preview.
    const key = targets[0];
    return rules(clause, now, previous).clear.includes(key) ? [] : targets;
  }
  if (!targets.length && /那个|这一项|上一个|上一项|刚才|之前的|上次的|^(?:撤销|撤回)$/.test(clause))
    return keys.filter(key => previous[key] != null);
  return [];
}

function rules(text, now, previous, quotes = new Set()) {
  // Only the new count is a candidate in an explicit correction.
  text = text.replace(
    /(?:从|把)[0-9零一二两三四五六七八九十]+(?:件|个|份)(?=改[成为][0-9零一二两三四五六七八九十]+(?:件|个|份))/g,
    '',
  );
  const set = {},
    evidence = {},
    clear = [],
    conflicts = [];
  // A description of alternatives is not a place or a parcel count.
  text = text.split(/([,。;!?])/).map(clause => {
    if (!/两个说法|没定|没决定|没确定|不确定|没想好|还在选/.test(clause)) return clause;
    const pickup = /取件点|取件处|取货点|取件站/.test(clause);
    const delivery = /交接点|送达地点/.test(clause);
    if (pickup) conflicts.push('expressStation');
    if (delivery) conflicts.push('location');
    return pickup || delivery ? '' : clause;
  }).join('');
  function add(k, v, quote) {
    if (!shape[k].safeParse(v).success) fail('请检查公开交接点、正整数件数、报酬或截止时间');
    if (Object.hasOwn(set, k) && set[k] !== v) conflicts.push(k);
    set[k] = v;
    evidence[k] = quote;
    quotes.add(quote);
  }
  if (/负\s*[零一二两三四五六七八九十\d]|[-−]\s*\d/.test(text.replace(/\d{4}-\d\d-\d\d/g, '')))
    fail('件数和报酬必须为正数');
  // Consume the whole amount once, before individual quantities. Do not
  // treat a time such as 15点30分 as an additional reward.
  let amountEnd = 0;
  for (const m of text.matchAll(
    /(-?\d+(?:\.\d+)?|[零一二两三四五六七八九十]+)\s*(件|个|份|元|圆|块钱?|角|毛|分钱?)/g,
  )) {
    if (m.index < amountEnd) continue;
    const n = number(m[1]);
    if (/元|圆|块|分|角|毛/.test(m[2])) {
      if (
        m[2] === '分' &&
        (text[m.index + m[0].length] === '钟' || /[点:：]\s*$/.test(text.slice(0, m.index)))
      )
        continue;
      const scale = m[2].startsWith('分') ? 1 : /角|毛/.test(m[2]) ? 10 : 100;
      const tail = text.slice(m.index + m[0].length);
      const jiao = scale === 100 && /^\s*([0-9零一二两三四五六七八九])[角毛]/.exec(tail);
      const jiaoText = jiao ? jiao[0] : '';
      const fen = scale > 1 && /^\s*([0-9零一二两三四五六七八九])分钱?(?!钟)/.exec(tail.slice(jiaoText.length));
      const half = scale === 100 && tail.startsWith('半');
      const extra = half ? '半' : jiaoText + (fen ? fen[0] : '');
      if (extra && !Number.isInteger(n)) fail('请确认报酬单位');
      amountEnd = m.index + m[0].length + extra.length;
      let cents = n * scale + (half ? 50 : 0) + (jiao ? number(jiao[1]) * 10 : 0) + (fen ? number(fen[1]) : 0);
      const prefix = text.slice(0, m.index).split(/[,。;!?]/).pop();
      const delta = /(减掉|减少|减去|加上|增加|加|减)\s*$/.exec(prefix);
      if (/每件|每个|单价/.test(prefix) && !/总共|合计|总价/.test(prefix)) {
        conflicts.push('rewardFen');
        continue;
      }
      if (delta) {
        if (!previous?.rewardFen) {
          conflicts.push('rewardFen');
          continue;
        }
        cents = previous.rewardFen + (delta[1].startsWith('减') ? -cents : cents);
      }
      if (Math.abs(cents - Math.round(cents)) > 1e-6 || cents <= 0)
        fail('报酬须为正数，最多两位小数');
      add('rewardFen', Math.round(cents), m[0] + extra);
    } else add('packageCount', n, m[0]);
  }
  for (const m of text.matchAll(
    /(?:从|去|在|(?:取件点|取件站|取货点)(?:是|为|[:：])?)([\u4e00-\u9fa5A-Za-z0-9]{1,18}?)(?=取|拿|带|寄|[，。,\s]|$)/g,
  )) {
    if (
      (!m[0].startsWith('在') || /^[取拿带]/.test(text.slice(m.index + m[0].length))) &&
      !/下课|受伤/.test(m[1])
    )
      add('expressStation', m[1], m[0]);
  }
  for (const m of text.matchAll(
    /(?:送到|送至|送往|送来|带到|交接点(?:是|为|[:：])?|放到|在)([\u4e00-\u9fa5A-Za-z0-9]{1,18}?)(?=交接|见面|[，。,\s]|$)/g,
  )) {
    if (!/取|拿|下课|送达|受伤|[点:]|(?:件|个)快递/.test(m[1])) add('location', m[1], m[0]);
  }
  // A standalone station can supply a missing pickup point. With an existing
  // pickup point its role is ambiguous, so keep both locations and ask.
  for (const m of text.matchAll(
    /(?:^|[,，。\s])(菜鸟驿站|快递站)(?=[,，。\s]|$|[0-9一二两三四五六七八九十]+(?:件|个|点))/g,
  )) {
    if (previous?.expressStation && previous.expressStation !== m[1]) {
      conflicts.push('expressStation');
    } else {
      add('expressStation', m[1], m[1]);
    }
  }
  for (const m of text.matchAll(
    /(?:^|[，,\s])((?:博物馆|体育场|校医院|大学生活动中心|行政楼|图书馆|教学楼|体育馆|食堂|[东南西北]门)(?:门口|大厅|广场|[东西南北]门)?)(?=[，,。\s]|$)/g,
  )) {
    add(previous?.expressStation || set.expressStation ? 'location' : 'expressStation', m[1], m[1]);
  }
  for (const m of text.matchAll(
    /(今天|明天|后天|昨天|今晚|明晚)?(凌晨|早上|上午|中午|下午|晚上)?(\d{1,2}|[零一二两三四五六七八九十]+)(?:点(一刻|三刻|半|\d{1,2}分?)?|[:：](\d\d)分?)\s*(以前|之前|前|送达|送到|收到|下课)?/g,
  )) {
    if (
      m[6] === '下课' ||
      (!m[6] && !/最晚|截止|送达时间|时间改[为成到]?|改到|改为|改成/.test(text.slice(Math.max(0, m.index - 6), m.index)))
    )
      continue;
    let h = number(m[3]);
    const minute = ({ 一刻: 15, 半: 30, 三刻: 45 }[m[4]] ?? parseInt(m[4] || m[5] || '0', 10));
    if ((m[2] === '下午' || m[2] === '晚上' || m[1]?.endsWith('晚')) && h < 12) h += 12;
    if (m[2] === '凌晨' && h === 12) h = 0;
    if (m[2] === '中午' && h < 6) h += 12;
    if (h > 23 || minute > 59) fail('请检查截止时间');
    const priorDay = !m[1] && previous?.deadline && /改到|改为|改成|改至/.test(text.slice(0, m.index));
    const date = new Date((priorDay ? Date.parse(previous.deadline) : now) + 8 * 3600000);
    date.setUTCDate(date.getUTCDate() + ({ 明天: 1, 后天: 2, 昨天: -1, 明晚: 1 }[m[1]] || 0));
    date.setUTCHours(h - 8, minute, 0, 0);
    checkTime(date.toISOString(), now);
    add('deadline', date.toISOString(), m[0]);
  }
  if (/(?:点|:\d{2}).{0,5}(?:或者|还是|或).{0,8}(?:点|:\d{2})/.test(text)) {
    conflicts.push('deadline');
  }
  const revoke = {
    rewardFen: '报酬|金额|钱|费用',
    deadline: '截止时间|时间',
    location: '交接点',
    packageCount: '件数|数量',
    expressStation: '取件点|取件处|取货点|取件站',
  };
  for (const [k, label] of Object.entries(revoke)) {
    const match = text.match(
      new RegExp(
        '(?:' +
          label +
          ')(?:先)?(?:不定|撤回|撤销|清空|取消|待定)|(?:撤销|撤回|清空|取消|删除|删掉)(?:原先|之前|原来)?(?:填写|填|设置)?的?(?:' +
          label +
          ')',
      ),
    );
    if (match && !/(?:不|别|不要|不用|无需|请勿)\s*$/.test(text.slice(0, match.index))) {
      if (Object.hasOwn(set, k)) conflicts.push(k);
      clear.push(k);
      evidence[k] = match[0];
      quotes.add(match[0]);
    }
  }
  // Never let a complete prior draft hide an unresolved edit.
  const pending = [
    ['deadline', /(?:时间|截止|期限|送达|改到|改成|改为|改至).{0,5}(?:上午|下午|傍晚|晚上|中午|再定|待确认|改一下)|几点再定/],
    ['expressStation', /取件点|取货点|取件站/],
    ['location', /交接点|送达地点|送到/],
    ['rewardFen', /金额|报酬|酬金|跑腿费/],
    ['packageCount', /件数|数量/],
  ];
  const vague = /改一下|换一下|还没想好|再决定|另定|再定|不确定|待确认/;
  for (const clause of text.split(/[,。;!?]/)) {
    const ambiguousPlace = /^(?:把)?(?:地点|地址|位置)/.test(clause) && vague.test(clause);
    for (const [key, pattern] of pending) {
      if (!previous?.[key] || clear.includes(key)) continue;
      if (Object.hasOwn(set, key) && !vague.test(clause)) continue;
      if ((ambiguousPlace && ['expressStation', 'location'].includes(key)) ||
          (pattern.test(clause) && (key === 'deadline' || vague.test(clause)))) {
        conflicts.push(key);
      }
    }
  }
  return candidate.parse({ set, clear, evidence, conflicts: [...new Set(conflicts)] });
}

// Only selected public words and quantities leave the server. Unknown spans are masked.
const words = require('../../../shared/contracts/v1/model-public-words.json');
const tokens = /取件点|交接点|帮我|快递|包裹|代取|送到|送达|最晚|之前|下课|宿舍号|保密|别公开|改成|改为|删掉|删除|件数|数量|撤回|清空|报酬|金额|先不定|明天|今天|晚上|下午|上午|[\d零一二两三四五六七八九十.]+(?:件|个|元|块钱?|点半?)|[在从取拿到前钱，。？！, ]/;
function vocabulary(places) {
  if (!places.every(word => /^[一-鿿]+$/.test(word))) throw new Error('Invalid public word');
  return new RegExp(places.join('|') + '|' + tokens.source, 'g');
}
const legacy = vocabulary(words.base);
const expanded = vocabulary([...words.add, ...words.base]);
function safeText(text, version = words.version) {
  const allowed = version === words.version ? expanded : legacy;
  let out = '',
    end = 0;
  for (const m of text.matchAll(allowed)) {
    if (m.index > end) out += '…';
    out += m[0];
    end = m.index + m[0].length;
  }
  return out;
}

function ground(raw, input, local) {
  // Relative dates are interpreted only by the server's Shanghai clock.
  if (
    typeof raw?.set?.deadline === 'string' &&
    local.set.deadline &&
    raw.set.deadline === local.evidence.deadline &&
    input.includes(raw.set.deadline)
  ) {
    raw.set.deadline = local.set.deadline;
  }
  const model = candidate.parse(raw);
  for (const k of [...Object.keys(model.set), ...model.clear]) {
    const evidence = model.evidence[k];
    if (!evidence || !input.includes(evidence) || evidence.includes('…'))
      throw new Error('UNGROUNDED');
    if (model.clear.includes(k)) {
      if (!local.clear.includes(k) || Object.hasOwn(model.set, k)) throw new Error('UNGROUNDED');
    } else if (['location', 'expressStation'].includes(k)) {
      if (
        !evidence.includes(model.set[k]) ||
        !/(门|站|馆|大厅|操场|广场|楼|食堂|驿站)/.test(model.set[k]) ||
        /下课|快递$/.test(model.set[k])
      )
        throw new Error('UNGROUNDED');
    } else if (
      !local.evidence[k] ||
      !evidence.includes(local.evidence[k]) ||
      (k === 'deadline'
        ? Date.parse(model.set[k]) !== Date.parse(local.set[k])
        : model.set[k] !== local.set[k])
    ) {
      throw new Error('UNGROUNDED');
    }
  }
  return model;
}

// Only skip inference when every clause is accounted for. Unknown clauses still
// reach the provider; the full local patch and conflicts survive that path.
function coveredByRules(text, local, quotes) {
  // Explicit pickup and drop-off roles must be present in the original text.
  // Never infer roles from the order of two bare or masked locations.
  const { expressStation, location } = local.set;
  if (expressStation && location && expressStation !== location) {
    const clauses = text
      .split(/[,，。;；]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const pickup = (c) =>
      /^(?:从|在)(.+?)(?:取|拿|带)(?:[0-9零一二两三四五六七八九十]+(?:件|个|份))?(?:快递|包裹)$/.exec(
        c,
      )?.[1] === expressStation ||
      /^(?:取件站|取件点|取货点)[:：](.+)$/.exec(c)?.[1] === expressStation;
    const destination = (c) => /^(?:送到|送至|送往|送来|带到|交接点[:：])(.+)$/.exec(c)?.[1] === location;
    if (
      clauses.some(pickup) &&
      clauses.some(destination) &&
      clauses.every((c) => pickup(c) || destination(c) || quotes.has(c))
    )
      return true;
  }
  if (!local.clear.length && !local.conflicts.length) return false;
  return text.split(/[,，。;；]/).every((part) => {
    const clause = part.trim();
    if (!clause || quotes.has(clause)) return true;
    const amount = clause.replace(/^(?:给|改成|改为)/, '');
    if (quotes.has(amount) && /(?:件|个|份|元|块钱?)$/.test(amount)) return true;
    const station = clause.replace(/(?:取|拿|带)(?:快递|包裹)$/, '');
    return station !== clause && quotes.has(station) && station.startsWith('从');
  });
}

async function extract(body, old, now) {
  if (body.patch)
    return {
      patch: body.patch,
      mode: 'rule',
      conflicts: [],
      sources: Object.fromEntries(Object.keys(body.patch).map((k) => [k, 'user'])),
    };
  let text = body.text.normalize('NFKC');
  if (sensitive.test(text)) fail('请移除取件码、联系方式和具体门牌，只填写公开交接点');
  text = text.replace(/(送到|送至|放到|从|去)\s+(?=菜鸟驿站|快递站)/g, '$1');
  // Remove negated edit clauses before both rule matching and provider redaction.
  // Keep independent corrections after punctuation.
  text = text.replace(
    /(?:不要|不用|无需|请勿|别|不必|不)\s*(?:再|帮我|把[^,。;！？!?]{1,8}?)?\s*(?:撤销|撤回|取消|删除|删掉|清空|去掉|作废|修改|改成|改为|更换|改|增加|减少|加|减)[^,。;！？!?]*/g,
    ' ',
  );
  const previous = old?.snapshot.fields;
  const quotes = new Set();
  const unresolved = new Set();
  text = text.split(/([,。;!?])/).map(clause => {
    const held = unresolvedFields(clause.trim(), previous, now);
    for (const key of held) unresolved.add(key);
    return held.length ? '' : clause;
  }).join('');
  const local = rules(text, now, previous, quotes);
  const patch = { ...local.set };
  for (const k of local.clear) patch[k] = null;
  if (/不是代取|不要代取|不取快递|寄快递|取消代取|寄包裹/.test(text)) patch.subType = null;
  else if (/快递|包裹|代取/.test(text)) patch.subType = 'EXPRESS';
  if (/保密|别公开|不公开|隐藏/.test(text)) patch.hideDorm = true;
  const sources = Object.fromEntries(
    Object.keys(patch).map((k) => [k, local.clear.includes(k) ? 'user' : 'rule']),
  );
  const conflicts = new Set([...local.conflicts, ...unresolved]);
  let mode = 'rule',
    fallbackReason;
  const engine = process.env.MODEL_MODE;
  const useModel = engine === 'cloud' || engine === 'local';
  const preferred =
    useModel && (unresolved.size > 0 || local.conflicts.includes('expressStation') || coveredByRules(text, local, quotes));
  const metrics = require('./metrics').context.getStore();
  if (metrics) metrics.route = preferred ? 'rule_priority' : useModel ? engine : 'rule';
  let failureStage;
  if (useModel && !preferred) {
    const version = engine === 'local' ? process.env.LOCAL_PUBLIC_WORDS || words.baseVersion : words.version;
    const input = safeText(text, version);
    if (metrics) {
      metrics.publicWords = version === words.version ? words.version : words.baseVersion;
      metrics.masked = input !== text;
    }
    const fields = {};
    for (const k of keys) {
      const v = previous?.[k];
      const value = typeof v === 'string' && k !== 'deadline' ? safeText(v, version) : v;
      if (value != null && value !== '') fields[k] = value;
    }
    try {
      failureStage = 'provider';
      const raw = await propose(
        { text: input, fields, question: old?.snapshot.card.title || '' },
        engine,
      );
      failureStage = 'ground';
      const model = ground(raw, input, local);
      failureStage = null;
      for (const [k, v] of Object.entries(model.set)) {
        if (local.clear.includes(k)) continue;
        if (Object.hasOwn(patch, k)) {
          if (patch[k] === v && !conflicts.has(k)) {
            patch[k] = v;
            sources[k] = 'model';
          } else if (['expressStation', 'location'].includes(k) && patch[k] !== v) conflicts.add(k);
        } else if (old?.sources[k] === 'user' && previous[k] !== v) {
          conflicts.add(k);
        } else if (!Object.values(patch).includes(v)) {
          patch[k] = v;
          sources[k] = 'model';
        }
      }
      for (const k of model.conflicts) {
        // A lone quantity with its unit cannot contain two competing values.
        // Keep ambiguity checks for multi-clause requests and existing user edits.
        const singleValue = ['rewardFen', 'packageCount'].includes(k) &&
          local.evidence[k] === text.trim() && previous?.[k] == null;
        if (!singleValue && !local.clear.includes(k)) conflicts.add(k);
      }
      mode = engine;
    } catch (err) {
      if (metrics) metrics.failureStage = failureStage;
      fallbackReason =
        err.name === 'TimeoutError'
          ? 'TIMEOUT'
          : err.message === 'NO_KEY'
            ? 'NO_KEY'
            : /^HTTP_\d{3}$/.test(err.message)
              ? err.message
              : 'INVALID_OR_UNAVAILABLE';
    }
  }
  for (const k of conflicts) {
    delete patch[k];
    delete sources[k];
  }
  if (metrics) {
    metrics.conflictCount = conflicts.size;
    metrics.modelFields = Object.values(sources).filter(source => source === 'model').length;
  }
  return {
    patch,
    sources,
    mode,
    fallbackReason,
    conflicts: [...conflicts],
    route: preferred ? 'rule_priority' : useModel ? engine : 'rule',
    failureStage,
  };
}

module.exports = { extract, rules, safeText };
