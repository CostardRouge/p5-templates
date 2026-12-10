import options from "@/p5/utils/options.js";
import sketch, {
  getP5
} from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import easing from "@/p5/utils/easing.js";
import string from "@/p5/utils/string.js";
import {
  loadImageAsset
} from "@/p5/utils/assetLoaders.js";
import {
  paintBackground,
  resolveBackground
} from "@/p5/utils/background.js";
import {
  getMetadata
} from "@/engines/metadata";
import {
  buildRecap, parseCovers, parseList, recapSeries, seriesLineage, seriesTitle, sketchLabel, wallColumns
} from "@/lib/recap/recap";
import {
  LINEAGE
} from "@/lib/timeline/timeline";
import getSketchThumbnailURL from "@/utils/getSketchThumbnailURL";

// The recap of a year, drawn from the catalogue: a pure function of the loop
// phase and of `buildRecap`, so the preview and a captured frame agree.
// Thumbnails are loaded when a view first asks for them, through
// `loadImageAsset`, which is what holds a deterministic capture until they
// are decoded.

const SELF = "recap-v1-year";
const TILE_ASPECT = 4 / 5;
const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC"
];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];

// The loop: everything arrives over BUILD, stays, and leaves over the last CLEAR.
const BUILD = 0.6;
const CLEAR = 0.08;

const sketchState = sketch.state( () => ( {
  images: new Map(),
  recapKey: "",
  recap: null,
  seriesKey: "",
  series: null
} ) );

function clamp01( value ) {
  return Math.min(
    1,
    Math.max(
      0,
      value
    )
  );
}

function thumbnail(
  entry, large
) {
  const url = getSketchThumbnailURL(
    entry.engine,
    entry.name
  );
  const key = large ? url.replace(
    "thumbnail.webp",
    "thumbnail-2x.webp"
  ) : url;

  if ( !sketchState.images.has( key ) ) {
    sketchState.images.set(
      key,
      loadImageAsset(
        key,
        {
          label: entry.name,
          onError: () => sketchState.images.set(
            key,
            null
          )
        }
      )
    );
  }

  const held = sketchState.images.get( key );

  return held && held.img.width > 1 ? held.img : null;
}

function recapOf( cfg ) {
  const key = [
    cfg.year,
    cfg.scope,
    cfg.favoritesOnly ? 1 : 0
  ].join( "|" );

  if ( sketchState.recapKey !== key ) {
    sketchState.recapKey = key;
    sketchState.recap = buildRecap(
      getMetadata(),
      {
        year: Math.round( cfg.year ?? 2026 ),
        scope: cfg.scope ?? "made",
        favoritesOnly: !!cfg.favoritesOnly,
        exclude: [
          SELF
        ]
      }
    );
  }

  return sketchState.recap;
}

/** How far the build is (0 → 1), how present the sheet is (1, then 0 over CLEAR), and its words. */
function clock( cfg ) {
  if ( cfg.motion === "still" ) {
    return {
      build: 1,
      presence: 1,
      words: 1
    };
  }

  const phase = animation.progression;
  const presence = 1 - easing.easeInOutCubic( clamp01( ( phase - ( 1 - CLEAR ) ) / CLEAR ) );

  // The title never leaves, so the loop closes on it; the counting words fade
  // in over the first frames and out with the sheet, since their text differs
  // at the two ends of the loop.
  return {
    build: clamp01( phase / BUILD ),
    presence,
    words: presence * clamp01( phase / 0.03 )
  };
}

function ink(
  cfg, alpha = 1
) {
  const [
    r,
    g,
    b
  ] = cfg.inkColor ?? [
    255,
    255,
    255
  ];

  return [
    r,
    g,
    b,
    255 * alpha
  ];
}

/** The title and the caption; returns the y where the body starts. */
function header(
  p, cfg, recap, words, caption, aside, heading
) {
  const margin = p.width * ( cfg.layout?.margin ?? 0.06 );
  const titleSize = p.width * 0.15;
  const small = p.width * 0.021;
  const title = cfg.words?.title || heading || String( recap.year );

  p.noStroke();
  p.textAlign(
    p.LEFT,
    p.TOP
  );
  p.textFont( string.fonts.sans );
  p.textSize( titleSize );

  // A series' name can be three words long: it shrinks to the sheet's width
  // and keeps the same top, so the body below never moves.
  const fitted = Math.min(
    titleSize,
    titleSize * ( p.width - margin * 2 ) / Math.max(
      1,
      p.textWidth( title )
    )
  );

  p.textSize( fitted );
  p.fill( ink( cfg ) );
  p.text(
    title,
    margin - fitted * 0.05,
    margin - titleSize * 0.18 + ( titleSize - fitted ) * 0.75
  );

  p.textFont( string.fonts.spaceMonoRegular );
  p.textSize( small );
  p.fill( ink(
    cfg,
    0.7 * words
  ) );
  p.text(
    ( cfg.words?.caption || caption ).toUpperCase(),
    margin,
    margin + titleSize * 0.92
  );

  if ( aside ) {
    p.textAlign(
      p.RIGHT,
      p.TOP
    );
    p.text(
      aside.toUpperCase(),
      p.width - margin,
      margin + titleSize * 0.92
    );
  }

  return margin + titleSize * 0.92 + small * 2.6;
}

function drawWall(
  p, cfg, recap
) {
  const {
    build, presence, words
  } = clock( cfg );
  const list = recap.sketches;
  const count = list.length;
  const arrived = Math.min(
    count,
    Math.floor( build * count + 1e-6 )
  );
  const newest = list[ Math.max(
    0,
    arrived - 1
  ) ];
  const top = header(
    p,
    cfg,
    recap,
    words,
    `${ arrived } ${ arrived === 1 ? "sketch" : "sketches" }${ recap.scope === "all" ? " so far" : "" }`,
    count && cfg.motion !== "still" && build < 1 ? `${ MONTHS[ Number( newest.createdAt.slice(
      5,
      7
    ) ) - 1 ] } ${ newest.createdAt.slice(
      0,
      4
    ) }` : ""
  );

  if ( !count ) {
    return;
  }

  const margin = p.width * ( cfg.layout?.margin ?? 0.06 );
  const gap = p.width * ( cfg.layout?.gap ?? 0.004 );
  const width = p.width - margin * 2;
  const height = p.height - margin - top;
  const asked = Math.round( cfg.layout?.columns ?? 0 );
  const columns = asked > 0 ? Math.min(
    asked,
    count
  ) : wallColumns(
    count,
    width,
    height,
    TILE_ASPECT,
    gap
  );
  const rows = Math.ceil( count / columns );
  const tileW = Math.min(
    ( width - gap * ( columns - 1 ) ) / columns,
    ( ( height - gap * ( rows - 1 ) ) / rows ) * TILE_ASPECT
  );
  const tileH = tileW / TILE_ASPECT;
  const left = margin + ( width - ( columns * tileW + gap * ( columns - 1 ) ) ) / 2;
  // A tile takes this share of the build to land, so a dozen are in flight at once.
  const landing = Math.max(
    12 / count,
    0.02
  );

  p.noStroke();

  for ( let index = 0; index < count; index++ ) {
    const img = thumbnail(
      list[ index ],
      tileW > 200
    );
    const local = cfg.motion === "still" ? 1 : easing.easeOutCubic( clamp01( ( build * ( 1 + landing ) - index / count ) / landing ) );

    if ( local <= 0 || presence <= 0 ) {
      continue;
    }

    const x = left + ( index % columns ) * ( tileW + gap );
    const y = top + Math.floor( index / columns ) * ( tileH + gap );
    const grow = 0.6 + 0.4 * local;
    const w = tileW * grow;
    const h = tileH * grow;

    if ( img ) {
      p.tint(
        255,
        255 * local * presence
      );
      p.image(
        img,
        x + ( tileW - w ) / 2,
        y + ( tileH - h ) / 2,
        w,
        h
      );
    } else {
      p.fill( ink(
        cfg,
        0.12 * local * presence
      ) );
      p.rect(
        x + ( tileW - w ) / 2,
        y + ( tileH - h ) / 2,
        w,
        h
      );
    }
  }

  p.noTint();
}

function drawMonths(
  p, cfg, recap
) {
  const {
    build, presence, words
  } = clock( cfg );
  const filled = recap.months.filter( Boolean ).length;
  const top = header(
    p,
    cfg,
    recap,
    words,
    "one sketch a month",
    `${ filled } of 12`
  );
  const margin = p.width * ( cfg.layout?.margin ?? 0.06 );
  const gap = p.width * Math.max(
    cfg.layout?.gap ?? 0.004,
    0.006
  );
  const columns = p.width > p.height * 1.2 ? 6 : p.height > p.width * 1.6 ? 2 : 3;
  const rows = 12 / columns;
  const cellW = ( p.width - margin * 2 - gap * ( columns - 1 ) ) / columns;
  const cellH = ( p.height - margin - top - gap * ( rows - 1 ) ) / rows;
  const label = p.width * 0.019;

  p.textFont( string.fonts.spaceMonoRegular );
  p.textSize( label );
  p.textAlign(
    p.LEFT,
    p.TOP
  );

  for ( let month = 0; month < 12; month++ ) {
    const local = cfg.motion === "still" ? 1 : easing.easeOutCubic( clamp01( ( build * 1.25 - month / 12 ) / 0.25 ) );
    const alpha = local * presence;

    if ( alpha <= 0 ) {
      continue;
    }

    const x = margin + ( month % columns ) * ( cellW + gap );
    const y = top + Math.floor( month / columns ) * ( cellH + gap );
    const entry = recap.months[ month ];
    const img = entry ? thumbnail(
      entry,
      true
    ) : null;

    if ( img ) {
      // The picture is uncovered from the top, the cell's own height at a time.
      const shownH = cellH * local;
      const scale = Math.max(
        cellW / img.width,
        cellH / img.height
      );
      const sw = cellW / scale;
      const sh = cellH / scale;

      p.tint(
        255,
        255 * presence
      );
      p.image(
        img,
        x,
        y,
        cellW,
        shownH,
        ( img.width - sw ) / 2,
        ( img.height - sh ) / 2,
        sw,
        sh * local
      );
      p.noTint();
    } else {
      p.noFill();
      p.stroke( ink(
        cfg,
        0.25 * alpha
      ) );
      p.strokeWeight( Math.max(
        1,
        p.width * 0.0012
      ) );
      p.rect(
        x,
        y,
        cellW,
        cellH
      );
      p.noStroke();
    }

    p.fill( img ? [
      0,
      0,
      0,
      150 * alpha
    ] : [
      0,
      0,
      0,
      0
    ] );
    p.rect(
      x,
      y,
      label * 3.4,
      label * 1.9
    );
    p.fill( img ? [
      255,
      255,
      255,
      255 * alpha
    ] : ink(
      cfg,
      0.45 * alpha
    ) );
    p.text(
      MONTHS[ month ],
      x + label * 0.55,
      y + label * 0.35
    );
  }
}

function drawNumbers(
  p, cfg, recap
) {
  const {
    build, presence
  } = clock( cfg );
  const {
    stats
  } = recap;
  const lines = [
    [
      stats.sketches,
      recap.scope === "all" ? "sketches so far" : stats.sketches === 1 ? "sketch" : "sketches"
    ],
    [
      stats.series,
      "series"
    ],
    [
      stats.newSeries,
      recap.scope === "all" ? "series started" : "series started this year"
    ],
    stats.busiestMonth === null ? [
      stats.favorites,
      "favourites"
    ] : [
      stats.busiestCount,
      `in ${ MONTH_NAMES[ stats.busiestMonth ] } alone`
    ]
  ];
  const margin = p.width * ( cfg.layout?.margin ?? 0.06 );
  const small = p.width * 0.024;
  const title = cfg.words?.title || String( recap.year );

  p.noStroke();
  p.textFont( string.fonts.spaceMonoRegular );
  p.textSize( small );
  p.textAlign(
    p.LEFT,
    p.TOP
  );
  p.fill( ink(
    cfg,
    0.7
  ) );
  p.text(
    ( cfg.words?.caption || `${ title } in four numbers` ).toUpperCase(),
    margin,
    margin
  );

  const top = margin + small * 3;
  const slot = ( p.height - margin - top ) / lines.length;
  const big = Math.min(
    slot * 0.62,
    p.width * 0.3
  );

  lines.forEach( (
    [
      value,
      words
    ], index
  ) => {
    const local = cfg.motion === "still" ? 1 : easing.easeOutCubic( clamp01( ( build * 1.3 - index * 0.22 ) / 0.4 ) );
    const alpha = clamp01( local * 3 ) * presence;

    if ( alpha <= 0 ) {
      return;
    }

    const y = top + slot * index;

    p.textFont( string.fonts.sans );
    p.textSize( big );
    p.fill( ink(
      cfg,
      alpha
    ) );
    p.text(
      String( Math.round( value * local ) ),
      margin - big * 0.05,
      y
    );
    p.textFont( string.fonts.spaceMonoRegular );
    p.textSize( small );
    p.fill( ink(
      cfg,
      0.7 * alpha
    ) );
    p.text(
      words.toUpperCase(),
      margin,
      y + big * 1.08
    );
  } );
}

/** The recap's series, the one in focus, and every series of the catalogue (for a lineage). */
function seriesOf( cfg ) {
  const recap = recapOf( cfg );
  const key = [
    sketchState.recapKey,
    cfg.series?.list,
    cfg.series?.covers,
    cfg.series?.min
  ].join( "|" );

  if ( sketchState.seriesKey !== key ) {
    const covers = parseCovers( cfg.series?.covers );

    sketchState.seriesKey = key;
    sketchState.series = {
      shown: recapSeries(
        recap,
        {
          list: parseList( cfg.series?.list ),
          covers,
          min: Math.round( cfg.series?.min ?? 2 )
        }
      ),
      // A lineage reaches outside the year: the parent of a series made this
      // year was usually made before it.
      every: recapSeries(
        buildRecap(
          getMetadata(),
          {
            year: Math.round( cfg.year ?? 2026 ),
            scope: "all",
            exclude: [
              SELF
            ]
          }
        ),
        {
          covers
        }
      )
    };
  }

  const {
    shown, every
  } = sketchState.series;
  const named = ( cfg.series?.focus ?? "" ).trim();
  const index = Math.round( cfg.series?.index ?? 0 );
  const position = named && shown.some( ( entry ) => entry.name === named ) ? shown.findIndex( ( entry ) => entry.name === named ) : index > 0 ? Math.min(
    index,
    shown.length
  ) - 1 : shown.length - 1;

  return {
    recap,
    shown,
    every,
    position,
    focus: shown[ position ] ?? every.find( ( entry ) => entry.name === named ) ?? null
  };
}

function span( series ) {
  const month = ( day ) => `${ MONTHS[ Number( day.slice(
    5,
    7
  ) ) - 1 ] } ${ day.slice(
    0,
    4
  ) }`;

  return month( series.first ) === month( series.last ) ? month( series.first ) : `${ month( series.first ) } — ${ month( series.last ) }`;
}

function count( series ) {
  return `${ series.sketches.length } ${ series.sketches.length === 1 ? "sketch" : "sketches" }`;
}

/** A line of mono words on a dark band, cut to `width` with an ellipsis. */
function band(
  p, text, x, y, width, size, alpha
) {
  let shown = text.toUpperCase();

  p.textFont( string.fonts.spaceMonoRegular );
  p.textSize( size );

  while ( shown.length > 2 && p.textWidth( shown ) > width - size * 1.1 ) {
    shown = `${ shown.slice(
      0,
      -2
    ) }…`;
  }

  p.noStroke();
  p.fill(
    0,
    0,
    0,
    165 * alpha
  );
  p.rect(
    x,
    y,
    Math.min(
      width,
      p.textWidth( shown ) + size * 1.1
    ),
    size * 1.9
  );
  p.fill(
    255,
    255,
    255,
    255 * alpha
  );
  p.textAlign(
    p.LEFT,
    p.TOP
  );
  p.text(
    shown,
    x + size * 0.55,
    y + size * 0.35
  );
}

/** A grid of 4:5 tiles under the header, each with a band of words. */
function tiles(
  p, cfg, entries, top, build, presence
) {
  const total = entries.length;

  if ( !total ) {
    return;
  }

  const margin = p.width * ( cfg.layout?.margin ?? 0.06 );
  const gap = p.width * Math.max(
    cfg.layout?.gap ?? 0.004,
    0.006
  );
  const width = p.width - margin * 2;
  const height = p.height - margin - top;
  const asked = Math.round( cfg.layout?.columns ?? 0 );
  const columns = asked > 0 ? Math.min(
    asked,
    total
  ) : wallColumns(
    total,
    width,
    height,
    TILE_ASPECT,
    gap
  );
  const rows = Math.ceil( total / columns );
  const tileW = Math.min(
    ( width - gap * ( columns - 1 ) ) / columns,
    ( ( height - gap * ( rows - 1 ) ) / rows ) * TILE_ASPECT
  );
  const tileH = tileW / TILE_ASPECT;
  const left = margin + ( width - ( columns * tileW + gap * ( columns - 1 ) ) ) / 2;
  const landing = Math.max(
    6 / total,
    0.08
  );
  const label = Math.max(
    p.width * 0.011,
    Math.min(
      p.width * 0.02,
      tileW * 0.075
    )
  );

  entries.forEach( (
    entry, index
  ) => {
    const local = cfg.motion === "still" ? 1 : easing.easeOutCubic( clamp01( ( build * ( 1 + landing ) - index / total ) / landing ) );
    const alpha = local * presence;

    if ( alpha <= 0 ) {
      return;
    }

    const x = left + ( index % columns ) * ( tileW + gap );
    const y = top + Math.floor( index / columns ) * ( tileH + gap );
    const img = thumbnail(
      entry.sketch,
      tileW > 200
    );

    if ( img ) {
      p.tint(
        255,
        255 * alpha
      );
      p.image(
        img,
        x,
        y + tileH * 0.04 * ( 1 - local ),
        tileW,
        tileH
      );
      p.noTint();
    } else {
      p.noStroke();
      p.fill( ink(
        cfg,
        0.12 * alpha
      ) );
      p.rect(
        x,
        y,
        tileW,
        tileH
      );
    }

    band(
      p,
      entry.words,
      x,
      y + tileH - label * 1.9,
      tileW,
      label,
      alpha
    );
  } );
}

function drawSeriesGrid(
  p, cfg
) {
  const {
    build, presence, words
  } = clock( cfg );
  const {
    recap, shown
  } = seriesOf( cfg );
  const top = header(
    p,
    cfg,
    recap,
    words,
    `${ shown.length } series`,
    "one sketch each"
  );

  tiles(
    p,
    cfg,
    shown.map( ( series ) => ( {
      sketch: series.cover,
      words: seriesTitle( series.name )
    } ) ),
    top,
    build,
    presence
  );
}

function drawSeriesStrip(
  p, cfg
) {
  const {
    build, presence, words
  } = clock( cfg );
  const {
    recap, focus
  } = seriesOf( cfg );

  if ( !focus ) {
    header(
      p,
      cfg,
      recap,
      words,
      "no series",
      ""
    );

    return;
  }

  const top = header(
    p,
    cfg,
    recap,
    words,
    count( focus ),
    span( focus ),
    seriesTitle( focus.name )
  );

  tiles(
    p,
    cfg,
    focus.sketches.map( ( entry ) => ( {
      sketch: entry,
      words: sketchLabel(
        entry,
        focus.name
      )
    } ) ),
    top,
    build,
    presence
  );
}

function drawSeriesCover(
  p, cfg
) {
  const {
    build, presence, words
  } = clock( cfg );
  const {
    shown, focus, position
  } = seriesOf( cfg );

  if ( !focus ) {
    return;
  }

  const margin = p.width * ( cfg.layout?.margin ?? 0.06 );
  const img = thumbnail(
    focus.cover,
    true
  );
  const local = cfg.motion === "still" ? 1 : easing.easeOutCubic( clamp01( build * 2.2 ) );

  if ( img && presence > 0 ) {
    // The picture covers the sheet and is uncovered from the top.
    const scale = Math.max(
      p.width / img.width,
      p.height / img.height
    );
    const sw = p.width / scale;
    const sh = p.height / scale;

    p.tint(
      255,
      255 * presence
    );
    p.image(
      img,
      0,
      0,
      p.width,
      p.height * local,
      ( img.width - sw ) / 2,
      ( img.height - sh ) / 2,
      sw,
      sh * local
    );
    p.noTint();
  }

  // The words sit on a shade that deepens towards the bottom edge.
  const shade = p.height * 0.42;
  const steps = 28;

  p.noStroke();

  for ( let step = 0; step < steps; step++ ) {
    p.fill(
      0,
      0,
      0,
      215 * Math.pow(
        ( step + 1 ) / steps,
        1.6
      ) * words
    );
    p.rect(
      0,
      p.height - shade + ( shade / steps ) * step,
      p.width,
      shade / steps + 1
    );
  }

  const title = cfg.words?.title || seriesTitle( focus.name );
  const small = p.width * 0.021;
  const size = p.width * 0.13;

  p.textFont( string.fonts.sans );
  p.textSize( size );

  const fitted = Math.min(
    size,
    size * ( p.width - margin * 2 ) / Math.max(
      1,
      p.textWidth( title )
    )
  );

  p.textSize( fitted );
  p.textAlign(
    p.LEFT,
    p.BASELINE
  );
  p.fill(
    255,
    255,
    255,
    255 * words
  );
  p.text(
    title,
    margin - fitted * 0.05,
    p.height - margin - small * 2.4
  );
  p.textFont( string.fonts.spaceMonoRegular );
  p.textSize( small );
  p.fill(
    255,
    255,
    255,
    190 * words
  );
  p.text(
    ( cfg.words?.caption || `${ count( focus ) } · ${ span( focus ) }` ).toUpperCase(),
    margin,
    p.height - margin
  );

  if ( shown.length > 1 && position >= 0 ) {
    band(
      p,
      `${ position + 1 } / ${ shown.length }`,
      p.width - margin - small * ( `${ position + 1 } / ${ shown.length }`.length * 0.62 + 1.1 ),
      margin,
      small * 12,
      small,
      words
    );
  }
}

function drawLineage(
  p, cfg
) {
  const {
    build, presence, words
  } = clock( cfg );
  const {
    recap, every, focus
  } = seriesOf( cfg );

  if ( !focus ) {
    return;
  }

  const {
    before, after
  } = seriesLineage(
    focus.name,
    every.map( ( entry ) => entry.name ),
    LINEAGE
  );
  const find = ( name ) => every.find( ( entry ) => entry.name === name );
  const rows = [
    ...before.map( ( name ) => [
      find( name ),
      "before"
    ] ),
    [
      find( focus.name ) ?? focus,
      "self"
    ],
    ...after.slice(
      0,
      3
    ).map( ( name ) => [
      find( name ),
      "after"
    ] )
  ].filter( ( [
    entry
  ] ) => entry );
  const top = header(
    p,
    cfg,
    recap,
    words,
    rows.length > 1 ? "where it comes from" : "a series of its own",
    "",
    seriesTitle( focus.name )
  );
  const margin = p.width * ( cfg.layout?.margin ?? 0.06 );
  const gap = p.width * 0.02;
  const rowH = Math.min(
    ( p.height - margin - top - gap * ( rows.length - 1 ) ) / rows.length,
    p.height * 0.24
  );
  const thumbW = rowH * TILE_ASPECT;
  const small = p.width * 0.021;

  rows.forEach( (
    [
      entry,
      role
    ], index
  ) => {
    const local = cfg.motion === "still" ? 1 : easing.easeOutCubic( clamp01( ( build * 1.3 - index * 0.2 ) / 0.4 ) );
    const alpha = local * presence * ( role === "self" ? 1 : 0.62 );

    if ( alpha <= 0 ) {
      return;
    }

    const y = top + index * ( rowH + gap );
    const img = thumbnail(
      entry.cover,
      thumbW > 200
    );

    if ( index > 0 ) {
      p.stroke( ink(
        cfg,
        0.35 * local * presence
      ) );
      p.strokeWeight( Math.max(
        1,
        p.width * 0.0015
      ) );
      p.line(
        margin + thumbW / 2,
        y - gap,
        margin + thumbW / 2,
        y
      );
      p.noStroke();
    }

    if ( img ) {
      p.tint(
        255,
        255 * alpha
      );
      p.image(
        img,
        margin,
        y,
        thumbW,
        rowH
      );
      p.noTint();
    }

    const x = margin + thumbW + gap * 1.4;
    const name = seriesTitle( entry.name );
    const size = Math.min(
      rowH * 0.3,
      p.width * 0.075
    );

    p.textAlign(
      p.LEFT,
      p.TOP
    );
    p.textFont( string.fonts.sans );
    p.textSize( size );

    const fitted = Math.min(
      size,
      size * ( p.width - margin - x ) / Math.max(
        1,
        p.textWidth( name )
      )
    );

    p.textSize( fitted );
    p.fill( ink(
      cfg,
      alpha
    ) );
    p.text(
      name,
      x,
      y + rowH * 0.2
    );
    p.textFont( string.fonts.spaceMonoRegular );
    p.textSize( small );
    p.fill( ink(
      cfg,
      0.7 * alpha
    ) );
    p.text(
      `${ count( entry ) } · ${ span( entry ) }${ role === "self" ? "" : ` · ${ role }` }`.toUpperCase(),
      x,
      y + rowH * 0.2 + size * 1.25
    );
  } );
}

sketch.setup( async() => {
  // Touch the two faces, then wait for them: text drawn before a font has
  // decoded falls back to the default face for that frame.
  void string.fonts.sans;
  void string.fonts.spaceMonoRegular;
  await string.fonts.whenLoaded();
} );

sketch.draw( () => {
  const p = getP5();
  const cfg = options.sketch ?? {};
  const recap = recapOf( cfg );

  p.clear();
  paintBackground( resolveBackground(
    cfg.backgroundColor,
    {
      fallback: [
        0,
        0,
        0
      ]
    }
  ) );

  const series = {
    "series-grid": drawSeriesGrid,
    "series-cover": drawSeriesCover,
    "series-strip": drawSeriesStrip,
    lineage: drawLineage
  }[ cfg.view ];

  if ( series ) {
    series(
      p,
      cfg
    );

    return;
  }

  if ( cfg.view === "months" ) {
    drawMonths(
      p,
      cfg,
      recap
    );
  } else if ( cfg.view === "numbers" ) {
    drawNumbers(
      p,
      cfg,
      recap
    );
  } else {
    drawWall(
      p,
      cfg,
      recap
    );
  }
} );
