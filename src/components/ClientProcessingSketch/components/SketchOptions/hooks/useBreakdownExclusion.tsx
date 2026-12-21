"use client";

import React, {
  createContext, useCallback, useContext, useMemo
} from "react";
import {
  useFormContext, useWatch
} from "react-hook-form";
import {
  ListMinus, ListPlus
} from "lucide-react";
import {
  animatablePathsOf, leaveOut, leftOut, putBack
} from "@/p5/utils/slides/breakdown/exclusions";
import {
  collectAnimatableKeyPaths
} from "@/p5/utils/slides/breakdown/deriveSteps";
import {
  plainLabel
} from "@/p5/utils/slides/breakdown/names";
import useSketch from "@/components/ClientProcessingSketch/components/SketchProvider/hooks/useSketch";
import type {
  FieldContextMenuAction
} from "../components/FieldContextMenu";

type PlayingBreakdown = {
  /** Form path of its `excludeKeys`. */
  path: string;
  excludeKeys: string[];
};

const BreakdownContext = createContext<PlayingBreakdown | null>( null );

type Item = {
  type?: string;
  enabled?: boolean;
  build?: { excludeKeys?: string[] };
};

function playingIn(
  content: unknown, base: string
): PlayingBreakdown | null {
  const items = Array.isArray( content ) ? ( content as Item[] ) : [];
  const index = items.findIndex( ( item ) => item?.type === "breakdown" && item.enabled !== false );

  return index < 0 ? null : {
    path: `${ base }.${ index }.build.excludeKeys`,
    excludeKeys: items[ index ].build?.excludeKeys ?? []
  };
}

/**
 * The breakdown the open slide plays, for every control of the form at once:
 * the slide's own first, then the shared one, as the engine picks it
 * (`findActiveBreakdownItem`). One watcher here rather than one per control,
 * and a value that changes only with the exclusions themselves.
 */
export function BreakdownExclusionProvider( {
  children
}: { children: React.ReactNode } ) {
  const {
    control
  } = useFormContext();
  const [
    {
      activeSlideIndex
    }
  ] = useSketch();
  const slideBase = activeSlideIndex === undefined ? "content" : `slides.${ activeSlideIndex }.content`;
  const shared = useWatch( {
    control,
    name: "content"
  } );
  const own = useWatch( {
    control,
    name: slideBase
  } );
  const playing = playingIn(
    own,
    slideBase
  ) ?? playingIn(
    shared,
    "content"
  );
  const signature = JSON.stringify( playing );
  const value = useMemo(
    () => JSON.parse( signature ) as PlayingBreakdown | null,
    [
      signature
    ]
  );

  return (
    <BreakdownContext.Provider value={ value }>
      {children}
    </BreakdownContext.Provider>
  );
}

/** The breakdown playing on the open slide, null when there is none. */
export function usePlayingBreakdown(): PlayingBreakdown | null {
  return useContext( BreakdownContext );
}

type Exclusion = {
  /** Every parameter this control stands for is left out. */
  isLeftOut: boolean;
  /** Built when the menu opens, from the values of that moment. */
  menuItems: () => FieldContextMenuAction[];
};

/**
 * What the breakdown makes of one sketch control, and the menu entries that
 * change it. Null when no breakdown plays, or when the field is not a sketch
 * parameter it can animate.
 */
export default function useBreakdownExclusion(
  fieldPath: string,
  value: unknown,
  label: string | undefined
): Exclusion | null {
  const playing = usePlayingBreakdown();
  const {
    getValues, setValue
  } = useFormContext();
  const [
    {
      sketchFormConfiguration
    }
  ] = useSketch();
  const match = /^((?:slides\.\d+\.)?sketch)\.(.+)$/.exec( fieldPath );
  const scope = match?.[ 1 ];
  const key = match?.[ 2 ];

  const write = useCallback(
    ( next: string[] ) => {
      if ( playing ) {
        setValue(
          playing.path,
          next,
          {
            shouldDirty: true,
            shouldValidate: true
          }
        );
      }
    },
    [
      playing,
      setValue
    ]
  );

  if ( !playing || !scope || !key ) {
    return null;
  }

  const paths = animatablePathsOf(
    key,
    value
  );

  if ( !paths.length ) {
    return null;
  }

  const entryFor = (
    entryKey: string, entryPaths: string[], leave: string, back: string
  ): FieldContextMenuAction => {
    const out = leftOut(
      entryPaths,
      playing.excludeKeys
    ) === "all";

    return {
      label: out ? back : leave,
      icon: out ? ListPlus : ListMinus,
      onClick: () => write( out
        ? putBack(
          playing.excludeKeys,
          entryPaths,
          collectAnimatableKeyPaths( {
            ...getValues( "sketch" ),
            ...getValues( scope )
          } )
        )
        : leaveOut(
          playing.excludeKeys,
          entryKey
        ) )
    };
  };

  const quoted = (
    text: string | undefined, fallback: string
  ) => `"${ plainLabel( text ) || fallback }"`;

  return {
    isLeftOut: leftOut(
      paths,
      playing.excludeKeys
    ) === "all",
    menuItems: () => {
      const own = quoted(
        label,
        key
      );
      const items = [
        entryFor(
          key,
          paths,
          `Leave ${ own } out of the breakdown`,
          `Put ${ own } back in the breakdown`
        )
      ];
      const groupKey = key.split( "." )[ 0 ];

      if ( groupKey !== key ) {
        const group = quoted(
          sketchFormConfiguration?.[ groupKey ]?.label,
          groupKey
        );

        items.push( entryFor(
          groupKey,
          animatablePathsOf(
            groupKey,
            getValues( `${ scope }.${ groupKey }` )
          ),
          `Leave all of ${ group } out`,
          `Put all of ${ group } back`
        ) );
      }

      return items;
    }
  };
}
