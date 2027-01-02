import { currentUser } from "@clerk/nextjs/server";
import {
  clerkDisplayName,
  upsertClerkUser,
} from "@/lib/auth/upsert-clerk-user";

export async function syncCurrentUser() {
  const clerkUser = await currentUser();

  if (!clerkUser) {
    return null;
  }

  const email = clerkUser.primaryEmailAddress?.emailAddress;

  if (!email) {
    throw new Error(
      "The authenticated Clerk user does not have a primary email address.",
    );
  }

  return upsertClerkUser({
    clerkId: clerkUser.id,
    email,
    name: clerkDisplayName(clerkUser),
  });
}
