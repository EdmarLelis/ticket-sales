const DEFAULT_TEST_DATABASE_URL =
  'postgresql://ticket_sales:ticket_sales@localhost:5434/ticket_sales_test';

export const testEnvironment = {
  NODE_ENV: 'test',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL,
  ADMIN_API_KEY: 'test-admin-key-with-at-least-32-characters',
  CANCELLATION_CODE_SECRET: 'test-cancellation-secret-with-at-least-32-characters',
};
