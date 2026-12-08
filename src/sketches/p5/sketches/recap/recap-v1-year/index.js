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
  buildRecap, wallColumns
} from "@/lib/recap/recap";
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
  recap: null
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
  p, cfg, recap, words, caption, aside
) {
  const margin = p.width * ( cfg.layout?.margin ?? 0.06 );
  const titleSize = p.width * 0.15;
  const small = p.width * 0.021;
  const title = cfg.words?.title || String( recap.year );

  p.noStroke();
  p.textAlign(
    p.LEFT,
    p.TOP
  );
  p.textFont( string.fonts.sans );
  p.textSize( titleSize );
  p.fill( ink( cfg ) );
  p.text(
    title,
    margin - titleSize * 0.05,
    margin - titleSize * 0.18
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
      aside,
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
