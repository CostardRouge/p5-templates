// What the breakdown leaves out: edits of the `excludeKeys` list, shared by the
// steps list and the controls' own menu. An entry is a parameter's path, a
// whole group's, or a bare leaf name (see ../keyMatch.js); older pieces hold
// all three, so putting one parameter back may have to spell out the others its
// entry covered. Pure.

import {
  collectAnimatableKeyPaths
} from "./deriveSteps.js";
import {
  matchesKeyList
} from "../keyMatch.js";

/**
 * The parameters a control stands for: itself, everything under it when it is a
 * group or a pad, nothing when the breakdown cannot animate it.
 */
export function animatablePathsOf(
  key, value
) {
  const root = key.split( "." )[ 0 ];

  // A reserved block (interaction, bindings) is skipped by name, at the root.
  if ( !collectAnimatableKeyPaths( {
    [ root ]: 1
  } ).length ) {
    return [];
  }

  return collectAnimatableKeyPaths( {
    value
  } ).map( ( path ) => `${ key }${ path.slice( "value".length ) }` );
}

/** "none", "some" or "all" of these parameters are left out. */
export function leftOut(
  paths, excludeKeys
) {
  const count = paths.filter( ( path ) => matchesKeyList(
    path,
    excludeKeys
  ) ).length;

  return count === 0 ? "none" : count === paths.length ? "all" : "some";
}

/**
 * Leave a parameter or a whole group out: one entry, replacing those it makes
 * redundant.
 */
export function leaveOut(
  excludeKeys, key
) {
  const keys = excludeKeys ?? [];

  if ( matchesKeyList(
    key,
    keys
  ) ) {
    return keys;
  }

  return [
    ...keys.filter( ( entry ) => !entry.startsWith( `${ key }.` ) ),
    key
  ];
}

/**
 * Put parameters back. An entry that also covered others is replaced by those
 * others, taken from `allPaths` (every parameter of the sketch).
 */
export function putBack(
  excludeKeys, paths, allPaths
) {
  const keys = excludeKeys ?? [];
  const covers = ( key ) => paths.some( ( path ) => matchesKeyList(
    path,
    [
      key
    ]
  ) );
  const kept = keys.filter( ( key ) => !covers( key ) );
  const removed = keys.filter( covers );
  const back = new Set( paths );

  return [
    ...kept,
    ...allPaths.filter( ( path ) => (
      !back.has( path ) &&
      matchesKeyList(
        path,
        removed
      ) &&
      !matchesKeyList(
        path,
        kept
      )
    ) )
  ];
}
