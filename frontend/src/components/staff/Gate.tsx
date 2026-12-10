"use client";

import { Loader2, LockKeyhole, UserRound } from "lucide-react";
import Link from "next/link";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/roles";
import type { Role } from "@/lib/types";

/** Full-screen states shared by the admin panel and the staff screens. */

export function Checking() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50">
      <Loader2 className="size-7 animate-spin text-zinc-400" />
    </div>
  );
}

export function SignedOut() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 p-6">
      <div className="max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
        <LockKeyhole className="mx-auto size-10 text-zinc-400" />
        <h1 className="mt-4 text-xl font-semibold">Please sign in</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Open your personal sign-in link to continue. Your session may have ended, or the admin may have given you a new link.
        </p>
      </div>
    </div>
  );
}

/** Signed in, but this screen belongs to another role. */
export function WrongRole({ role, screen }: { role: Role; screen: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 p-6">
      <div className="max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
        <UserRound className="mx-auto size-10 text-zinc-400" />
        <h1 className="mt-4 text-xl font-semibold">This is the {screen} screen</h1>
        <p className="mt-2 text-sm text-zinc-500">You are signed in as {ROLE_LABEL[role]}.</p>
        <Link href={ROLE_HOME[role]} className="mt-6 inline-flex h-10 items-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white">
          Go to my screen
        </Link>
      </div>
    </div>
  );
}
