import { NextRequest, NextResponse } from 'next/server';
import { runSimulationCycle } from '@/lib/engine/MarketSimulationEngine';

export async function POST(req: NextRequest) {
  try {
    // Run simulation tick manually
    await runSimulationCycle(new Date());

    return NextResponse.json({
      success: true,
      message: 'Market simulation tick completed successfully'
    });
  } catch (error: any) {
    console.error('Market tick error:', error);
    return NextResponse.json({ error: error.message || 'Server error running market simulation tick' }, { status: 500 });
  }
}
