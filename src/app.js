import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { MongoNetworkError, MongoServerSelectionError } from 'mongodb';
import { createAccounts } from './accounts/index.js';
import { HttpError } from './http.js';
import { createDemoRouter } from './scheduler/demo.js';
import { createSchedulerRouter } from './scheduler/index.js';
import { createTasks } from './tasks/index.js';

export function createApp(db) {
  const app = express();
  const accounts = createAccounts(db);
  const tasks = createTasks(db, accounts);

  app.disable('x-powered-by');
  app.use((request, response, next) => {
    const requestId = randomUUID();
    const started = performance.now();
    response.set('X-Request-Id', requestId);
    response.on('finish', () => {
      if (process.env.NODE_ENV === 'test') return;
      console.log(
        JSON.stringify({
          time: new Date().toISOString(),
          event: 'http_request',
          requestId,
          method: request.method,
          status: response.statusCode,
          durationMs: Math.round(performance.now() - started),
        }),
      );
    });
    next();
  });
  app.use(express.json({ limit: '16kb' }));

  app.get('/health', async (_request, response) => {
    try {
      await db.command({ ping: 1 });
      response.json({ status: 'ok', database: 'up' });
    } catch {
      response.status(503).json({ status: 'unavailable', database: 'down' });
    }
  });

  app.use('/api/auth', accounts.authRouter);
  app.use('/api/users', accounts.usersRouter);
  app.use('/api/tasks', tasks.router);
  app.use('/api/team', tasks.teamRouter);
  app.use('/api/workspaces', tasks.workspacesRouter);
  app.use('/api/work-time', tasks.workTimeRouter);
  app.use('/api/plan', createSchedulerRouter(accounts, tasks));
  app.use('/api/demo', createDemoRouter());
  app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));

  app.use((_request, _response) => {
    throw new HttpError(404, 'NOT_FOUND', 'Endpoint not found.');
  });

  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);

    if (error instanceof HttpError) {
      const { code, message, details } = error;
      return response.status(error.status).json({ error: { code, message, details } });
    }

    if (error.status >= 400 && error.status < 500) {
      const message = error.status === 413 ? 'Request body is too large.' : 'Invalid request.';
      return response.status(error.status).json({ error: { code: 'INVALID_REQUEST', message } });
    }

    if (error instanceof MongoNetworkError || error instanceof MongoServerSelectionError) {
      return response.status(503).json({
        error: { code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable.' },
      });
    }

    console.error(
      JSON.stringify({
        event: 'request_failed',
        method: request.method,
        error: error.name,
      }),
    );
    return response.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
    });
  });

  return app;
}
