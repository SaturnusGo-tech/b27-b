import "reflect-metadata";

import { Logger, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { json, urlencoded, type NextFunction, type Request, type Response } from "express";

import { AppModule } from "./app/app.module";
import { bootstrapEnvironment } from "./shared/config/bootstrap/bootstrap-environment";
import { AppConfigService } from "./shared/config/services/app-config/app-config.service";
import { AppExceptionFilter } from "./shared/errors/filters/app-exception/app-exception.filter";
import { configureNodeDnsResultOrder } from "./shared/network/configure-node-dns-result-order";

configureNodeDnsResultOrder();

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

const rateLimitBuckets = new Map<string, RateLimitBucket>();

async function bootstrap(): Promise<void> {
  await bootstrapEnvironment();

  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    bufferLogs: true,
  });
  const config = app.get(AppConfigService);

  (
    app.getHttpAdapter().getInstance() as {
      set(name: string, value: number): void;
    }
  ).set("trust proxy", config.security.trustProxyHops);
  app.use(json({ limit: config.security.requestBodyLimit }));
  app.use(urlencoded({ extended: false, limit: config.security.requestBodyLimit }));
  app.use(securityHeaders(config));

  if (config.security.rateLimitEnabled) {
    app.use(rateLimit(config));
  }

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
    }),
  );

  app.useGlobalFilters(app.get(AppExceptionFilter));

  const corsOrigins = config.corsAllowedOrigins;

  if (corsOrigins.length > 0) {
    app.enableCors({
      origin: corsOrigins,
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-Sova-Remote-Run-Token",
        "Last-Event-ID",
        "X-Request-ID",
        "X-Correlation-ID",
      ],
      exposedHeaders: ["X-Request-ID", "X-Correlation-ID"],
      maxAge: 86_400,
    });
  }

  await app.listen(config.port, "0.0.0.0");

  Logger.log(
    `Sova analysis API listening on 0.0.0.0:${config.port}`,
    "Bootstrap",
  );
}

void bootstrap();

function securityHeaders(config: AppConfigService) {
  return (_request: Request, response: Response, next: NextFunction): void => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    response.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    );

    if (config.security.cspEnabled) {
      response.setHeader(
        "Content-Security-Policy",
        [
          "default-src 'self'",
          "base-uri 'self'",
          "object-src 'none'",
          "frame-ancestors 'none'",
          "form-action 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https:",
          "font-src 'self' data:",
          "connect-src 'self' https:",
          "frame-src 'self'",
        ].join("; "),
      );
    }

    if (config.runtime.production && config.security.hstsEnabled) {
      response.setHeader(
        "Strict-Transport-Security",
        `max-age=${config.security.hstsMaxAgeSeconds}; includeSubDomains`,
      );
    }

    next();
  };
}

function rateLimit(config: AppConfigService) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = [
      request.ip || request.socket.remoteAddress || "unknown",
      request.method,
      request.path,
    ].join("|");
    const current = rateLimitBuckets.get(key);
    const bucket =
      current && current.resetAt > now
        ? current
        : { count: 0, resetAt: now + config.security.rateLimitWindowMs };

    bucket.count += 1;
    rateLimitBuckets.set(key, bucket);

    if (bucket.count > config.security.rateLimitMaxRequests) {
      response.setHeader("Retry-After", String(Math.ceil((bucket.resetAt - now) / 1000)));
      response.status(429).json({
        code: "REQUEST_RATE_LIMITED",
        message: "Too many requests",
      });
      return;
    }

    if (rateLimitBuckets.size > 10_000) {
      for (const [bucketKey, value] of rateLimitBuckets) {
        if (value.resetAt <= now) {
          rateLimitBuckets.delete(bucketKey);
        }
      }
    }

    next();
  };
}
