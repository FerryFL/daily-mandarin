import { ProfileView } from "@/components/ProfileView";

export const dynamic = "force-dynamic";

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProfileView key={id} targetUserId={id} />;
}
