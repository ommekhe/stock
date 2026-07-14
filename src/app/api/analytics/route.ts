import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { getUserAnalytics } from '@/lib/analytics';

export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const analytics = await getUserAnalytics(payload.userId);
    if (!analytics) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      analytics
    });
  } catch (error: any) {
    console.error('Fetch analytics error:', error);
    return NextResponse.json({ error: error.message || 'Server error compiling analytics' }, { status: 500 });
  }
}
