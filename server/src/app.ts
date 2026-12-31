import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { env, isResendConfigured } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import authRoutes from './modules/auth/auth.routes';
import publicRoutes from './modules/public/public.routes';
import settingsRoutes from './modules/settings/settings.routes';
import academicsRoutes from './modules/academics/academics.routes';
import admissionsRoutes from './modules/admissions/admissions.routes';
import usersRoutes from './modules/users/users.routes';
import feesRoutes from './modules/fees/fees.routes';
import paymentsRoutes from './modules/payments/payments.routes';
import examsRoutes from './modules/exams/exams.routes';
import admitCardsRoutes from './modules/admitCards/admitCards.routes';
import noticesRoutes from './modules/notices/notices.routes';
import reportsRoutes from './modules/reports/reports.routes';
import attendanceRoutes from './modules/attendance/attendance.routes';
import routineRoutes from './modules/routine/routine.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );

  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow same-origin / server-to-server requests
        if (!origin) return callback(null, true);
        if (!env.isProd) return callback(null, true);
        if (env.allowedOrigins.length === 0 || env.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  // Ensure upload folder exists and serve safely without directory listing
  try {
    if (!fs.existsSync(env.uploadRoot)) {
      fs.mkdirSync(env.uploadRoot, { recursive: true });
    }
    app.use(
      '/uploads',
      express.static(env.uploadRoot, {
        index: false,
        dotfiles: 'ignore',
        maxAge: '7d',
      })
    );
  } catch {
    // Skip static uploads mount if filesystem is read-only (e.g. serverless)
  }

  // Health check endpoint (never leaks secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      status: 'ok',
      environment: env.NODE_ENV,
      emailConfigured: isResendConfigured(),
      timestamp: new Date().toISOString(),
    });
  });

  // API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/academics', academicsRoutes);
  app.use('/api/admissions', admissionsRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/fees', feesRoutes);
  app.use('/api/payments', paymentsRoutes);
  app.use('/api/exams', examsRoutes);
  app.use('/api/admit-cards', admitCardsRoutes);
  app.use('/api/notices', noticesRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/routine', routineRoutes);

  // API 404 handler
  app.use('/api', notFoundHandler);

  // Serve built React frontend in production (single-domain cPanel deployment)
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath, { maxAge: '7d', index: false }));
    app.get(/^(?!\/api|\/uploads).*/, (_req, res) => {
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
