import fs from "node:fs";
import path from "node:path";

if (typeof globalThis.window === "undefined") {
  const storage = new Map<string, string>();
  const ls = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => { storage.set(k, String(v)); },
    removeItem: (k: string) => { storage.delete(k); },
    clear: () => { storage.clear(); },
  };
  (globalThis as unknown as Record<string, unknown>).localStorage = ls;
  (globalThis as unknown as Record<string, unknown>).window = {
    location: { hostname: "127.0.0.1", host: "127.0.0.1:18088", protocol: "http:" },
    localStorage: ls,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  };

  const origFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith("/")) {
      const cleanPath = url.split("?")[0];
      const diskPath = path.resolve(process.cwd(), "public", cleanPath.replace(/^\/+/, ""));
      if (fs.existsSync(diskPath)) {
        const body = fs.readFileSync(diskPath);
        return new Response(body, { status: 200 });
      }
      return origFetch(`http://127.0.0.1:18088${url}`, init);
    }
    return origFetch(input, init);
  }) as typeof fetch;
}

if (typeof (globalThis as unknown as Record<string, unknown>).Audio === "undefined") {
  (globalThis as unknown as Record<string, unknown>).Audio = class MockAudio {
    src = "";
    volume = 1;
    loop = false;
    currentTime = 0;
    paused = true;
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    load() {}
    addEventListener() {}
    removeEventListener() {}
    setAttribute() {}
    removeAttribute() {}
    remove() {}
  };
}

if (typeof globalThis.requestAnimationFrame === 'undefined') {
  (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0) as unknown as number;
  (globalThis as any).cancelAnimationFrame = (id: number) => clearTimeout(id);
}
