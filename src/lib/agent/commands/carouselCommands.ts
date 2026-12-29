/**
 * Carousels from the tab: the filmstrip's « Make a carousel », for an agent.
 * The builder is the dialog's own (`src/lib/carousel/carousel.ts`), so both
 * make the same slides and refuse for the same reasons.
 */
import { CommandError, isRecord, type CommandSpec } from "../../../../scripts/mcp/registry.ts";
import {
  buildCarousel,
  carouselChoices,
  defaultPicks,
  kindsOf,
  CAROUSEL_KINDS,
  RECAP_KINDS,
  type CarouselKind,
  type CarouselPicks,
} from "../../carousel/carousel";
import { readCarouselInput } from "../../carousel/readInput";
import type { StudioHandles } from "../handles";

export function carouselCommands(h: StudioHandles): CommandSpec[] {
  const input = () => {
    const document = h.getValues();

    return readCarouselInput(
      h.engineId,
      h.sketchId,
      isRecord(document) ? document : {},
      h.formConfiguration,
      h.activeSlide(),
    );
  };

  return [
    {
      id: "carousel.options",
      title: "What a carousel can be made of",
      description:
        "The kinds of carousel the open sketch can make, each with the picks it starts from, and the controls, sliders and palettes those picks may name. Read it before carousel.build. Changes nothing.",
      run: () => {
        const from = input();
        const choices = carouselChoices(from.configuration, from.values);

        return {
          kinds: Object.fromEntries(
            kindsOf(from.document.name).map((kind) => [kind, defaultPicks(kind, choices, from)]),
          ),
          ...choices,
        };
      },
    },
    {
      id: "carousel.build",
      title: "Make a carousel",
      description:
        "Turn the open sketch into a carousel: steps (a control comes in on each slide), slider (one value moved), palettes, sheet (the loop as a contact sheet, then one frame), panorama (one frame over several slides); on recap-v2-slices: family, month or year. place puts every band at the bottom or the top of the picture. The cover of steps goes through them in one loop: opening says how (reels: rush, faster and faster; cut, swipe, fade, scan, iris, luma, ripple, dip, flash; window: in a window on their blur; strips, grid, thumbs: all at once; split: the start wiped over the result; grow: one morphing into the other; result: the result alone), opensOn its first image (result or start), words whose words its band says (steps or fixed), seconds its loop; all of it stays editable in the slide. It closes on a signed slide unless end is false (by default the piece small on its own blur with a QR code bottom-right; on a recap, the latest sketches and no code): ending says what it shows (wall: the latest sketches travelling right to left, grid: the same filling tile by tile, signature: the piece soft, thumbnail: the piece small on its own blur, replay: the slides again in that window, next: two other sketches, code: a QR code to the sketch) and qr puts a QR code to the sketch on it (none, top, center, top-left, top-right, bottom-left, bottom-right). It REPLACES the slides of this tab's document (one undo brings them back); pass discard: true when there are changes that are not saved. Nothing is exported or sent.",
      params: {
        kind: {
          type: "string",
          description: "Which carousel",
          enum: [...CAROUSEL_KINDS, ...RECAP_KINDS],
        },
        picks: {
          type: "object",
          description:
            'What to change of the kind\'s own picks (carousel.options lists them), e.g. { "slider": "peaks.spikeLengthMax", "from": 0, "to": 600 }',
          optional: true,
        },
        discard: {
          type: "boolean",
          description: "Leave this tab's unsaved changes behind",
          optional: true,
        },
      },
      run: (params) => {
        const kind = params.kind as CarouselKind;
        const from = input();
        const kinds = kindsOf(from.document.name);

        if (!kinds.includes(kind)) {
          throw new CommandError("invalid", `this sketch makes: ${kinds.join(", ")}`);
        }

        const picks = defaultPicks(kind, carouselChoices(from.configuration, from.values), from);
        const asked = isRecord(params.picks) ? params.picks : {};

        for (const [key, value] of Object.entries(asked)) {
          const own = picks[key as keyof CarouselPicks];

          if (own === undefined) {
            throw new CommandError("invalid", `no pick "${key}" — known: ${Object.keys(picks).join(", ")}`);
          }
          if (typeof own !== typeof value || Array.isArray(own) !== Array.isArray(value)) {
            throw new CommandError("invalid", `"${key}" takes ${Array.isArray(own) ? "a list" : `a ${typeof own}`}`);
          }
        }

        const built = buildCarousel(
          kind,
          {
            ...picks,
            ...asked,
          },
          from,
        );

        if (!built.ok) {
          throw new CommandError("invalid", built.reason);
        }
        if (h.history.canUndo() && !params.discard) {
          throw new CommandError(
            "invalid",
            "this tab has changes that are not saved — a carousel replaces its slides; pass discard: true to go anyway",
          );
        }

        const applied = h.gallery.importDocument(built.document);

        if (!applied.ok) {
          throw new CommandError("failed", `the carousel could not be made: ${applied.reason}`);
        }

        return {
          sketch: h.sketchId,
          slides: (built.document.slides as { name: string }[]).map((slide) => slide.name),
        };
      },
    },
  ];
}
