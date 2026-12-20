process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "fatal";
process.env.DATABASE_URL ??= "mongodb://localhost:27017/code_compass_test";
process.env.AI_PROVIDER = "ollama";
