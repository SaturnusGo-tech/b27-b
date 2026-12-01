import "reflect-metadata";

import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app/app.module";
import { bootstrapEnvironment } from "./shared/config/bootstrap/bootstrap-environment";
import { configureNodeDnsResultOrder } from "./shared/network/configure-node-dns-result-order";

configureNodeDnsResultOrder();

async function bootstrapWorker(): Promise<void> {
  await bootstrapEnvironment();

  const app = await NestFactory.createApplicationContext(AppModule, {
    bufferLogs: true,
  });

  Logger.log(
    "Sova analysis worker application context is running",
    "WorkerBootstrap",
  );

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    Logger.log(`Received ${signal}; closing worker context`, "WorkerBootstrap");
    await app.close();
    process.exitCode = 0;
  };

  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });
}

void bootstrapWorker();
