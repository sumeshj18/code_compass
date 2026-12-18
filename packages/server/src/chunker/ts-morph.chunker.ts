import path from "node:path";
import type { Chunk, ChunkKind } from "@codecompass/shared";
import { config } from "@config/env.js";
import type { ReferenceDocument } from "@models/reference.model.js";
import type { SymbolDocument } from "@models/symbol.model.js";
import pLimit from "p-limit";
import {
	type ClassDeclaration,
	type EnumDeclaration,
	type FunctionDeclaration,
	type InterfaceDeclaration,
	type MethodDeclaration,
	type Node,
	Project,
	type SourceFile,
	SyntaxKind,
	type TypeAliasDeclaration,
	type VariableStatement,
} from "ts-morph";
import {
	buildSyntheticHeader,
	type Chunker,
	type ChunkFilesInput,
	type ChunkFilesResult,
	deriveModuleName,
} from "./chunker.interface.js";
import { estimateTokens } from "./token-counter.js";

const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx"]);
const MAX_REFERENCES_PER_SYMBOL = 50;

export function isCodeFile(file: string): boolean {
	return CODE_EXTENSIONS.has(path.extname(file).toLowerCase());
}

interface DeclarationRange {
	startLine: number;
	endLine: number;
	text: string;
	jsDoc?: string;
}

function extractJsDocAndRange(
	node: Node,
	sourceFile: SourceFile,
): DeclarationRange {
	const fullText = sourceFile.getFullText();
	const nodeEnd = node.getEnd();
	let rangeStart = node.getStart();
	let jsDoc: string | undefined;

	const jsDocNodes =
		"getJsDocs" in node && typeof node.getJsDocs === "function"
			? (node.getJsDocs() as Node[])
			: [];

	if (jsDocNodes.length > 0) {
		const firstDoc = jsDocNodes[0];
		if (firstDoc) {
			rangeStart = Math.min(rangeStart, firstDoc.getStart());
			jsDoc = jsDocNodes.map((doc) => doc.getText()).join("\n");
		}
	} else {
		const leadingRanges = node.getLeadingCommentRanges();
		const lastLeading = leadingRanges.at(-1);
		if (lastLeading?.getText().startsWith("/**")) {
			rangeStart = Math.min(rangeStart, lastLeading.getPos());
			jsDoc = lastLeading.getText();
		}
	}

	const startLine = sourceFile.getLineAndColumnAtPos(rangeStart).line;
	const endLine = sourceFile.getLineAndColumnAtPos(nodeEnd).line;
	const text = fullText.slice(rangeStart, nodeEnd).trim();

	return {
		startLine,
		endLine,
		text,
		...(jsDoc ? { jsDoc } : {}),
	};
}

interface SplitPart {
	startLine: number;
	endLine: number;
	content: string;
}

function splitStatements(
	statements: Node[],
	sourceFile: SourceFile,
	maxTokens: number,
): SplitPart[] {
	const parts: SplitPart[] = [];
	let currentNodes: Node[] = [];
	let currentTokens = 0;

	const flush = () => {
		const first = currentNodes[0];
		const last = currentNodes.at(-1);
		if (!first || !last) {
			return;
		}
		const startPos = first.getStart();
		const endPos = last.getEnd();
		parts.push({
			startLine: sourceFile.getLineAndColumnAtPos(startPos).line,
			endLine: sourceFile.getLineAndColumnAtPos(endPos).line,
			content: sourceFile.getFullText().slice(startPos, endPos).trim(),
		});
		currentNodes = [];
		currentTokens = 0;
	};

	for (const stmt of statements) {
		const stmtTokens = estimateTokens(stmt.getText());
		if (currentNodes.length > 0 && currentTokens + stmtTokens > maxTokens) {
			flush();
		}
		currentNodes.push(stmt);
		currentTokens += stmtTokens;
	}

	flush();
	return parts;
}

function collectReferencesForNode(
	repoId: string,
	symbolName: string,
	targetFile: string,
	declNode: Node,
	localPath: string,
): ReferenceDocument[] {
	if (!("findReferencesAsNodes" in declNode)) {
		return [];
	}

	try {
		const refNodes = (
			declNode as Node & { findReferencesAsNodes(): Node[] }
		).findReferencesAsNodes();
		const declStart = declNode.getStart();
		const declFile = declNode.getSourceFile().getFilePath();
		const refs: ReferenceDocument[] = [];

		for (const refNode of refNodes) {
			if (refs.length >= MAX_REFERENCES_PER_SYMBOL) {
				break;
			}
			const refSource = refNode.getSourceFile();
			const refAbsPath = refSource.getFilePath();
			if (refAbsPath === declFile && refNode.getStart() === declStart) {
				continue;
			}

			const { line, column } = refSource.getLineAndColumnAtPos(
				refNode.getStart(),
			);
			const lineText =
				refSource.getFullText().split(/\r?\n/)[line - 1]?.trim() ?? "";

			refs.push({
				repoId,
				symbol: symbolName,
				file: path.relative(localPath, refAbsPath).replaceAll("\\", "/"),
				line,
				column,
				targetFile,
				snippet: lineText.slice(0, 200),
			});
		}

		return refs;
	} catch {
		return [];
	}
}

export class TsMorphChunker implements Chunker {
	constructor(
		private readonly maxChunkTokens: number = config.indexer.maxChunkTokens,
		private readonly concurrency: number = config.indexer.concurrency,
	) {}

	async chunkFiles(input: ChunkFilesInput): Promise<ChunkFilesResult> {
		const codeFiles = input.files.filter(isCodeFile);
		if (codeFiles.length === 0) {
			return { chunks: [], symbols: [], references: [] };
		}

		const project = new Project({
			skipAddingFilesFromTsConfig: true,
			compilerOptions: {
				allowJs: true,
				checkJs: false,
			},
		});

		const sourceFiles: Array<{ relFile: string; sourceFile: SourceFile }> = [];
		for (const relFile of codeFiles) {
			const absPath = path.join(input.localPath, relFile);
			const sourceFile = project.addSourceFileAtPathIfExists(absPath);
			if (sourceFile) {
				sourceFiles.push({
					relFile: relFile.replaceAll("\\", "/"),
					sourceFile,
				});
			}
		}

		const chunks: Chunk[] = [];
		const symbols: SymbolDocument[] = [];
		const references: ReferenceDocument[] = [];
		const limit = pLimit(this.concurrency);
		let processed = 0;

		const emitDeclaration = (params: {
			relFile: string;
			module: string;
			imports: string[];
			symbol: string;
			kind: ChunkKind;
			parent?: string;
			signature: string;
			node: Node;
			sourceFile: SourceFile;
			splittableStatements?: Node[];
			collectRefs?: boolean;
		}) => {
			const range = extractJsDocAndRange(params.node, params.sourceFile);
			if (!range.text) {
				return;
			}

			const header = buildSyntheticHeader(
				params.relFile,
				params.kind,
				params.symbol,
				params.parent,
			);

			symbols.push({
				repoId: input.repoId,
				name: params.symbol,
				kind: params.kind,
				file: params.relFile,
				module: params.module,
				startLine: range.startLine,
				endLine: range.endLine,
				signature: params.signature.slice(0, 300),
				...(params.parent ? { parent: params.parent } : {}),
				...(range.jsDoc ? { jsDoc: range.jsDoc } : {}),
			});

			if (params.collectRefs) {
				references.push(
					...collectReferencesForNode(
						input.repoId,
						params.symbol,
						params.relFile,
						params.node,
						input.localPath,
					),
				);
			}

			const baseMetadata = {
				repoId: input.repoId,
				file: params.relFile,
				module: params.module,
				symbol: params.symbol,
				kind: params.kind,
				commitSha: input.commitSha,
				imports: params.imports,
				...(params.parent ? { parent: params.parent } : {}),
			};

			if (
				estimateTokens(range.text) > this.maxChunkTokens &&
				params.splittableStatements &&
				params.splittableStatements.length > 1
			) {
				const parts = splitStatements(
					params.splittableStatements,
					params.sourceFile,
					this.maxChunkTokens,
				);
				for (const part of parts) {
					chunks.push({
						...baseMetadata,
						startLine: part.startLine,
						endLine: part.endLine,
						content: part.content,
						embeddingContent: `${header}\n${part.content}`,
					});
				}
				return;
			}

			chunks.push({
				...baseMetadata,
				startLine: range.startLine,
				endLine: range.endLine,
				content: range.text,
				embeddingContent: `${header}\n${range.text}`,
			});
		};

		await Promise.all(
			sourceFiles.map(({ relFile, sourceFile }) =>
				limit(async () => {
					const moduleName = deriveModuleName(relFile);
					const imports = sourceFile
						.getImportDeclarations()
						.map((decl) => decl.getModuleSpecifierValue());

					for (const fn of sourceFile.getFunctions()) {
						emitFunction(fn, relFile, moduleName, imports, sourceFile);
					}

					for (const cls of sourceFile.getClasses()) {
						emitClass(cls, relFile, moduleName, imports, sourceFile);
					}

					for (const iface of sourceFile.getInterfaces()) {
						emitInterface(iface, relFile, moduleName, imports, sourceFile);
					}

					for (const typeAlias of sourceFile.getTypeAliases()) {
						emitTypeAlias(typeAlias, relFile, moduleName, imports, sourceFile);
					}

					for (const enumDecl of sourceFile.getEnums()) {
						emitEnum(enumDecl, relFile, moduleName, imports, sourceFile);
					}

					for (const varStmt of sourceFile.getVariableStatements()) {
						emitExportedConst(
							varStmt,
							relFile,
							moduleName,
							imports,
							sourceFile,
						);
					}

					processed += 1;
					if (input.onProgress) {
						await input.onProgress(processed);
					}
				}),
			),
		);

		function emitFunction(
			fn: FunctionDeclaration,
			relFile: string,
			module: string,
			imports: string[],
			sourceFile: SourceFile,
		) {
			const name = fn.getName() ?? "default";
			const body = fn.getBody();
			const statements = body?.isKind(SyntaxKind.Block)
				? body.getStatements()
				: [];
			const firstLine = fn.getText().split(/\r?\n/)[0] ?? "";

			emitDeclaration({
				relFile,
				module,
				imports,
				symbol: name,
				kind: "function",
				signature: firstLine,
				node: fn,
				sourceFile,
				splittableStatements: statements,
				collectRefs: true,
			});
		}

		function emitClass(
			cls: ClassDeclaration,
			relFile: string,
			module: string,
			imports: string[],
			sourceFile: SourceFile,
		) {
			const className = cls.getName() ?? "AnonymousClass";
			const firstLine = cls.getText().split(/\r?\n/)[0] ?? "";

			emitDeclaration({
				relFile,
				module,
				imports,
				symbol: className,
				kind: "class",
				signature: firstLine,
				node: cls,
				sourceFile,
				splittableStatements: cls.getMembers(),
				collectRefs: true,
			});

			for (const method of cls.getMethods()) {
				emitMethod(method, className, relFile, module, imports, sourceFile);
			}
		}

		function emitMethod(
			method: MethodDeclaration,
			parent: string,
			relFile: string,
			module: string,
			imports: string[],
			sourceFile: SourceFile,
		) {
			const methodName = method.getName();
			const body = method.getBody();
			const statements = body?.isKind(SyntaxKind.Block)
				? body.getStatements()
				: [];
			const firstLine = method.getText().split(/\r?\n/)[0] ?? "";

			emitDeclaration({
				relFile,
				module,
				imports,
				symbol: methodName,
				kind: "method",
				parent,
				signature: firstLine,
				node: method,
				sourceFile,
				splittableStatements: statements,
				collectRefs: true,
			});
		}

		function emitInterface(
			iface: InterfaceDeclaration,
			relFile: string,
			module: string,
			imports: string[],
			sourceFile: SourceFile,
		) {
			const firstLine = iface.getText().split(/\r?\n/)[0] ?? "";
			emitDeclaration({
				relFile,
				module,
				imports,
				symbol: iface.getName(),
				kind: "interface",
				signature: firstLine,
				node: iface,
				sourceFile,
				splittableStatements: iface.getMembers(),
				collectRefs: false,
			});
		}

		function emitTypeAlias(
			typeAlias: TypeAliasDeclaration,
			relFile: string,
			module: string,
			imports: string[],
			sourceFile: SourceFile,
		) {
			const firstLine = typeAlias.getText().split(/\r?\n/)[0] ?? "";
			emitDeclaration({
				relFile,
				module,
				imports,
				symbol: typeAlias.getName(),
				kind: "type",
				signature: firstLine,
				node: typeAlias,
				sourceFile,
				collectRefs: false,
			});
		}

		function emitEnum(
			enumDecl: EnumDeclaration,
			relFile: string,
			module: string,
			imports: string[],
			sourceFile: SourceFile,
		) {
			const firstLine = enumDecl.getText().split(/\r?\n/)[0] ?? "";
			emitDeclaration({
				relFile,
				module,
				imports,
				symbol: enumDecl.getName(),
				kind: "enum",
				signature: firstLine,
				node: enumDecl,
				sourceFile,
				splittableStatements: enumDecl.getMembers(),
				collectRefs: false,
			});
		}

		function emitExportedConst(
			varStmt: VariableStatement,
			relFile: string,
			module: string,
			imports: string[],
			sourceFile: SourceFile,
		) {
			if (!varStmt.isExported()) {
				return;
			}
			const declarations = varStmt.getDeclarations();
			const symbolName =
				declarations.map((d) => d.getName()).join(", ") || "const";
			const firstLine = varStmt.getText().split(/\r?\n/)[0] ?? "";
			const firstDecl = declarations[0];

			emitDeclaration({
				relFile,
				module,
				imports,
				symbol: symbolName,
				kind: "const",
				signature: firstLine,
				node: varStmt,
				sourceFile,
				collectRefs: Boolean(firstDecl),
			});
		}

		return { chunks, symbols, references };
	}
}
