import type { FastifyError, FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { ZodError } from 'zod';
import { HttpError } from '../lib/http-error';

/**
 * รูปแบบ error เดียวทั้งระบบ: `{ error, message, issues? }` — ไม่ส่ง stack trace ออกไป
 */
export interface ErrorBody {
  error: string;
  message: string;
  issues?: { path: string; message: string }[];
}

const STATUS_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'TOO_MANY_REQUESTS',
};

export const errorHandlerPlugin = fp(async (app: FastifyInstance) => {
  app.setErrorHandler<FastifyError | Error>((err, request, reply) => {
    if (err instanceof ZodError) {
      const body: ErrorBody = {
        error: 'VALIDATION_ERROR',
        message: 'Invalid request',
        issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      };
      return reply.status(400).send(body);
    }

    if (err instanceof HttpError) {
      return reply.status(err.statusCode).send({ error: err.code, message: err.message } satisfies ErrorBody);
    }

    // error จาก Fastify เอง (JSON พัง, body ใหญ่เกิน, content-type ไม่รองรับ ฯลฯ)
    const status = 'statusCode' in err && typeof err.statusCode === 'number' ? err.statusCode : 500;
    if (status < 500) {
      return reply
        .status(status)
        .send({ error: STATUS_CODES[status] ?? 'BAD_REQUEST', message: err.message } satisfies ErrorBody);
    }

    request.log.error({ err }, 'unhandled error');
    return reply.status(500).send({ error: 'INTERNAL_SERVER_ERROR', message: 'Internal Server Error' } satisfies ErrorBody);
  });

  app.setNotFoundHandler((request, reply) =>
    reply
      .status(404)
      .send({ error: 'NOT_FOUND', message: `Route ${request.method} ${request.url.split('?')[0]} not found` } satisfies ErrorBody),
  );
});
