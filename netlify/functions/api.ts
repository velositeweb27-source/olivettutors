import serverless from 'serverless-http';
import { createApiApp } from '../../server/createApp.ts';

const app = createApiApp();

export const handler = serverless(app);
