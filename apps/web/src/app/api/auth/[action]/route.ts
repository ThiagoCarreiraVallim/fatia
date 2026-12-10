import { NextResponse, type NextRequest } from 'next/server';

export function resetRateLimitsForTests() {}

export async function POST(_req: NextRequest, _ctx: { params: Promise<{ action: string }> }) {
  return NextResponse.json({ error: 'todo' }, { status: 501 });
}
