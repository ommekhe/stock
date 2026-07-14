import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { getProgressionData } from '@/lib/xpEngine';

/**
 * GET /api/progression
 * Returns the full progression state for the authenticated user.
 */
export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const data = await getProgressionData(payload.userId);

    return NextResponse.json({ progression: data });
  } catch (error: any) {
    console.error('Progression GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch progression data' }, { status: 500 });
  }
}
