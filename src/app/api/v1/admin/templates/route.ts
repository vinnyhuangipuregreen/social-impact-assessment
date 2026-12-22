import { NextResponse } from 'next/server';

// 舊版問卷模板 API 已移除（v12）；此檔案可直接刪除
const gone = () => NextResponse.json({ ok: false, error: { code: 'GONE', message: '舊版問卷模板已移除' } }, { status: 410 });
export const GET = gone, POST = gone, PUT = gone, DELETE = gone;
