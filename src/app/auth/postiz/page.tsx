import type {
  Metadata
} from "next";

import PostizCallback from "@/components/PostizCallback";

export const metadata: Metadata = {
  title: "Connecting Postiz",
  robots: {
    index: false,
    follow: false
  }
};

/** Where his Postiz sends the person back after a sign-in (`src/lib/postiz/oauth.ts`). */
export default function PostizCallbackPage() {
  return <PostizCallback />;
}
