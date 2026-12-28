import { packEmbedInteractive, unpackEmbedInteractive } from "@/lib/embedInteractive";
import { buildEmbedHash, parseEmbedHash } from "@/lib/embedOptions";
import { inertInteractionFormValues } from "@/p5/utils/interaction/formValues.js";

const wave = (target: string, extra: Record<string, unknown> = {}) => ({
  id: `6f1c0b52-${target}`,
  source: "oscillator",
  target,
  kind: "continuous",
  oscillator: {
    wave: "sine",
    cycles: 1,
    phase: 0,
  },
  mapping: {
    min: 0,
    max: 10,
  },
  enabled: true,
  ...extra,
});

/** Through the URL and back, as the embed receives it. */
function travel(interactive: Record<string, unknown> | undefined, shipped?: unknown) {
  const hash = buildEmbedHash({}, [], {
    interactive: packEmbedInteractive(interactive, shipped),
  });

  return unpackEmbedInteractive(parseEmbedHash(hash).interactive, undefined) as {
    bindings: any;
    interaction: any;
  };
}

describe("embedInteractive", () => {
  it("brings every playing modulation to the embed, with short unique ids", () => {
    const { bindings, interaction } = travel({
      bindings: [wave("noise.seed"), wave("grid.rows"), wave("grid.rows", { blend: "add" })],
    });

    expect(bindings).toEqual([
      wave("noise.seed", { id: "b0" }),
      wave("grid.rows", { id: "b1" }),
      wave("grid.rows", { id: "b2", blend: "add" }),
    ]);
    expect(interaction).toBeUndefined();
  });

  it("leaves muted layers out, and says nothing when nothing plays", () => {
    expect(
      travel({
        bindings: [wave("a", { enabled: false }), wave("b")],
      }).bindings.map((b: any) => b.target),
    ).toEqual(["b"]);
    expect(packEmbedInteractive(undefined)).toBeNull();
    expect(
      packEmbedInteractive({
        bindings: [wave("a", { enabled: false })],
      }),
    ).toBeNull();
  });

  it("does not repeat the list a sketch ships with, but does send its removal", () => {
    const shipped = [wave("radius")];

    expect(packEmbedInteractive(undefined, shipped)).toBeNull();
    expect(
      packEmbedInteractive(
        {
          bindings: shipped,
        },
        shipped,
      ),
    ).toBeNull();
    expect(
      travel(
        {
          bindings: [],
        },
        shipped,
      ).bindings,
    ).toEqual([]);
  });

  it("rebuilds the whole interaction block from its delta, without the device of the sharer", () => {
    const interaction = inertInteractionFormValues();

    interaction.enabled = true;
    interaction.audio.enabled = true;
    interaction.audio.smoothing = 0.3;
    interaction.audio.deviceId = "my-own-microphone";

    const packed = packEmbedInteractive({
      bindings: [wave("a", { source: "audio.level" })],
      interaction,
    });

    expect(packed?.interaction).toEqual({
      enabled: true,
      audio: {
        enabled: true,
        smoothing: 0.3,
      },
    });
    interaction.audio.deviceId = "";
    expect(unpackEmbedInteractive(packed, undefined).interaction).toEqual(interaction);
  });

  it("falls back to the sketch's own namespace, both keys always present", () => {
    const base = {
      bindings: [wave("a")],
    };

    expect(unpackEmbedInteractive(null, base)).toEqual({
      bindings: base.bindings,
      interaction: undefined,
    });
    expect(Object.keys(unpackEmbedInteractive(null, undefined))).toEqual(["bindings", "interaction"]);
    // A mangled list never reaches the resolver.
    expect(
      unpackEmbedInteractive(
        {
          bindings: [null, "x", wave("a")],
        },
        undefined,
      ).bindings,
    ).toHaveLength(1);
  });
});
