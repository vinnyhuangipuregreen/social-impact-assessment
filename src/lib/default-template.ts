import type { Question, TemplateSchema, SroiParams } from './types';

export const DIMENSIONS = [
  { key: 'health', label: '身心健康' },
  { key: 'social', label: '社會連結' },
  { key: 'environment', label: '環境意識' },
  { key: 'civic', label: '公民參與' },
  { key: 'wellbeing', label: '生活滿意度' },
];

const dimQ = (stage: string, prefix: string): Question[] => [
  { id: `${stage}_health`, type: 'scale', dimension: 'health', required: true, label: `${prefix}我覺得自己的身體與心情狀態良好` },
  { id: `${stage}_social`, type: 'scale', dimension: 'social', required: true, label: `${prefix}我有可以分享心事、互相幫忙的朋友或鄰居` },
  { id: `${stage}_environment`, type: 'scale', dimension: 'environment', required: true, label: `${prefix}我在日常生活中會主動減塑、節能或做好垃圾分類` },
  { id: `${stage}_civic`, type: 'scale', dimension: 'civic', required: true, label: `${prefix}我願意投入時間參與社區或公益服務` },
  { id: `${stage}_wellbeing`, type: 'scale', dimension: 'wellbeing', required: true, label: `${prefix}整體而言，我對目前的生活感到滿意` },
];

export const DEFAULT_TEMPLATE_SCHEMA: TemplateSchema = {
  dimensions: DIMENSIONS,
  stages: {
    T0: {
      common: [
        { id: 't0_source', type: 'single', required: true, label: '請問您從哪裡得知這次活動？', options: ['分會通知', '親友介紹', 'LINE 群組', '社群媒體', '其他'] },
        { id: 't0_first', type: 'single', required: true, label: '這是您第一次參加公益活動嗎？', options: ['是，第一次', '不是，曾參加過'] },
        ...dimQ('t0', '最近一個月，'),
        { id: 't0_expect', type: 'text', label: '您對這次活動有什麼期待？（選填）' },
      ],
      general: [
        { id: 't0_age', type: 'single', required: true, label: '您的年齡層', options: ['18 歲以下', '19–34 歲', '35–49 歲', '50–64 歲', '65 歲以上'] },
      ],
      cadre: [
        { id: 't0_cadre_years', type: 'number', required: true, label: '您擔任幹部的年資', min: 0, max: 60, unit: '年' },
        { id: 't0_cadre_role', type: 'single', required: true, label: '您在本次活動中的職務', options: ['總召／會長', '組長', '執行幹部', '其他'] },
        { id: 't0_lead', type: 'scale', dimension: 'civic', required: true, label: '我有信心帶領團隊完成公益任務' },
      ],
    },
    T1: {
      common: [
        { id: 't1_satisfaction', type: 'scale', required: true, label: '整體而言，您對今天的活動滿意嗎？' },
        ...dimQ('t1', '參加今天的活動後，'),
        { id: 't1_gain', type: 'multi', label: '今天的活動帶給您哪些收穫？（可複選）', options: ['認識新朋友', '學到新知識', '身心放鬆', '覺得自己有貢獻', '想帶家人一起參加'] },
        { id: 't1_recommend', type: 'single', required: true, label: '您會推薦親友參加下一次活動嗎？', options: ['一定會', '可能會', '不確定', '不會'] },
        { id: 't1_feedback', type: 'text', label: '想對主辦單位說的話（選填）' },
      ],
      general: [
        { id: 't1_hours', type: 'number', label: '您今天參與活動約幾小時？', min: 0, max: 24, unit: '小時' },
      ],
      cadre: [
        { id: 't1_flow', type: 'scale', required: true, label: '本次活動分工與流程順暢' },
        { id: 't1_volunteers', type: 'number', required: true, label: '您今天帶領的志工人數', min: 0, max: 500, unit: '人' },
        { id: 't1_issue', type: 'text', label: '執行時遇到的困難與改善建議（選填）' },
      ],
    },
    T2: {
      common: [
        ...dimQ('t2', '活動後這三個月，'),
        { id: 't2_action', type: 'multi', label: '過去三個月，您做了哪些改變？（可複選）', options: ['自備餐具水杯', '固定運動', '參加其他志工服務', '和鄰居互動變多', '帶家人參與公益', '目前沒有特別改變'] },
        { id: 't2_vol_hours', type: 'number', label: '過去三個月，您的志工服務時數約為？', min: 0, max: 1000, unit: '小時' },
      ],
      general: [
        { id: 't2_share', type: 'single', label: '您曾向他人分享活動中學到的事嗎？', options: ['經常', '偶爾', '沒有'] },
      ],
      cadre: [
        { id: 't2_recruit', type: 'number', label: '這三個月您新招募的志工人數', min: 0, max: 500, unit: '人' },
        { id: 't2_lead', type: 'scale', dimension: 'civic', required: true, label: '我有信心帶領團隊完成公益任務' },
      ],
    },
    T3: {
      common: [
        ...dimQ('t3', '活動後這半年，'),
        { id: 't3_habit', type: 'single', required: true, label: '活動中養成的好習慣，您目前維持得如何？', options: ['持續維持', '部分維持', '已經中斷', '原本就有此習慣'] },
        { id: 't3_vol_hours', type: 'number', label: '過去三個月，您的志工服務時數約為？', min: 0, max: 1000, unit: '小時' },
        { id: 't3_story', type: 'text', label: '這半年來，有沒有因為這次活動而發生的改變故事？（選填）' },
      ],
      general: [
        { id: 't3_next', type: 'multi', label: '您未來還想參加哪類活動？（可複選）', options: ['公益路跑', '環保講座', '社區關懷', '淨灘淨山', '樂齡學習'] },
      ],
      cadre: [
        { id: 't3_lead', type: 'scale', dimension: 'civic', required: true, label: '我有信心帶領團隊完成公益任務' },
        { id: 't3_recruit', type: 'number', label: '這半年您累計新招募的志工人數', min: 0, max: 1000, unit: '人' },
      ],
    },
  },
};

export const DEFAULT_SROI_PARAMS: SroiParams = {
  dimensions: [
    { key: 'health', label: '身心健康', weight: 1, proxy: 6000 },
    { key: 'social', label: '社會連結', weight: 1, proxy: 4800 },
    { key: 'environment', label: '環境意識', weight: 0.8, proxy: 3600 },
    { key: 'civic', label: '公民參與', weight: 1.2, proxy: 5200 },
    { key: 'wellbeing', label: '生活滿意度', weight: 1, proxy: 4000 },
  ],
  deadweight: 25,
  displacement: 10,
  attribution: 20,
  dropoff: 30,
  durationYears: 1,
  improveThreshold: 0.5,
  defaultCostPerPerson: 800,
  note: '參數為示範值，正式公式待執行長確認後於此調整。',
};
