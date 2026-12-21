import { askRepositoryQuestion } from "@agent/agent.runner.js";
import type { AskRequest, AskStreamEvent } from "@codecompass/shared";
import { config } from "@config/env.js";
import { logger } from "@config/logger.js";
import { HTTP_STATUS } from "@constants/http.constants.js";
import type { Request, Response } from "express";

function writeSseEvent(res: Response, event: AskStreamEvent): void {
	res.write(`data: ${JSON.stringify(event)}\n\n`);
}

export async function askQuestion(req: Request, res: Response): Promise<void> {
	const input = req.body as AskRequest;

	const abortController = new AbortController();
	const timeout = setTimeout(() => {
		abortController.abort(
			new Error(`Request timed out after ${config.agent.timeoutMs}ms`),
		);
	}, config.agent.timeoutMs);

	const onClose = () => {
		if (!res.writableEnded) {
			abortController.abort(new Error("Client disconnected"));
		}
	};
	res.on("close", onClose);

	try {
		if (input.stream) {
			res.status(HTTP_STATUS.OK);
			res.setHeader("Content-Type", "text/event-stream");
			res.setHeader("Cache-Control", "no-cache");
			res.setHeader("Connection", "keep-alive");
			res.setHeader("X-Accel-Buffering", "no");
			res.flushHeaders();
			res.write(": connected\n\n");

			try {
				await askRepositoryQuestion({
					repoId: input.repoId,
					question: input.question,
					signal: abortController.signal,
					onEvent: (event) => {
						if (!res.writableEnded) {
							writeSseEvent(res, event);
						}
					},
				});
			} catch (err) {
				logger.error({ err, repoId: input.repoId }, "SSE ask stream failed");
				if (!res.writableEnded) {
					writeSseEvent(res, {
						type: "error",
						message: "Failed to generate answer",
					});
				}
			} finally {
				if (!res.writableEnded) {
					res.end();
				}
			}
			return;
		}

		const response = await askRepositoryQuestion({
			repoId: input.repoId,
			question: input.question,
			signal: abortController.signal,
		});
		res.status(HTTP_STATUS.OK).json(response);
	} finally {
		clearTimeout(timeout);
		res.off("close", onClose);
	}
}
