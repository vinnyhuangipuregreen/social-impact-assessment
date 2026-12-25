/** 「重新綁定 LINE」通知文字：後台推播排程與分會籌備專區共用，可直接貼到 LINE 或簡訊轉給參加者 */
export function rebindNoticeText(o: { eventName: string; url: string; opensOn?: string | null }): string {
  const when = o.opensOn ? `（問卷將於 ${o.opensOn.replace(/-/g, '/')} 開放，屆時再開啟連結）` : '';
  return [
    '您好：',
    `感謝您參加「${o.eventName}」。為了讓您準時收到後續問卷提醒，請重新綁定 LINE：`,
    '',
    `1. 開啟問卷連結${when}：`,
    o.url,
    '2. 輸入您報名時的手機號碼',
    '3. 尚未填寫的話請先完成問卷；在最後的完成頁按「綁定 LINE 接收追蹤提醒」',
    '4. 在開啟的 LINE 官方帳號聊天室按「傳送」，送出綁定訊息即完成',
    '',
    '完成綁定後，系統會自動補發先前未收到的問卷通知。謝謝您！',
  ].join('\n');
}
