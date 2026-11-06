import { redirect } from 'next/navigation';

/** Titik masuk khusus staf; memakai form login yang sama agar tetap konsisten. */
export default function StaffLoginPage() {
  redirect('/login?staff=1');
}
