const target = process.env.DATABASE_URL;
if (!target || !/^\/nkd_test_[a-f0-9]{16}_suite$/.test(new URL(target).pathname)) {
  throw new Error("Use npm run test:db to run this suite in a disposable database.");
}
