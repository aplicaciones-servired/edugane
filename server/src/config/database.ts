import { Sequelize } from 'sequelize';
import { createSeedData } from '../data/seedData.js';
import { JsonFileRepository } from '../repositories/jsonFileRepository.js';
import type { LmsRepository } from '../repositories/lmsRepository.js';
import { initSequelizeModels } from '../repositories/sequelizeModels.js';
import { SequelizeRepository } from '../repositories/sequelizeRepository.js';

export type StorageKind = 'mysql' | 'local-json';

export interface StorageContext {
  repo: LmsRepository;
  storageMode: StorageKind;
  storageLabel: string;
}

export async function initializeStorage(): Promise<StorageContext> {
  const mode = (process.env.STORAGE_MODE || 'auto').toLowerCase();

  if (mode === 'json') {
    const repo = new JsonFileRepository();
    return {
      repo,
      storageMode: 'local-json',
      storageLabel: 'Respaldo local JSON (STORAGE_MODE=json)'
    };
  }

  const dbHost = process.env.DB_HOST || '127.0.0.1';
  const dbPort = Number(process.env.DB_PORT || '3306');
  const dbName = process.env.DB_NAME || 'edugane';
  const dbUser = process.env.DB_USER || 'root';
  const dbPass = process.env.DB_PASS || '';

  const sequelize = new Sequelize(dbName, dbUser, dbPass, {
    host: dbHost,
    port: dbPort,
    dialect: 'mysql',
    logging: false,
    pool: {
      max: 10,
      min: 0,
      idle: 10000,
      acquire: 30000,
      evict: 1000
    },
    dialectOptions: {
      connectTimeout: 5000,
      enableKeepAlive: true
    }
  });

  try {
    await sequelize.authenticate();
    initSequelizeModels(sequelize);
    await sequelize.sync();
    const repo = new SequelizeRepository();
    await repo.seedIfEmpty(createSeedData());
    console.log(`[EduGane DB] Conectado a MySQL (${dbHost}:${dbPort}/${dbName}).`);
    return {
      repo,
      storageMode: 'mysql',
      storageLabel: `MySQL conectado (${dbHost}:${dbPort}/${dbName})`
    };
  } catch (error) {
    await sequelize.close().catch(() => undefined);
    if (mode === 'mysql') {
      throw new Error(
        `No se pudo conectar a MySQL en ${dbHost}:${dbPort}/${dbName}: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
    console.warn(
      `[EduGane DB] MySQL no disponible (${dbHost}:${dbPort}/${dbName}). Activando respaldo automático local en JSON.`
    );
    const repo = new JsonFileRepository();
    return {
      repo,
      storageMode: 'local-json',
      storageLabel: 'Modo respaldo local automático (JSON)'
    };
  }
}
