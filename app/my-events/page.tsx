import { redirect } from "next/navigation";

export default function MyEventsRedirectPage() {
  redirect("/organizer/dashboard");
}
