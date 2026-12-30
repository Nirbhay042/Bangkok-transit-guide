import { createServer, request as httpRequest, type Server } from "node:http";
import { pipeline } from "node:stream/promises";
import type { Writable } from "node:stream";
import { loadAwsRuntimeSecrets } from "./lib/awsRuntimeSecrets";

type ApiGatewayRestEvent = {
  body?: string | null;
  headers?: Record<string, string | undefined>;
  httpMethod: string;
  isBase64Encoded?: boolean;
  multiValueHeaders?: Record<string, string[] | undefined>;
  multiValueQueryStringParameters?: Record<string, string[] | undefined> | null;
  path?: string;
  pathParameters?: { proxy?: string | null } | null;
  queryStringParameters?: Record<string, string | undefined> | null;
  requestContext?: {
    identity?: { sourceIp?: string };
    requestId?: string;
    stage?: string;
  };
};

type LambdaContext = {
  callbackWaitsForEmptyEventLoop?: boolean;
};

type LambdaRuntime = {
  HttpResponseStream: {
    from(
      stream: Writable,
      metadata: { statusCode: number; headers: Record<string, string | string[]> },
    ): Writable;
  };
  streamifyResponse(
    handler: (
      event: ApiGatewayRestEvent,
      responseStream: Writable,
      context: LambdaContext,
    ) => Promise<void>,
  ): (
    event: ApiGatewayRestEvent,
    responseStream: Writable,
    context: LambdaContext,
  ) => Promise<void>;
};

const lambdaRuntime = (globalThis as typeof globalThis & {
  awslambda?: LambdaRuntime;
}).awslambda;
const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

let runtimeReady: Promise<void> | undefined;
let appServer: Server | undefined;
let appPort: number | undefined;
let recordRuntimeStart: (() => void) | undefined;
let flushMetrics: (() => Promise<void>) | undefined;

async function initializeApi(): Promise<void> {
  await loadAwsRuntimeSecrets();
  process.env.API_ONLY_MODE = "true";

  const [appModule, monitoringModule] = await Promise.all([
    import("./app"),
    import("./lib/apiMonitoring"),
  ]);
  recordRuntimeStart = monitoringModule.recordApiRuntimeStart;
  flushMetrics = monitoringModule.flushApiMetrics;
  recordRuntimeStart();
  appServer = createServer(appModule.default);

  await new Promise<void>((resolve, reject) => {
    const server = appServer;
    if (!server) {
      reject(new Error("The Express API server could not be initialized."));
      return;
    }
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("The Express API server did not bind to a TCP port."));
        return;
      }
      appPort = address.port;
      resolve();
    });
  });
}

async function ensureRuntimeReady(): Promise<void> {
  runtimeReady ??= initializeApi();
  await runtimeReady;
}

function getRequestPath(event: ApiGatewayRestEvent): string {
  let path = event.path || `/${event.pathParameters?.proxy ?? ""}`;
  const stage = event.requestContext?.stage;
  if (stage && stage !== "$default") {
    const stagePrefix = `/${stage}`;
    if (path === stagePrefix) path = "/";
    else if (path.startsWith(`${stagePrefix}/`)) path = path.slice(stagePrefix.length);
  }

  const query = new URLSearchParams();
  const multiValue = event.multiValueQueryStringParameters;
  if (multiValue) {
    for (const [key, values] of Object.entries(multiValue)) {
      for (const value of values ?? []) query.append(key, value);
    }
  } else {
    for (const [key, value] of Object.entries(event.queryStringParameters ?? {})) {
      if (value !== undefined) query.append(key, value);
    }
  }
  const queryString = query.toString();
  return `${path.startsWith("/") ? path : `/${path}`}${queryString ? `?${queryString}` : ""}`;
}

function getRequestHeaders(event: ApiGatewayRestEvent, body: Buffer): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(event.headers ?? {})) {
    if (value !== undefined && key.toLowerCase() !== "host") {
      headers[key.toLowerCase()] = value;
    }
  }
  for (const [key, values] of Object.entries(event.multiValueHeaders ?? {})) {
    if (key.toLowerCase() === "host" || !values?.length) continue;
    headers[key.toLowerCase()] = key.toLowerCase() === "cookie"
      ? values.join("; ")
      : values.join(", ");
  }

  delete headers.connection;
  delete headers["content-length"];
  delete headers["transfer-encoding"];
  headers["x-forwarded-host"] ??= event.headers?.host ?? "execute-api.amazonaws.com";
  headers["x-forwarded-proto"] = "https";
  if (event.requestContext?.identity?.sourceIp) {
    headers["x-forwarded-for"] = event.requestContext.identity.sourceIp;
  }
  if (event.requestContext?.requestId) {
    headers["x-amzn-requestid"] = event.requestContext.requestId;
  }
  if (body.length > 0) headers["content-length"] = String(body.length);
  return headers;
}

function getRequestBody(event: ApiGatewayRestEvent): Buffer {
  if (!event.body) return Buffer.alloc(0);
  return event.isBase64Encoded
    ? Buffer.from(event.body, "base64")
    : Buffer.from(event.body, "utf8");
}

function getResponseHeaders(
  headers: Record<string, string | string[] | number | undefined>,
): Record<string, string | string[]> {
  const result: Record<string, string | string[]> = {};
  for (const [key, value] of Object.entries(headers)) {
    const normalizedKey = key.toLowerCase();
    if (value === undefined || HOP_BY_HOP_HEADERS.has(normalizedKey)) continue;
    if (Array.isArray(value)) result[normalizedKey] = value.map(String);
    else result[normalizedKey] = String(value);
  }
  return result;
}

async function handleApiRequest(
  event: ApiGatewayRestEvent,
  responseStream: Writable,
  context: LambdaContext,
): Promise<void> {
  context.callbackWaitsForEmptyEventLoop = false;
  await ensureRuntimeReady();
  if (!appPort || !flushMetrics) {
    throw new Error("The AWS API runtime is not ready.");
  }

  const body = getRequestBody(event);
  try {
    await new Promise<void>((resolve, reject) => {
      const upstream = httpRequest({
        hostname: "127.0.0.1",
        port: appPort,
        method: event.httpMethod,
        path: getRequestPath(event),
        headers: getRequestHeaders(event, body),
      }, (response) => {
        if (!lambdaRuntime) {
          reject(new Error("AWS response streaming is unavailable in this runtime."));
          return;
        }
        const output = lambdaRuntime.HttpResponseStream.from(responseStream, {
          statusCode: response.statusCode ?? 500,
          headers: getResponseHeaders(response.headers),
        });
        void pipeline(response, output).then(resolve, reject);
      });
      upstream.once("error", reject);
      upstream.end(body.length > 0 ? body : undefined);
    });
  } finally {
    await flushMetrics();
  }
}

const localHandler = async (
  event: ApiGatewayRestEvent,
  responseStream: Writable,
  context: LambdaContext,
): Promise<void> => handleApiRequest(event, responseStream, context);

export const handler = lambdaRuntime
  ? lambdaRuntime.streamifyResponse(localHandler)
  : localHandler;
