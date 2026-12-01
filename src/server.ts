import { z } from "zod";
import { createApp } from "./app";

const portSchema = z.coerce.number().int().min(1).max(65_535);

function startServer(): void {
  const portResult = portSchema.safeParse(process.env.PORT ?? 3000);

  if (!portResult.success) {
    process.stderr.write("PORT must be an integer between 1 and 65535.\n");
    process.exitCode = 1;
    return;
  }

  const server = createApp().listen(portResult.data, () => {
    process.stdout.write(`PayFlow listening on port ${portResult.data}\n`);
  });

  server.on("error", () => {
    process.stderr.write("PayFlow could not start the HTTP server.\n");
    process.exitCode = 1;
  });
}

if (require.main === module) {
  startServer();
}
