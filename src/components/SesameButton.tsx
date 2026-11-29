import React from "react";

/*
 * « Sign in with Sésame », the button every app of the house shows to send
 * someone to Sésame — COPIED from Sésame's reference (/brand on Sésame, its
 * src/lib/signin-button.ts and docs/sign-in-button.md), never redrawn here and
 * never loaded from Sésame. Its CSS is the `.sesame-button` block at the end
 * of src/app/globals.css, copied the same way. To change it, change Sésame's
 * reference first, then copy it again.
 *
 * The reference's markup is a link; here a sign-in starts in the tab
 * (`signIn()`, PKCE from a static site), so the same plate can also be a
 * button: same classes, same arch, same words.
 */

/** The arch without the mark's plate: the text's colour, the dot vermilion. */
export function SesameArch( {
  className = "sesame-arch"
}: { className?: string } ) {
  return (
    <svg
      className={ className }
      viewBox="14 14 36 36"
      width="22"
      height="22"
      aria-hidden="true"
    >
      <path
        d="M22 46V30a10 10 0 0 1 20 0v16"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle
        cx="32"
        cy="38"
        r="4"
        fill="#d9442a"
      />
    </svg>
  );
}

export type SesameVariant = "ink" | "paper" | "outline";

export default function SesameButton( {
  href,
  onClick,
  variant = "ink",
  size,
  wide = false,
  label = "Sign in with Sésame"
}: {
  href?: string;
  onClick?: () => void;
  variant?: SesameVariant;
  size?: "lg";
  wide?: boolean;
  label?: string;
} ) {
  const className = [
    "sesame-button",
    variant === "ink" ? "" : variant,
    size ?? "",
    wide ? "wide" : ""
  ].filter( Boolean ).join( " " );
  const inside = (
    <>
      <SesameArch />
      <span>{ label }</span>
    </>
  );

  if ( onClick ) {
    return (
      <button
        type="button"
        className={ className }
        onClick={ onClick }
      >
        { inside }
      </button>
    );
  }

  return (
    <a
      className={ className }
      href={ href }
    >
      { inside }
    </a>
  );
}
