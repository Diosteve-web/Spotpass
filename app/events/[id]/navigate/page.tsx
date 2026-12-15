import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

export default function EventNavigationRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <EventNavigationRedirect params={params} />
    </Suspense>
  );
}

async function EventNavigationRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  return redirect(`/events/${id}/directions`);
}
