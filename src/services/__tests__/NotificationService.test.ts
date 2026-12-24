import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { prisma } from "@/lib/connections/prisma";
import type { NotificationService as NotificationServiceClass } from "@/services/NotificationService";

/**
 * What `web-push` really exports, name → `typeof`, asked of Node itself.
 * Jest cannot load the package (ESM only since 4.0.0) and its types are a
 * separate, older package, so neither says what an import gets at run time.
 * No network: the module is only imported, in a child process.
 */
function realWebPushExports(): Record<string, string> {
  const script =
    'import * as m from "web-push";' +
    "process.stdout.write( JSON.stringify( Object.fromEntries( Object.entries( m ).map( ( [ k, v ] ) => [ k, typeof v ] ) ) ) );";

  return JSON.parse(
    execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: process.cwd(),
      encoding: "utf8",
    }),
  );
}

// The mock is BUILT from the real export list, as an ES module namespace: a
// hand-written `default: { … }` is what let a default import pass here while
// it was `undefined` in the Next build (web-push 3 → 4).
jest.mock("web-push", () => ({
  __esModule: true,
  ...Object.fromEntries(
    Object.entries(realWebPushExports()).map(([name, kind]) => [name, kind === "function" ? jest.fn() : {}]),
  ),
}));

jest.mock("@/lib/connections/prisma", () => ({
  prisma: {
    pushSubscription: {
      upsert: jest.fn().mockResolvedValue({}),
      findMany: jest.fn(),
      delete: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({}),
    },
  },
}));

const webpush = jest.requireMock<Record<string, jest.Mock>>("web-push");
const mockedSend = webpush.sendNotification;
const subscriptions = prisma.pushSubscription as unknown as Record<string, jest.Mock>;

const KEYS = {
  p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "tBHItJI5svbpez7KI4CCXg",
};

function row(id: string, endpoint: string) {
  return {
    id,
    endpoint,
    p256dh: KEYS.p256dh,
    auth: KEYS.auth,
  };
}

const VAPID_ENV = {
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "test-public-key",
  VAPID_PRIVATE_KEY: "test-private-key",
};

/** The names a source file asks `web-push` for; a default import is "default". */
function webPushNamesAskedBy(source: string): string[] {
  const names: string[] = [];

  for (const [, clause] of source.matchAll(/import\s+(?!type\b)([\w$\s{},*]+?)\s+from\s+["']web-push["']/g)) {
    const namespace = clause.match(/\*\s+as\s+([\w$]+)/)?.[1];
    const named = clause.match(/\{([^}]*)\}/)?.[1] ?? "";

    if (namespace) {
      for (const [, member] of source.matchAll(new RegExp(`\\b${namespace}\\.([\\w$]+)`, "g"))) {
        names.push(member);
      }
    }

    for (const specifier of named.split(",").map((part) => part.trim())) {
      if (specifier && !specifier.startsWith("type ")) {
        names.push(specifier.split(/\s+as\s+/)[0]);
      }
    }

    if (
      clause
        .replace(/\{[^}]*\}/, "")
        .replace(/\*\s+as\s+[\w$]+/, "")
        .replace(/,/g, "")
        .trim()
    ) {
      names.push("default");
    }
  }

  return names;
}

function sourceFilesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      return entry.name === "node_modules" || entry.name === "generated" ? [] : sourceFilesUnder(path);
    }

    return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name) ? [path] : [];
  });
}

describe("web-push imports", () => {
  it("ask only for names the installed web-push exports", () => {
    const real = realWebPushExports();
    const asked = ["src", "scripts"]
      .flatMap(sourceFilesUnder)
      .map((file) => ({ file, names: webPushNamesAskedBy(readFileSync(file, "utf8")) }))
      .filter(({ names }) => names.length > 0);

    // Not vacuous: the service and the key generator are both found.
    expect(asked.map(({ file }) => file)).toEqual(
      expect.arrayContaining([
        join("src", "services", "NotificationService.ts"),
        join("scripts", "generate-vapid-keys.mjs"),
      ]),
    );
    expect(
      asked.flatMap(({ file, names }) => names.filter((name) => !(name in real)).map((name) => `${file}: ${name}`)),
    ).toEqual([]);
  });
});

describe("NotificationService", () => {
  let service: NotificationServiceClass;
  let vapidCallsAtLoad: unknown[][];
  const backendRecording = process.env.BACKEND_RECORDING;
  const savedVapid = Object.fromEntries(Object.keys(VAPID_ENV).map((key) => [key, process.env[key]]));

  // Loaded WITH the VAPID keys set, as on a machine that has them: the module
  // calls web-push at import time only then, and CI has none.
  beforeAll(async () => {
    Object.assign(process.env, VAPID_ENV);

    const { NotificationService } = await import("@/services/NotificationService");

    service = NotificationService.getInstance();
    vapidCallsAtLoad = [...webpush.setVapidDetails.mock.calls];
  });

  afterAll(() => {
    for (const [key, value] of Object.entries(savedVapid)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it("hands the VAPID keys to web-push when the module loads", () => {
    expect(vapidCallsAtLoad).toEqual([
      [expect.any(String), VAPID_ENV.NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_ENV.VAPID_PRIVATE_KEY],
    ]);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.BACKEND_RECORDING = "true";
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.BACKEND_RECORDING = backendRecording;
    jest.restoreAllMocks();
  });

  describe("storeSubscription", () => {
    it("stores a browser push-service subscription", async () => {
      await service.storeSubscription({
        endpoint: "https://fcm.googleapis.com/fcm/send/x",
        keys: KEYS,
      });

      expect(subscriptions.upsert).toHaveBeenCalledTimes(1);
    });

    it.each([["https://minio:9000/recordings"], ["https://10.0.0.1:6379/x"], ["http://fcm.googleapis.com/fcm/send/x"]])(
      "refuses %s without storing it — the server would POST there on every job",
      async (endpoint) => {
        await expect(
          service.storeSubscription({
            endpoint,
            keys: KEYS,
          }),
        ).rejects.toThrow("Invalid push subscription");
        expect(subscriptions.upsert).not.toHaveBeenCalled();
      },
    );
  });

  describe("sendNotificationToAll", () => {
    it("skips stored endpoints that are not push services, and deletes the ones the service says are gone", async () => {
      subscriptions.findMany.mockResolvedValue([
        row("ok", "https://fcm.googleapis.com/fcm/send/ok"),
        row("gone", "https://updates.push.services.mozilla.com/wpush/v2/gone"),
        row("internal", "https://minio:9000/x"),
      ]);
      mockedSend.mockImplementation(async (subscription: { endpoint: string }) => {
        if (subscription.endpoint.endsWith("/gone")) {
          throw Object.assign(new Error("Received unexpected response code"), {
            statusCode: 410,
          });
        }

        return {
          statusCode: 201,
        };
      });

      await service.sendNotificationToAll({
        title: "Done",
        body: "Recording finished",
      });

      expect(mockedSend.mock.calls.map((call) => call[0].endpoint)).toEqual([
        "https://fcm.googleapis.com/fcm/send/ok",
        "https://updates.push.services.mozilla.com/wpush/v2/gone",
      ]);
      expect(mockedSend.mock.calls[0][2]).toEqual(
        expect.objectContaining({
          timeout: expect.any(Number),
        }),
      );
      expect(subscriptions.delete).toHaveBeenCalledWith({
        where: {
          id: "gone",
        },
      });
      expect(subscriptions.delete).toHaveBeenCalledTimes(1);
    });
  });
});
