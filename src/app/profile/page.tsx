import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth-server";
import { ProfileView } from "@/components/ProfileView";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getServerSessionUser();
  if (user) {
    redirect(`/profile/${user.id}`);
  }
  return <ProfileView />;
}
