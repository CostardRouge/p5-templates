// What the breakdown calls each parameter: the name on its own control, so the
// panel over the canvas and the form beside it say the same words. Pure.
//
// A label is written for a form, where a heading stands above it: "Enabled"
// means nothing away from "Rotation". A name must be the only one of its kind
// in the sketch, so each parameter has a ladder of candidates, from the plain
// label to the full key path, and climbs it only while another one shares its
// name.

import {
  humanizeKey
} from "./format.js";
import {
  formConfigAt
} from "./formConfigAt.js";

// Longer than this, a label is a sentence explaining the control: the key says
// it in two words.
const MAX_LABEL = 36;

// A switch's label says nothing of what it switches: these always carry their
// heading, even in a sketch that has only one.
const MEANINGLESS_ALONE = new Set( [
  "ENABLED",
  "ENABLE",
  "ACTIVE",
  "ON"
] );

const HEADINGS = new Set( [
  "nested-object",
  "conditional-group"
] );

/** A form label without what only a form needs: units, notes, "?" and ":". */
export function plainLabel(
  label, {
    keepNotes = false
  } = {}
) {
  if ( typeof label !== "string" ) {
    return "";
  }

  return ( keepNotes ? label : label.replace(
    /\s*\([^()]*\)|\s+[—–]\s.*$/g,
    ""
  ) )
    // Half the overlay fonts have no arrow.
    .replace(
      /→/g,
      "to"
    )
    .replace(
      /[\s?:…°%]+$/,
      ""
    )
    .replace(
      /\s+/g,
      " "
    )
    .trim();
}

/**
 * A form label as the panel writes it: plain, in upper case. Null when nothing
 * usable is left.
 */
export function panelLabel(
  label, options
) {
  const text = plainLabel(
    label,
    options
  );

  return text && text.length <= MAX_LABEL ? text.toUpperCase() : null;
}

function join( parts ) {
  return parts.filter( Boolean ).join( " " );
}

// The candidates for one path, plainest first.
function ladder(
  path, formConfiguration, values
) {
  const segments = path.split( "." );
  const configAt = ( count ) => formConfigAt(
    formConfiguration,
    segments.slice(
      0,
      count
    ).join( "." ),
    values
  );
  const nameAt = ( index ) => panelLabel( configAt( index + 1 )?.label ) ?? humanizeKey( segments[ index ] );
  const last = segments.length - 1;
  const full = panelLabel(
    configAt( segments.length )?.label,
    {
      keepNotes: true
    }
  );
  const rungs = [];

  // An axis of a pad ("position.x") has no control of its own: it is named
  // after the pad's, whether or not another pad has an X.
  const parent = last > 0 ? configAt( last ) : undefined;
  const partOfControl = !configAt( segments.length ) &&
    parent && !HEADINGS.has( parent.component );

  if ( !partOfControl && !( last > 0 && MEANINGLESS_ALONE.has( nameAt( last ) ) ) ) {
    rungs.push(
      nameAt( last ),
      full
    );
  }

  // Its headings, one more at a time from the nearest.
  for ( let from = last - 1; from >= 0; from-- ) {
    rungs.push( join( segments.slice( from ).map( (
      _, offset
    ) => nameAt( from + offset ) ) ) );
  }

  rungs.push(
    humanizeKey( path ),
    path
  );

  return rungs.filter( Boolean );
}

/**
 * The name of every given parameter path, as a Map: no two alike.
 *
 * @param { string[] } paths
 * @param { any } [formConfiguration]
 * @param { any } [values] — the settings the paths come from; they say which
 *   branch of a conditional group is the current one.
 * @returns { Map<string, string> }
 */
export default function nameParameters(
  paths, formConfiguration, values
) {
  const entries = paths.map( ( path ) => ( {
    path,
    rungs: ladder(
      path,
      formConfiguration,
      values
    ),
    at: 0
  } ) );
  const nameOf = ( entry ) => entry.rungs[ entry.at ];

  for ( ;; ) {
    const holders = new Map();

    for ( const entry of entries ) {
      const name = nameOf( entry );

      holders.set(
        name,
        [
          ...( holders.get( name ) ?? [] ),
          entry
        ]
      );
    }

    let moved = false;

    for ( const sharing of holders.values() ) {
      if ( sharing.length < 2 ) {
        continue;
      }

      for ( const entry of sharing ) {
        if ( entry.at < entry.rungs.length - 1 ) {
          entry.at += 1;
          moved = true;
        }
      }
    }

    if ( !moved ) {
      break;
    }
  }

  return new Map( entries.map( ( entry ) => [
    entry.path,
    nameOf( entry )
  ] ) );
}
