import { redirect } from 'next/navigation';
import { auth } from '@/auth';

/** Redirect aman setelah OAuth; role selalu berasal dari JWT server, bukan query client. */
export default async function PostLoginPage() {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (role === 'ADMIN') redirect('/admin/dashboard');
  if (role === 'EMPLOYEE') redirect('/employee/portal');
  redirect('/jadwal-tarif');
}
