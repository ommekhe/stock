import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;

    // Fetch friends
    const friends = await prisma.friend.findMany({
      where: { userId },
      include: {
        friend: {
          include: {
            profile: true,
            clubMemberships: {
              include: {
                club: true
              }
            }
          }
        }
      }
    });

    // Fetch pending requests received
    const pendingReceived = await prisma.friendRequest.findMany({
      where: { receiverId: userId, status: 'PENDING' },
      include: {
        sender: {
          include: { profile: true }
        }
      }
    });

    // Fetch pending requests sent
    const pendingSent = await prisma.friendRequest.findMany({
      where: { senderId: userId, status: 'PENDING' },
      include: {
        receiver: {
          include: { profile: true }
        }
      }
    });

    // Fetch blocked list
    const blockedList = await prisma.blockedUser.findMany({
      where: { userId },
      include: {
        blocked: {
          include: { profile: true }
        }
      }
    });

    // Map online status (active in last 15 mins)
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
    const friendsList = friends.map(f => {
      const fr = f.friend;
      const isOnline = fr.profile?.lastActiveDate
        ? new Date(fr.profile.lastActiveDate) >= fifteenMinsAgo
        : false;
      const guild = fr.clubMemberships[0]?.club || null;
      return {
        id: fr.id,
        username: fr.profile?.username || 'Unknown',
        avatar: fr.profile?.avatar || '/avatars/default.png',
        level: fr.profile?.level || 1,
        rank: fr.profile?.rank || 'Bronze V',
        isPremium: fr.profile?.isPremium || false,
        isOnline,
        lastActive: fr.profile?.lastActiveDate,
        guild
      };
    });

    return NextResponse.json({
      success: true,
      friends: friendsList,
      pendingReceived: pendingReceived.map(r => ({
        requestId: r.id,
        userId: r.sender.id,
        username: r.sender.profile?.username,
        avatar: r.sender.profile?.avatar,
        level: r.sender.profile?.level
      })),
      pendingSent: pendingSent.map(r => ({
        requestId: r.id,
        userId: r.receiver.id,
        username: r.receiver.profile?.username,
        avatar: r.receiver.profile?.avatar,
        level: r.receiver.profile?.level
      })),
      blocked: blockedList.map(b => ({
        userId: b.blocked.id,
        username: b.blocked.profile?.username
      }))
    });
  } catch (error: any) {
    console.error('Fetch friends error:', error);
    return NextResponse.json({ error: 'Server error retrieving friends' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;
    const body = await req.json();
    const { action, targetUserId, requestId } = body;

    const userProfile = await prisma.userProfile.findUnique({ where: { userId } });
    if (!userProfile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    // Friend Limit math: base 10 + 5 per level. Double if premium.
    const friendLimit = (userProfile.level * 5 + 10) * (userProfile.isPremium ? 2 : 1);

    if (action === 'SEND_REQUEST') {
      if (!targetUserId) {
        return NextResponse.json({ error: 'Target User ID is required' }, { status: 400 });
      }

      // Check current friend count
      const currentFriendCount = await prisma.friend.count({ where: { userId } });
      if (currentFriendCount >= friendLimit) {
        return NextResponse.json({ error: `Friend list is full (Limit: ${friendLimit}). Level up to increase capacity.` }, { status: 400 });
      }

      // Check if blocked by target, or target is blocked
      const isBlocked = await prisma.blockedUser.findFirst({
        where: {
          OR: [
            { userId, blockedId: targetUserId },
            { userId: targetUserId, blockedId: userId }
          ]
        }
      });
      if (isBlocked) {
        return NextResponse.json({ error: 'Cannot send friend request to blocked users.' }, { status: 400 });
      }

      // Check if already friends
      const alreadyFriend = await prisma.friend.findUnique({
        where: {
          userId_friendId: { userId, friendId: targetUserId }
        }
      });
      if (alreadyFriend) {
        return NextResponse.json({ error: 'You are already friends with this user.' }, { status: 400 });
      }

      const existingReq = await prisma.friendRequest.findFirst({
        where: {
          OR: [
            { senderId: userId, receiverId: targetUserId },
            { senderId: targetUserId, receiverId: userId }
          ]
        }
      });

      if (existingReq) {
        if (existingReq.status === 'PENDING') {
          return NextResponse.json({ error: 'A pending request already exists between you.' }, { status: 400 });
        }
        // update status to pending
        await prisma.friendRequest.update({
          where: { id: existingReq.id },
          data: { status: 'PENDING' }
        });
      } else {
        await prisma.friendRequest.create({
          data: {
            senderId: userId,
            receiverId: targetUserId,
            status: 'PENDING'
          }
        });
      }

      // Send notification
      await prisma.notification.create({
        data: {
          userId: targetUserId,
          type: 'SOCIAL_ALERT',
          title: 'Friend Request',
          message: `${userProfile.username} sent you a friend request.`,
          linkUrl: '/dashboard?tab=community'
        }
      });

      return NextResponse.json({ success: true, message: 'Request sent successfully.' });
    }

    if (action === 'ACCEPT_REQUEST') {
      if (!requestId) {
        return NextResponse.json({ error: 'Request ID is required' }, { status: 400 });
      }

      const request = await prisma.friendRequest.findUnique({
        where: { id: requestId }
      });

      if (!request || request.receiverId !== userId) {
        return NextResponse.json({ error: 'Request not found.' }, { status: 404 });
      }

      // Verify limits
      const friendCount = await prisma.friend.count({ where: { userId } });
      if (friendCount >= friendLimit) {
        return NextResponse.json({ error: `Your friend list is full (Limit: ${friendLimit}).` }, { status: 400 });
      }

      const senderLimit = await prisma.userProfile.findUnique({ where: { userId: request.senderId } });
      const senderFriendsCount = await prisma.friend.count({ where: { userId: request.senderId } });
      const senderMax = ((senderLimit?.level || 1) * 5 + 10) * (senderLimit?.isPremium ? 2 : 1);
      if (senderFriendsCount >= senderMax) {
        return NextResponse.json({ error: 'The sender\'s friend list is full.' }, { status: 400 });
      }

      await prisma.$transaction([
        prisma.friendRequest.update({
          where: { id: requestId },
          data: { status: 'ACCEPTED' }
        }),
        prisma.friend.create({
          data: { userId, friendId: request.senderId }
        }),
        prisma.friend.create({
          data: { userId: request.senderId, friendId: userId }
        })
      ]);

      // Create notification for sender
      await prisma.notification.create({
        data: {
          userId: request.senderId,
          type: 'SOCIAL_ALERT',
          title: 'Friend Request Accepted',
          message: `${userProfile.username} accepted your friend request. You can now chat!`,
          linkUrl: '/dashboard?tab=community'
        }
      });

      return NextResponse.json({ success: true, message: 'Friend request accepted.' });
    }

    if (action === 'REJECT_REQUEST') {
      if (!requestId) {
        return NextResponse.json({ error: 'Request ID is required' }, { status: 400 });
      }

      await prisma.friendRequest.delete({
        where: { id: requestId }
      });

      return NextResponse.json({ success: true, message: 'Friend request rejected.' });
    }

    if (action === 'REMOVE_FRIEND') {
      if (!targetUserId) {
        return NextResponse.json({ error: 'Target User ID is required' }, { status: 400 });
      }

      // Delete bilateral friendship
      await prisma.friend.deleteMany({
        where: {
          OR: [
            { userId, friendId: targetUserId },
            { userId: targetUserId, friendId: userId }
          ]
        }
      });

      // Clear friendship request
      await prisma.friendRequest.deleteMany({
        where: {
          OR: [
            { senderId: userId, receiverId: targetUserId },
            { senderId: targetUserId, receiverId: userId }
          ]
        }
      });

      return NextResponse.json({ success: true, message: 'Friend removed successfully.' });
    }

    if (action === 'BLOCK_USER') {
      if (!targetUserId) {
        return NextResponse.json({ error: 'Target User ID is required' }, { status: 400 });
      }

      // 1. Delete friendships and requests
      await prisma.friend.deleteMany({
        where: {
          OR: [
            { userId, friendId: targetUserId },
            { userId: targetUserId, friendId: userId }
          ]
        }
      });

      await prisma.friendRequest.deleteMany({
        where: {
          OR: [
            { senderId: userId, receiverId: targetUserId },
            { senderId: targetUserId, receiverId: userId }
          ]
        }
      });

      // 2. Unfollow both ways
      await prisma.communityFollow.deleteMany({
        where: {
          OR: [
            { followerId: userId, targetId: targetUserId, targetType: 'TRADER' },
            { followerId: targetUserId, targetId: userId, targetType: 'TRADER' }
          ]
        }
      });

      // 3. Add block list record
      await prisma.blockedUser.upsert({
        where: {
          userId_blockedId: { userId, blockedId: targetUserId }
        },
        create: {
          userId,
          blockedId: targetUserId
        },
        update: {}
      });

      return NextResponse.json({ success: true, message: 'User blocked successfully.' });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Friend action error:', error);
    return NextResponse.json({ error: 'Server error modifying friendships' }, { status: 500 });
  }
}
