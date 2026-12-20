# Evaluation Results (https://github.com/colinhacks/zod.git @ v3.24.1)

| Configuration | Hit@5 | Citation Validity | Answer Pass Rate | Avg Latency | Avg Tool Calls |
|---|---:|---:|---:|---:|---:|
| 1. Naive character chunking | 50.0% | 80.0% | 20.0% | 1.51s | 0.90 |
| 2. AST chunking | 55.0% | 100.0% | 15.0% | 1.68s | 0.80 |
| 3. AST chunking + hybrid retrieval + re-rank | 70.0% | 97.1% | 15.0% | 2.12s | 0.45 |
