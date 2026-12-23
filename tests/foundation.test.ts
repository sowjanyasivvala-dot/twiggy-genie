import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Twiggy Genie foundation", () => {
  it("configures TypeScript strict mode and the @/* path alias", () => {
    const tsconfigPath = path.resolve(process.cwd(), "tsconfig.json");
    const raw = fs.readFileSync(tsconfigPath, "utf-8");
    const tsconfig = JSON.parse(raw) as {
      compilerOptions?: {
        strict?: boolean;
        paths?: Record<string, string[]>;
      };
    };

    expect(tsconfig.compilerOptions?.strict).toBe(true);
    expect(tsconfig.compilerOptions?.paths?.["@/*"]).toEqual(["./src/*"]);
  });
});
