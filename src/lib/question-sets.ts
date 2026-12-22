import type { Question, Role, Stage } from './types';
import type { EventTypeKey } from './event-types';

/**
 * 24 份預設問卷模板：活動類型 3 × 問卷週期 4 × 身分角色 2
 * 每份都包含「五大影響力向度」量表題（題目代碼固定），確保 T0→T3 與 SROI 可前後比較
 */

const PREFIX: Record<Stage, string> = { T0: '最近一個月，', T1: '參加這次活動後，', T2: '活動後這三個月，', T3: '活動後這半年，' };

function dims(stage: Stage, type: EventTypeKey): Question[] {
  const s = stage.toLowerCase();
  const p = PREFIX[stage];
  const env: Record<EventTypeKey, string> = {
    vegrun: '我會選擇蔬食或減少肉食，為地球減碳',
    earthday: '我在日常生活中會主動減塑、節能或愛護山林',
    greenfood: '我外食時會優先選擇蔬食或環保友善的餐廳',
  };
  const health: Record<EventTypeKey, string> = {
    vegrun: '我有規律運動，覺得自己的身體與心情狀態良好',
    earthday: '我常親近大自然，覺得自己的身體與心情狀態良好',
    greenfood: '我的飲食均衡清淡，覺得自己的身體與心情狀態良好',
  };
  return [
    { id: `${s}_health`, type: 'scale', dimension: 'health', required: true, label: `${p}${health[type]}` },
    { id: `${s}_social`, type: 'scale', dimension: 'social', required: true, label: `${p}我有可以分享心事、互相幫忙的朋友或鄰居` },
    { id: `${s}_environment`, type: 'scale', dimension: 'environment', required: true, label: `${p}${env[type]}` },
    { id: `${s}_civic`, type: 'scale', dimension: 'civic', required: true, label: `${p}我願意投入時間參與社區或公益服務` },
    { id: `${s}_wellbeing`, type: 'scale', dimension: 'wellbeing', required: true, label: `${p}整體而言，我對目前的生活感到滿意` },
  ];
}

const SOURCE = ['佛光山／分會通知', '親友介紹', 'LINE 群組', '社群媒體', '其他'];

/** 各活動類型、各週期的專屬題 */
function typeQuestions(type: EventTypeKey, stage: Stage): Question[] {
  const s = stage.toLowerCase();
  const q: Record<EventTypeKey, Record<Stage, Question[]>> = {
    vegrun: {
      T0: [
        { id: `${s}_run_freq`, type: 'single', required: true, label: '您目前跑步或運動的頻率', options: ['幾乎不運動', '每月 1–3 次', '每週 1–2 次', '每週 3 次以上'] },
        { id: `${s}_veg_days`, type: 'number', required: true, label: '過去一週，您吃全素或蔬食的天數', min: 0, max: 7, unit: '天' },
        { id: `${s}_goal`, type: 'single', required: true, label: '這次報名的組別', options: ['3K 健走', '5K 樂跑', '10K 挑戰', '親子組'] },
      ],
      T1: [
        { id: `${s}_satisfaction`, type: 'scale', required: true, label: '整體而言，您對這次 VEGRUN 復蔬公益路跑滿意嗎？' },
        { id: `${s}_finish`, type: 'single', required: true, label: '您今天完成的組別', options: ['3K 健走', '5K 樂跑', '10K 挑戰', '親子組', '未完賽'] },
        { id: `${s}_veg_station`, type: 'scale', required: true, label: '補給站與完賽後的蔬食餐點讓我對蔬食有更好的印象' },
        { id: `${s}_gain`, type: 'multi', label: '這次路跑帶給您哪些收穫？（可複選）', options: ['完成運動目標', '認識蔬食好處', '認識新朋友', '為公益盡一份力', '想帶家人一起參加'] },
        { id: `${s}_recommend`, type: 'single', required: true, label: '您會推薦親友參加下一屆 VEGRUN 嗎？', options: ['一定會', '可能會', '不確定', '不會'] },
      ],
      T2: [
        { id: `${s}_run_freq`, type: 'single', required: true, label: '過去三個月，您跑步或運動的頻率', options: ['幾乎不運動', '每月 1–3 次', '每週 1–2 次', '每週 3 次以上'] },
        { id: `${s}_veg_days`, type: 'number', required: true, label: '最近一週，您吃全素或蔬食的天數', min: 0, max: 7, unit: '天' },
        { id: `${s}_change`, type: 'multi', label: '活動後您做了哪些改變？（可複選）', options: ['固定運動', '增加蔬食餐次', '邀親友一起吃素', '參加其他公益活動', '目前沒有特別改變'] },
      ],
      T3: [
        { id: `${s}_run_freq`, type: 'single', required: true, label: '最近半年，您跑步或運動的頻率', options: ['幾乎不運動', '每月 1–3 次', '每週 1–2 次', '每週 3 次以上'] },
        { id: `${s}_veg_days`, type: 'number', required: true, label: '最近一週，您吃全素或蔬食的天數', min: 0, max: 7, unit: '天' },
        { id: `${s}_habit`, type: 'single', required: true, label: '運動與蔬食是否已成為您的生活習慣？', options: ['已成為固定習慣', '大部分時候有做到', '偶爾', '還沒有'] },
        { id: `${s}_next`, type: 'single', required: true, label: '您會報名下一屆 VEGRUN 復蔬公益路跑嗎？', options: ['一定會', '可能會', '不確定', '不會'] },
      ],
    },
    earthday: {
      T0: [
        { id: `${s}_nature_freq`, type: 'single', required: true, label: '您平常到戶外親近自然（登山、公園、森林）的頻率', options: ['很少', '每月 1–2 次', '每週 1 次', '每週 2 次以上'] },
        { id: `${s}_eco_actions`, type: 'multi', required: true, label: '您目前已經在做的環保行動（可複選）', options: ['自備餐具水杯', '垃圾分類', '節約用電用水', '少買一次性用品', '參加淨山淨灘', '還沒有'] },
        { id: `${s}_tree_know`, type: 'scale', required: true, label: '我了解森林對減緩氣候變遷的重要性' },
      ],
      T1: [
        { id: `${s}_satisfaction`, type: 'scale', required: true, label: '整體而言，您對這次「世界地球日 × 森林覺醒」活動滿意嗎？' },
        { id: `${s}_learned`, type: 'scale', required: true, label: '這次活動讓我更了解森林保育與減碳行動' },
        { id: `${s}_trees`, type: 'number', label: '您今天親手種下或認養的樹苗數量', min: 0, max: 100, unit: '棵' },
        { id: `${s}_pledge`, type: 'multi', label: '您願意承諾的地球行動（可複選）', options: ['減少一次性塑膠', '多搭大眾運輸', '每週一日蔬食', '參加淨山淨灘', '分享活動給親友'] },
        { id: `${s}_recommend`, type: 'single', required: true, label: '您會推薦親友參加下一次地球日活動嗎？', options: ['一定會', '可能會', '不確定', '不會'] },
      ],
      T2: [
        { id: `${s}_pledge_done`, type: 'single', required: true, label: '活動中承諾的地球行動，您做到多少？', options: ['全部做到', '大部分做到', '做到一些', '還沒開始'] },
        { id: `${s}_eco_actions`, type: 'multi', label: '過去三個月，您做了哪些環保行動？（可複選）', options: ['自備餐具水杯', '垃圾分類', '節約用電用水', '少買一次性用品', '參加淨山淨灘', '目前沒有特別改變'] },
        { id: `${s}_nature_freq`, type: 'single', required: true, label: '過去三個月，您親近自然的頻率', options: ['很少', '每月 1–2 次', '每週 1 次', '每週 2 次以上'] },
      ],
      T3: [
        { id: `${s}_habit`, type: 'single', required: true, label: '環保行動是否已成為您的生活習慣？', options: ['已成為固定習慣', '大部分時候有做到', '偶爾', '還沒有'] },
        { id: `${s}_influence`, type: 'number', label: '半年來，您影響了幾位親友一起做環保行動？', min: 0, max: 500, unit: '人' },
        { id: `${s}_next`, type: 'single', required: true, label: '您會參加明年的世界地球日活動嗎？', options: ['一定會', '可能會', '不確定', '不會'] },
      ],
    },
    greenfood: {
      T0: [
        { id: `${s}_veg_meals`, type: 'number', required: true, label: '過去一週，您吃蔬食的餐數（含早午晚餐）', min: 0, max: 21, unit: '餐' },
        { id: `${s}_dine_out`, type: 'single', required: true, label: '您外食的頻率', options: ['幾乎不外食', '每週 1–3 次', '每週 4–7 次', '幾乎每餐外食'] },
        { id: `${s}_veg_know`, type: 'scale', required: true, label: '我了解蔬食對健康與減碳的好處' },
      ],
      T1: [
        { id: `${s}_satisfaction`, type: 'scale', required: true, label: '整體而言，您對這次「綠・蔬食評鑑指南」活動滿意嗎？' },
        { id: `${s}_shops`, type: 'number', label: '您這次參與評鑑或品嚐的蔬食店家數', min: 0, max: 100, unit: '家' },
        { id: `${s}_taste`, type: 'scale', required: true, label: '這次品嚐的蔬食讓我覺得美味又容易接受' },
        { id: `${s}_criteria`, type: 'multi', label: '您最重視的綠色餐廳條件（可複選）', options: ['食材在地當季', '減少一次性餐具', '蔬食選擇多元', '營養均衡', '價格合理', '環境整潔'] },
        { id: `${s}_recommend`, type: 'single', required: true, label: '您會把評鑑指南推薦給親友嗎？', options: ['一定會', '可能會', '不確定', '不會'] },
      ],
      T2: [
        { id: `${s}_veg_meals`, type: 'number', required: true, label: '最近一週，您吃蔬食的餐數', min: 0, max: 21, unit: '餐' },
        { id: `${s}_guide_use`, type: 'single', required: true, label: '過去三個月，您有參考評鑑指南選擇餐廳嗎？', options: ['經常', '偶爾', '很少', '沒有'] },
        { id: `${s}_change`, type: 'multi', label: '活動後您做了哪些改變？（可複選）', options: ['增加蔬食餐次', '自備餐具', '選擇綠色餐廳', '在家自煮蔬食', '目前沒有特別改變'] },
      ],
      T3: [
        { id: `${s}_veg_meals`, type: 'number', required: true, label: '最近一週，您吃蔬食的餐數', min: 0, max: 21, unit: '餐' },
        { id: `${s}_habit`, type: 'single', required: true, label: '蔬食是否已成為您的飲食習慣？', options: ['已成為固定習慣', '大部分時候有做到', '偶爾', '還沒有'] },
        { id: `${s}_shared`, type: 'number', label: '半年來，您推薦了幾家綠色蔬食餐廳給親友？', min: 0, max: 100, unit: '家' },
      ],
    },
  };
  return q[type][stage];
}

/** 身分角色專屬題 */
function roleQuestions(type: EventTypeKey, stage: Stage, role: Role): Question[] {
  const s = stage.toLowerCase();
  if (role === 'general') {
    const g: Record<Stage, Question[]> = {
      T0: [
        { id: `${s}_age`, type: 'single', required: true, label: '您的年齡層', options: ['18 歲以下', '19–34 歲', '35–49 歲', '50–64 歲', '65 歲以上'] },
        { id: `${s}_source`, type: 'single', required: true, label: '請問您從哪裡得知這次活動？', options: SOURCE },
        { id: `${s}_first`, type: 'single', required: true, label: '這是您第一次參加佛光山的公益活動嗎？', options: ['是，第一次', '不是，曾參加過'] },
        { id: `${s}_expect`, type: 'text', label: '您對這次活動有什麼期待？（選填）' },
      ],
      T1: [
        { id: `${s}_hours`, type: 'number', label: '您今天參與活動約幾小時？', min: 0, max: 24, unit: '小時' },
        { id: `${s}_feedback`, type: 'text', label: '想對主辦單位說的話（選填）' },
      ],
      T2: [
        { id: `${s}_vol_hours`, type: 'number', label: '過去三個月，您的志工服務時數約為？', min: 0, max: 1000, unit: '小時' },
        { id: `${s}_story`, type: 'text', label: '分享一件活動後您生活中的小改變（選填）' },
      ],
      T3: [
        { id: `${s}_vol_hours`, type: 'number', label: '過去半年，您的志工服務時數約為？', min: 0, max: 2000, unit: '小時' },
        { id: `${s}_join`, type: 'single', label: '您有興趣加入佛光山志工或幹部行列嗎？', options: ['已經加入', '有興趣，想了解', '暫時沒有'] },
        { id: `${s}_story`, type: 'text', label: '這半年來最大的改變是什麼？（選填）' },
      ],
    };
    return g[stage];
  }
  const roleLabel: Record<EventTypeKey, string> = { vegrun: '路跑', earthday: '植樹與環境教育', greenfood: '評鑑與店家訪查' };
  const c: Record<Stage, Question[]> = {
    T0: [
      { id: `${s}_cadre_years`, type: 'number', required: true, label: '您擔任佛光山幹部的年資', min: 0, max: 60, unit: '年' },
      { id: `${s}_cadre_role`, type: 'single', required: true, label: '您在本次活動中的職務', options: ['總召／會長', '組長', '執行幹部', '志工帶隊', '其他'] },
      { id: `${s}_lead`, type: 'scale', dimension: 'civic', required: true, label: `我有信心帶領團隊完成這次${roleLabel[type]}任務` },
      { id: `${s}_prep`, type: 'scale', required: true, label: '活動前的籌備、分工與訓練已足夠' },
    ],
    T1: [
      { id: `${s}_flow`, type: 'scale', required: true, label: '本次活動分工與流程順暢' },
      { id: `${s}_volunteers`, type: 'number', required: true, label: '您今天帶領的志工人數', min: 0, max: 500, unit: '人' },
      { id: `${s}_service_hours`, type: 'number', required: true, label: '您今天投入的服務時數', min: 0, max: 24, unit: '小時' },
      { id: `${s}_issue`, type: 'text', label: '執行時遇到的困難與改善建議（選填）' },
    ],
    T2: [
      { id: `${s}_followup`, type: 'number', label: '過去三個月，您持續關心或聯繫的參加者人數', min: 0, max: 1000, unit: '人' },
      { id: `${s}_team`, type: 'scale', required: true, label: '活動後團隊的凝聚力與參與度有所提升' },
      { id: `${s}_next_plan`, type: 'text', label: '對下一次活動的規劃建議（選填）' },
    ],
    T3: [
      { id: `${s}_new_members`, type: 'number', label: '半年來，因這次活動加入志工或幹部的人數', min: 0, max: 1000, unit: '人' },
      { id: `${s}_lead`, type: 'scale', dimension: 'civic', required: true, label: '這次經驗提升了我帶領公益活動的能力' },
      { id: `${s}_sustain`, type: 'text', label: '如何讓這個活動的影響持續擴大？（選填）' },
    ],
  };
  return c[stage];
}

export function defaultQuestions(type: EventTypeKey, stage: Stage, role: Role): Question[] {
  return [...typeQuestions(type, stage), ...dims(stage, type), ...roleQuestions(type, stage, role)];
}
