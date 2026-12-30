import express, { type Express } from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { isAllowedApiRequestOrigin, isAllowedOrigin } from "./lib/originPolicy";
import { recordApiError } from "./lib/errorMonitoring";
import { apiMetricsMiddleware } from "./lib/apiMonitoring";
import { apiRouteLabel } from "./lib/apiMetricPolicy";
import { canonicalRedirectForHost } from "./lib/canonicalDomain";
import { apiWriteRateLimit } from "./middlewares/apiWriteRateLimit";
import { firebaseAuthMiddleware } from "./middlewares/firebaseAuth";
import { publicDataRateLimit } from "./middlewares/publicDataRateLimit";

const app: Express = express();

const isProduction = process.env.NODE_ENV === "production";
const OFFLINE_PUBLIC_API_PATHS = [
  /^\/api\/areas$/,
  /^\/api\/areas\/[a-z0-9-]+$/i,
  /^\/api\/content\/[a-z0-9-]+$/i,
  /^\/api\/announcements$/,
  /^\/api\/site-settings$/,
  /^\/api\/hotel-card-overrides$/,
  /^\/api\/metro\/lines$/,
  /^\/api\/metro\/timetable$/,
  /^\/api\/maps\/places$/,
  /^\/api\/reviews\/summary$/,
];
app.disable("x-powered-by");
app.set("trust proxy", 1);
if (process.env.API_ONLY_MODE !== "true") {
  app.use((req, res, next) => {
    const redirectUrl = canonicalRedirectForHost(
      req.hostname,
      req.originalUrl,
      isProduction,
    );
    if (!redirectUrl) {
      next();
      return;
    }
    res.redirect(308, redirectUrl);
  });
}

app.use(helmet({
  contentSecurityPolicy: {
    reportOnly: true,
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
      scriptSrc: [
        "'self'",
        "'unsafe-inline'",
        "'unsafe-eval'",
        "https://maps.googleapis.com",
        "https://checkout.razorpay.com",
      ],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      connectSrc: [
        "'self'",
        "https://api.mapbox.com",
        "https://events.mapbox.com",
        "https://maps.googleapis.com",
        "https://*.googleapis.com",
        "https://api.razorpay.com",
        "https://checkout.razorpay.com",
        "wss:",
      ],
      frameSrc: [
        "'self'",
        "https://accounts.google.com",
        "https://checkout.razorpay.com",
        "https://api.razorpay.com",
      ],
      workerSrc: ["'self'", "blob:"],
      mediaSrc: ["'self'", "blob:", "https:"],
      upgradeInsecureRequests: isProduction ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  crossOriginResourcePolicy: false,
  hsts: isProduction ? undefined : false,
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
}));

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(apiMetricsMiddleware);
app.use((req, res, next) => {
  const isApiRequest = req.path.startsWith("/api/");
  res.once("finish", () => {
    if (!isApiRequest || res.statusCode < 500) return;
    const routePattern = apiRouteLabel(req.route?.path);
    void recordApiError({
      method: req.method,
      route: routePattern,
      statusCode: res.statusCode,
      requestId: String(req.id ?? ""),
    }).catch((error: unknown) => {
      req.log.error({ err: error }, "Could not persist API error event");
    });
  });
  next();
});
// Razorpay signs the original bytes. This parser must run before express.json().
app.use(
  "/api/payments/razorpay/webhook",
  express.raw({ type: "application/json", limit: "256kb" }),
);

app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }
    callback(null, isAllowedOrigin(origin));
  },
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  maxAge: 600,
}));
app.use("/api", (req, res, next) => {
  if (req.path === "/payments/razorpay/webhook") {
    next();
    return;
  }
  if (!isAllowedApiRequestOrigin(
    req.method,
    req.get("origin"),
    req.get("sec-fetch-site"),
  )) {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
});
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});
app.use("/api", (req, res, next) => {
  const requestPath = new URL(req.originalUrl, "http://localhost").pathname;
  if (
    req.method === "GET"
    && OFFLINE_PUBLIC_API_PATHS.some((pattern) => pattern.test(requestPath))
  ) {
    res.setHeader("X-Offline-Cacheable", "public");
  }
  next();
});
app.use(express.json({ limit: "256kb" }));
app.use(express.urlencoded({ extended: false, limit: "32kb" }));
app.use(cookieParser());
app.use(firebaseAuthMiddleware);

app.use("/api", publicDataRateLimit);
app.use("/api", apiWriteRateLimit);
app.use("/api", router);
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

const webAssetDirectory = process.env.WEB_ASSET_DIR?.trim();
if (webAssetDirectory) {
  const webRoot = path.resolve(webAssetDirectory);
  const webIndex = path.join(webRoot, "index.html");
  if (!existsSync(webIndex)) {
    throw new Error(`WEB_ASSET_DIR does not contain an index.html file: ${webRoot}`);
  }

  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }
    const routeIndex = path.resolve(webRoot, `.${req.path}`, "index.html");
    if (
      routeIndex !== webIndex
      && !routeIndex.startsWith(`${webRoot}${path.sep}`)
    ) {
      next();
      return;
    }
    if (!existsSync(routeIndex)) {
      next();
      return;
    }
    res.sendFile(routeIndex, (error) => {
      if (error) next(error);
    });
  });
  app.use(express.static(webRoot, {
    index: "index.html",
    fallthrough: true,
    redirect: false,
  }));
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }
    res.sendFile(webIndex, (error) => {
      if (error) next(error);
    });
  });
}

app.use((error: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const status =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 600
      ? error.status
      : 500;
  req.log.error({ err: error, status }, "Unhandled API request error");
  res.status(status).json({
    error:
      status === 413
        ? "Request body is too large."
        : status === 400
          ? "Invalid request."
          : "The request could not be completed.",
  });
});

export default app;
