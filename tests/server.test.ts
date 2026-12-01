import { spawn } from "node:child_process";
import { createServer } from "node:http";

describe("HTTP server startup", () => {
  it("reports a safe startup error when the configured port is in use", async () => {
    const occupiedServer = createServer();
    await new Promise<void>((resolve, reject) => {
      occupiedServer.once("error", reject);
      occupiedServer.listen(0, resolve);
    });

    try {
      const address = occupiedServer.address();
      if (address === null || typeof address === "string") {
        throw new Error("Expected an internet socket address");
      }

      const result = await new Promise<{
        exitCode: number | null;
        standardError: string;
      }>((resolve, reject) => {
        const child = spawn(
          process.execPath,
          ["node_modules/tsx/dist/cli.mjs", "src/server.ts"],
          {
            cwd: process.cwd(),
            env: { ...process.env, PORT: String(address.port) },
            stdio: ["ignore", "ignore", "pipe"],
          },
        );
        let standardError = "";

        child.stderr.on("data", (chunk: Buffer) => {
          standardError += chunk.toString();
        });
        const startupTimeout = setTimeout(() => {
          child.kill();
          reject(new Error("Server startup process did not exit"));
        }, 4_000);

        child.once("error", (error) => {
          clearTimeout(startupTimeout);
          reject(error);
        });
        child.once("exit", (exitCode) => {
          clearTimeout(startupTimeout);
          resolve({ exitCode, standardError });
        });
      });

      expect(result.exitCode).toBe(1);
      expect(result.standardError).toContain(
        "PayFlow could not start the HTTP server.",
      );
      expect(result.standardError).not.toContain("EADDRINUSE");
    } finally {
      await new Promise<void>((resolve, reject) => {
        occupiedServer.close((error) => {
          if (error !== undefined) {
            reject(error);
            return;
          }
          resolve();
        });
      });
    }
  }, 7_000);
});
