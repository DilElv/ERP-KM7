import { handlers } from '@/auth';

/** Endpoint internal NextAuth: /api/auth/* (signin, callback, session, signout). */
export const { GET, POST } = handlers;
