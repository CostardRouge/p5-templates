import { createCommandRegistry } from "../../../../scripts/mcp/registry.ts";
import { carouselCommands } from "../commands/carouselCommands";
import { fakeHandles } from "./fakeHandles";

describe("carousel.build", () => {
  it("refuses a kind the open sketch does not make, and an unknown pick", async () => {
    const fake = fakeHandles({
      name: "voronoi-v1-cells",
      sketch: {},
    });
    const registry = createCommandRegistry();

    registry.register(carouselCommands(fake.handles));

    await expect(registry.execute("carousel.build", { kind: "month" })).rejects.toThrow(/this sketch makes: steps/);
    await expect(
      registry.execute("carousel.build", {
        kind: "steps",
        picks: { colour: "red" },
      }),
    ).rejects.toThrow(/no pick "colour"/);
    expect(fake.calls).not.toContain("import");
  });
});
