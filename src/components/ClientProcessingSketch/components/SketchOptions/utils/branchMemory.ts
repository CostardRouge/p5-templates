// What each branch of a conditional group held when it was left, so switching
// back finds it. A branch switch replaces the whole object (each variant has
// its own shape), which used to throw the previous variant's settings away.

type BranchValues = Map<string, unknown>;

/**
 * Keyed on the form itself (react-hook-form's `control`): the memory lasts as
 * long as the sketch page's form and never leaks into another sketch's.
 */
const memory = new WeakMap<object, Map<string, BranchValues>>();

/**
 * `path` addresses a group by position ("content.2.sound.repeat"), and a
 * position is not an identity: `owner` — the kind of the content item it sits
 * in — keeps a reordered list from handing one kind's values to another.
 */
function keyOf(
  path: string, owner: string
): string {
  return `${ owner }|${ path }`;
}

export function rememberBranch(
  form: object, path: string, owner: string, branch: string, value: unknown
): void {
  let groups = memory.get( form );

  if ( !groups ) {
    groups = new Map();
    memory.set(
      form,
      groups
    );
  }

  const key = keyOf(
    path,
    owner
  );
  const branches = groups.get( key ) ?? new Map<string, unknown>();

  branches.set(
    branch,
    structuredClone( value )
  );
  groups.set(
    key,
    branches
  );
}

/** The value `branch` held when it was last left, or undefined. */
export function recallBranch(
  form: object, path: string, owner: string, branch: string
): unknown {
  const value = memory.get( form )?.get( keyOf(
    path,
    owner
  ) )
    ?.get( branch );

  return value === undefined ? undefined : structuredClone( value );
}

/** The path of the content item a field lives in, or null outside one. */
export function contentItemPathOf( path: string ): string | null {
  return /^((?:slides\.\d+\.)?content\.\d+)\./.exec( path )?.[ 1 ] ?? null;
}
