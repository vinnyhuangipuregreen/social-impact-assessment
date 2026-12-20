import type { NotifyMessage } from './index';

/** LINE Flex Message（同時供推播與後台預覽使用） */
export function buildFlexMessage(msg: NotifyMessage) {
  return {
    type: 'flex',
    altText: msg.title,
    contents: {
      type: 'bubble',
      size: 'kilo',
      header: {
        type: 'box', layout: 'vertical', backgroundColor: '#0B5D27', paddingAll: '16px',
        contents: [
          { type: 'text', text: 'SIA 社會影響力評估', color: '#C9A23F', size: 'xs', weight: 'bold' },
          { type: 'text', text: msg.stageLabel, color: '#FFFFFF', size: 'lg', weight: 'bold', margin: 'sm' },
        ],
      },
      body: {
        type: 'box', layout: 'vertical', spacing: 'md', paddingAll: '16px',
        contents: [
          { type: 'text', text: msg.eventName, weight: 'bold', size: 'md', color: '#1E2923', wrap: true },
          { type: 'text', text: msg.body, size: 'sm', color: '#4A5750', wrap: true },
        ],
      },
      footer: {
        type: 'box', layout: 'vertical', paddingAll: '12px',
        contents: [{ type: 'button', style: 'primary', color: '#65B307', action: { type: 'uri', label: '立即填寫（約 3 分鐘）', uri: msg.url } }],
      },
    },
  };
}
