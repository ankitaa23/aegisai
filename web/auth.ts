import NextAuth from 'next-auth';
import GitHub from 'next-auth/providers/github';
import { getAllowedGitHubUsernames, isGitHubUsernameAllowed } from '@/lib/auth-access';
import { prisma } from '@/lib/prisma';
import { workspaceMemory } from '@/lib/workspace-memory';

const allowedUsernames = getAllowedGitHubUsernames(process.env.AUTH_GITHUB_ALLOWED_USERS);

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [GitHub],
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  callbacks: {
    async signIn({ profile, user }) {
      const username = typeof profile?.login === 'string' ? profile.login : null;
      if (!username) return false;

      if (isGitHubUsernameAllowed(username, allowedUsernames)) {
        return true;
      }

      try {
        let invitation: Awaited<ReturnType<typeof prisma.workspaceInvitation.findUnique>> | undefined;
        let isMemoryInvitation = false;
        try {
          invitation = await prisma.workspaceInvitation.findUnique({
            where: { githubUsername: username.toLowerCase() },
          });
        } catch (error) {
          console.warn('PostgreSQL unavailable; checking in-memory workspace invitations.', error);
          invitation = workspaceMemory.invitations.get(username.toLowerCase());
          isMemoryInvitation = invitation !== undefined;
        }
        if (!invitation) {
          invitation = workspaceMemory.invitations.get(username.toLowerCase());
          isMemoryInvitation = invitation !== undefined;
        }
        if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) {
          return false;
        }

        if (isMemoryInvitation) {
          const now = new Date();
          const localInvitation = workspaceMemory.invitations.get(username.toLowerCase());
          if (!localInvitation) return false;
          workspaceMemory.invitations.set(username.toLowerCase(), { ...localInvitation, acceptedAt: now });
          workspaceMemory.members.set(username.toLowerCase(), {
            githubUsername: username.toLowerCase(),
            name: user.name,
            email: user.email,
            role: invitation.role,
          });
          return true;
        }

        await prisma.$transaction([
          prisma.workspaceMember.upsert({
            where: { githubUsername: username.toLowerCase() },
            create: {
              githubUsername: username.toLowerCase(),
              name: user.name,
              email: user.email,
              role: invitation.role,
            },
            update: {
              name: user.name,
              email: user.email,
              role: invitation.role,
            },
          }),
          prisma.workspaceInvitation.update({
            where: { id: invitation.id },
            data: { acceptedAt: new Date() },
          }),
        ]);
        return true;
      } catch (error) {
        console.error('Unable to verify GitHub workspace invitation.', error);
        return false;
      }
    },
    async jwt({ token, profile }) {
      if (typeof profile?.login === 'string') {
        token.githubUsername = profile.login.toLowerCase();
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && typeof token.githubUsername === 'string') {
        session.user.githubUsername = token.githubUsername;
      }
      return session;
    },
  },
});
