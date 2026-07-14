import { NextRequest } from 'next/server';
import { verifyToken, TokenPayload } from './jwt';

export function getAuthenticatedUser(req: NextRequest): TokenPayload | null {
  // Extract token from request cookie or Authorization header
  const cookieToken = req.cookies.get('token')?.value;
  if (cookieToken) {
    return verifyToken(cookieToken);
  }

  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    return verifyToken(token);
  }

  return null;
}
