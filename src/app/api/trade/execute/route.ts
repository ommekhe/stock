import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { placeOrder, matchOrderBook } from '@/lib/orderEngine';

export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { assetId, type, quantity, orderMethod, price, stopPrice } = await req.json();

    if (!assetId || !type || !quantity || quantity <= 0 || !orderMethod) {
      return NextResponse.json({ error: 'Invalid input parameters' }, { status: 400 });
    }

    if (type !== 'BUY' && type !== 'SELL') {
      return NextResponse.json({ error: 'Invalid trade type. Must be BUY or SELL' }, { status: 400 });
    }

    const validMethods = ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'];
    if (!validMethods.includes(orderMethod)) {
      return NextResponse.json({ error: 'Invalid order method' }, { status: 400 });
    }

    // Place the order
    const order = await placeOrder(
      payload.userId,
      assetId,
      type,
      orderMethod,
      quantity,
      price ? parseFloat(price) : undefined,
      stopPrice ? parseFloat(stopPrice) : undefined
    );

    // Match immediately if Limit or Market
    if (orderMethod === 'LIMIT' || orderMethod === 'MARKET') {
      await matchOrderBook(assetId);
    }

    return NextResponse.json({
      success: true,
      message: `Order of type ${orderMethod} submitted successfully`,
      order
    });
  } catch (error: any) {
    console.error('Order submission error:', error);
    return NextResponse.json({ error: error.message || 'Server error executing trade' }, { status: 400 });
  }
}
