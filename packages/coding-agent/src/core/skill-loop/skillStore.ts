import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { LearnedSkill, LearnedSkillDraft } from "./types.js";

interface PersistedSkillStore {
	readonly version: 1;
	readonly skills: readonly LearnedSkill[];
}

export interface SkillLoopStore {
	list(): Promise<readonly LearnedSkill[]>;
	get(id: string): Promise<LearnedSkill | undefined>;
	findByName(name: string): Promise<LearnedSkill | undefined>;
	save(draft: LearnedSkillDraft): Promise<LearnedSkill>;
	update(skill: LearnedSkill): Promise<LearnedSkill>;
}

export interface FileSkillLoopStoreOptions {
	readonly filePath: string;
	readonly now?: () => string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isStringArray(value: unknown): value is readonly string[] {
	return (
		Array.isArray(value) && value.every((item) => typeof item === "string")
	);
}

function isLearnedSkillStatus(value: unknown): value is LearnedSkill["status"] {
	return value === "active" || value === "rejected" || value === "superseded";
}

function isLearnedSkill(value: unknown): value is LearnedSkill {
	if (!isRecord(value)) return false;
	return (
		typeof value.id === "string" &&
		typeof value.name === "string" &&
		typeof value.description === "string" &&
		typeof value.sourceTaskId === "string" &&
		typeof value.body === "string" &&
		typeof value.createdAt === "string" &&
		isStringArray(value.tags) &&
		typeof value.version === "number" &&
		typeof value.updatedAt === "string" &&
		isLearnedSkillStatus(value.status)
	);
}

function parsePersistedStore(raw: string): PersistedSkillStore {
	const parsed: unknown = JSON.parse(raw);
	if (
		!isRecord(parsed) ||
		parsed.version !== 1 ||
		!Array.isArray(parsed.skills)
	) {
		throw new Error("Invalid learned skill store format.");
	}
	const skills = parsed.skills.filter(isLearnedSkill);
	return { version: 1, skills };
}

function serializeStore(skills: readonly LearnedSkill[]): string {
	return `${JSON.stringify({ version: 1, skills } satisfies PersistedSkillStore, null, 2)}\n`;
}

export class FileSkillLoopStore implements SkillLoopStore {
	readonly #filePath: string;
	readonly #now: () => string;

	constructor(options: FileSkillLoopStoreOptions) {
		this.#filePath = options.filePath;
		this.#now = options.now ?? (() => new Date().toISOString());
	}

	async #readStore(): Promise<PersistedSkillStore> {
		try {
			const raw = await readFile(this.#filePath, "utf-8");
			return parsePersistedStore(raw);
		} catch (error) {
			if (isRecord(error) && error.code === "ENOENT") {
				return { version: 1, skills: [] };
			}
			throw error;
		}
	}

	async #writeStore(skills: readonly LearnedSkill[]): Promise<void> {
		await mkdir(dirname(this.#filePath), { recursive: true });
		const tempPath = `${this.#filePath}.${process.pid}.${Date.now()}.tmp`;
		await writeFile(tempPath, serializeStore(skills), "utf-8");
		await rename(tempPath, this.#filePath);
	}

	async list(): Promise<readonly LearnedSkill[]> {
		const store = await this.#readStore();
		return store.skills;
	}

	async get(id: string): Promise<LearnedSkill | undefined> {
		return (await this.list()).find((skill) => skill.id === id);
	}

	async findByName(name: string): Promise<LearnedSkill | undefined> {
		return (await this.list()).find((skill) => skill.name === name);
	}

	async save(draft: LearnedSkillDraft): Promise<LearnedSkill> {
		const store = await this.#readStore();
		const timestamp = this.#now();
		const skill: LearnedSkill = {
			...draft,
			id: randomUUID(),
			version: 1,
			updatedAt: timestamp,
			status: "active",
		};
		await this.#writeStore([...store.skills, skill]);
		return skill;
	}

	async update(skill: LearnedSkill): Promise<LearnedSkill> {
		const store = await this.#readStore();
		const index = store.skills.findIndex(
			(storedSkill) => storedSkill.id === skill.id,
		);
		if (index < 0) {
			throw new Error(`Cannot update missing learned skill: ${skill.id}`);
		}
		const updated: LearnedSkill = {
			...skill,
			version: skill.version + 1,
			updatedAt: this.#now(),
		};
		const skills = [
			...store.skills.slice(0, index),
			updated,
			...store.skills.slice(index + 1),
		];
		await this.#writeStore(skills);
		return updated;
	}
}
