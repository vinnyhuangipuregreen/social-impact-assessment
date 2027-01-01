import { fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** 舊版 SROI 參數 API 已停用：改用「問卷參數設定」/api/v1/admin/sroi（版本化、含變更歷程） */
export async function GET() { return fail(410, 'GONE', '已改用 /api/v1/admin/sroi'); }
export async function PUT() { return fail(410, 'GONE', '已改用 /api/v1/admin/sroi'); }
