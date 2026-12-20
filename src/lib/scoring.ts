import type { Answers, Question, Role, Stage, TemplateSchema } from './types';

/** 取得某階段、某身分應填寫的完整題組（共同題 + 身分差異題） */
export function questionsFor(schema: TemplateSchema, stage: Stage, role: Role): Question[] {
  const s = schema.stages[stage];
  if (!s) return [];
  return [...(s.common ?? []), ...(role === 'cadre' ? s.cadre ?? [] : s.general ?? [])];
}

/** 由作答計算各向度平均分數（僅計入 scale 且有 dimension 的題目） */
export function computeDimScores(schema: TemplateSchema, stage: Stage, role: Role, answers: Answers): Record<string, number> {
  const sums: Record<string, { t: number; n: number }> = {};
  for (const q of questionsFor(schema, stage, role)) {
    if (q.type !== 'scale' || !q.dimension) continue;
    const v = Number(answers[q.id]);
    if (!Number.isFinite(v) || v < 1 || v > 5) continue;
    (sums[q.dimension] ??= { t: 0, n: 0 });
    sums[q.dimension].t += v;
    sums[q.dimension].n += 1;
  }
  const out: Record<string, number> = {};
  for (const [k, { t, n }] of Object.entries(sums)) out[k] = Math.round((t / n) * 100) / 100;
  return out;
}

/** 驗證作答，回傳錯誤訊息（題目 id → 訊息） */
export function validateAnswers(questions: Question[], answers: Answers): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const q of questions) {
    const v = answers[q.id];
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
    if (empty) {
      if (q.required) errors[q.id] = '此題為必填';
      continue;
    }
    switch (q.type) {
      case 'scale': {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 5) errors[q.id] = '請選擇 1–5 分';
        break;
      }
      case 'number': {
        const n = Number(v);
        if (!Number.isFinite(n)) errors[q.id] = '請輸入數字';
        else if (q.min !== undefined && n < q.min) errors[q.id] = `不可小於 ${q.min}`;
        else if (q.max !== undefined && n > q.max) errors[q.id] = `不可大於 ${q.max}`;
        break;
      }
      case 'single':
        if (typeof v !== 'string' || !(q.options ?? []).includes(v)) errors[q.id] = '請從選項中選擇';
        break;
      case 'multi':
        if (!Array.isArray(v) || v.some((x) => !(q.options ?? []).includes(String(x)))) errors[q.id] = '選項不正確';
        break;
      case 'text':
        if (String(v).length > 1000) errors[q.id] = '內容請在 1000 字以內';
        break;
    }
  }
  return errors;
}
