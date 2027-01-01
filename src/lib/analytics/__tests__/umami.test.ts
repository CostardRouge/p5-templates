type Umami = typeof import("../umami");

const track = jest.fn();

/** The module reads its switch at import, so each case loads it fresh, as a production build would. */
function load(referrer: string): Umami {
  jest.resetModules();
  process.env.NEXT_PUBLIC_UMAMI_DEV = "true";
  Object.assign(globalThis, {
    window: { umami: { track } },
    document: { referrer, title: "A sketch" },
  });

  return require("../umami");
}

afterEach(() => {
  track.mockClear();
  delete process.env.NEXT_PUBLIC_UMAMI_DEV;
  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "document");
});

describe("isLocalReferrer", () => {
  it.each([
    "http://localhost:4321/",
    "http://site.localhost/",
    "http://127.0.0.1:8787/motion/",
    "http://[::1]:3000/",
    "http://192.168.1.20:4321/",
    "http://10.0.0.4/",
    "http://172.20.0.2/",
    "http://macbook.local:3000/",
  ])("recognises %s", (referrer) => {
    expect(load("").isLocalReferrer(referrer)).toBe(true);
  });

  it.each([
    "",
    "not a url",
    "https://steevepommier.com/",
    "https://p5.steeve.website/sketches",
    "https://localhost.example.com/",
    "https://mylocalhost/",
    "https://10.example.com/",
    "http://172.32.0.1/",
    "https://www.google.com/search?q=localhost",
  ])("lets %p through", (referrer) => {
    expect(load("").isLocalReferrer(referrer)).toBe(false);
  });
});

describe("trackPageview", () => {
  it("counts an embed framed by a public site", () => {
    load("https://steevepommier.com/").trackPageview("/embed/p5/braid/braid-v3-chainmail");

    expect(track).toHaveBeenCalledTimes(1);
  });

  it("sends nothing from a document a local page framed, on later views either", () => {
    const { trackPageview } = load("http://localhost:4321/");

    trackPageview("/embed/p5/braid/braid-v3-chainmail");
    trackPageview("/sketches", "https://p5.steeve.website/embed/p5/braid/braid-v3-chainmail");

    expect(track).not.toHaveBeenCalled();
  });
});
