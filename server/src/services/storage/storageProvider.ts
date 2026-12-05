import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env';

export interface StorageFile {
  originalName: string;
  storagePath: string;
  mimeType: string;
  size: number;
}

export interface StorageProvider {
  readonly isRemote: boolean;
  save(file: Express.Multer.File): Promise<StorageFile>;
  saveBuffer(buffer: Buffer, originalName: string, mimeType: string): Promise<StorageFile>;
  read(storagePath: string): Promise<Buffer>;
  delete(storagePath: string): Promise<void>;
  getSignedDownloadUrl?(
    storagePath: string,
    fileName: string,
    expiresInSec?: number
  ): Promise<string | null>;
}

function buildSanitizedKey(originalName: string): {
  baseName: string;
  ext: string;
  fileName: string;
} {
  const ext = path.extname(originalName).toLowerCase() || '';
  const baseName =
    path
      .basename(originalName, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 50) || 'file';
  const randomSuffix = crypto.randomBytes(8).toString('hex');
  return {
    baseName,
    ext,
    fileName: `${Date.now()}_${randomSuffix}_${baseName}${ext}`,
  };
}

export class LocalStorageProvider implements StorageProvider {
  public readonly isRemote = false;
  private uploadDir: string;

  constructor(uploadDir?: string) {
    this.uploadDir = path.resolve(process.cwd(), uploadDir || env.UPLOAD_DIR);
  }

  private async ensureDir(): Promise<void> {
    try {
      await fs.access(this.uploadDir);
    } catch {
      await fs.mkdir(this.uploadDir, { recursive: true });
    }
  }

  public async save(file: Express.Multer.File): Promise<StorageFile> {
    await this.ensureDir();
    const { fileName } = buildSanitizedKey(file.originalname);
    const destinationPath = path.join(this.uploadDir, fileName);

    if (file.path) {
      await fs.rename(file.path, destinationPath);
    } else if (file.buffer) {
      await fs.writeFile(destinationPath, file.buffer);
    } else {
      throw new Error('Multer file contains neither path nor buffer');
    }

    const relativeStoragePath = path.join(env.UPLOAD_DIR, fileName).replace(/\\/g, '/');

    return {
      originalName: file.originalname,
      storagePath: relativeStoragePath,
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  public async saveBuffer(
    buffer: Buffer,
    originalName: string,
    mimeType: string
  ): Promise<StorageFile> {
    await this.ensureDir();
    const cleanOrig = path.extname(originalName) ? originalName : `${originalName}.txt`;
    const { baseName, ext, fileName } = buildSanitizedKey(cleanOrig);
    const destinationPath = path.join(this.uploadDir, fileName);

    await fs.writeFile(destinationPath, buffer);
    const relativeStoragePath = path.join(env.UPLOAD_DIR, fileName).replace(/\\/g, '/');

    return {
      originalName: `${baseName}${ext}`,
      storagePath: relativeStoragePath,
      mimeType,
      size: buffer.length,
    };
  }

  public async delete(storagePath: string): Promise<void> {
    try {
      const fileName = path.basename(storagePath);
      const fullPath = path.join(this.uploadDir, fileName);
      await fs.unlink(fullPath);
    } catch (err: any) {
      if (err.code !== 'ENOENT') {
        console.warn(`Warning: Failed to delete storage file at ${storagePath}:`, err.message);
      }
    }
  }

  public getAbsolutePath(storagePath: string): string {
    const fileName = path.basename(storagePath);
    return path.join(this.uploadDir, fileName);
  }

  public async read(storagePath: string): Promise<Buffer> {
    const fullPath = this.getAbsolutePath(storagePath);
    return await fs.readFile(fullPath);
  }
}

export class S3StorageProvider implements StorageProvider {
  public readonly isRemote = true;
  private client: S3Client;
  private bucket: string;

  constructor(config: {
    bucket: string;
    region: string;
    endpoint?: string;
    accessKeyId: string;
    secretAccessKey: string;
  }) {
    this.bucket = config.bucket;
    this.client = new S3Client({
      region: config.region || 'auto',
      ...(config.endpoint ? { endpoint: config.endpoint } : {}),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  public async save(file: Express.Multer.File): Promise<StorageFile> {
    const { fileName } = buildSanitizedKey(file.originalname);
    const key = `materials/${fileName}`;
    const body =
      file.buffer || (file.path ? await fs.readFile(file.path) : undefined);

    if (!body) {
      throw new Error('Multer file contains neither path nor buffer');
    }

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: file.mimetype,
      })
    );

    return {
      originalName: file.originalname,
      storagePath: key,
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  public async saveBuffer(
    buffer: Buffer,
    originalName: string,
    mimeType: string
  ): Promise<StorageFile> {
    const cleanOrig = path.extname(originalName) ? originalName : `${originalName}.txt`;
    const { baseName, ext, fileName } = buildSanitizedKey(cleanOrig);
    const key = `materials/${fileName}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      })
    );

    return {
      originalName: `${baseName}${ext}`,
      storagePath: key,
      mimeType,
      size: buffer.length,
    };
  }

  public async read(storagePath: string): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: storagePath,
      })
    );
    if (!res.Body) {
      throw new Error(`Empty S3 body for key: ${storagePath}`);
    }
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  public async delete(storagePath: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: storagePath,
        })
      );
    } catch (err: any) {
      console.warn(`Warning: Failed to delete S3 object ${storagePath}:`, err?.message || err);
    }
  }

  public async getSignedDownloadUrl(
    storagePath: string,
    fileName: string,
    expiresInSec = 300
  ): Promise<string | null> {
    const safeFileName = fileName.replace(/"/g, '');
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: storagePath,
      ResponseContentDisposition: `attachment; filename="${safeFileName}"`,
    });
    return await getSignedUrl(this.client, command, { expiresIn: expiresInSec });
  }
}

export const storageProvider: StorageProvider =
  env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
    ? new S3StorageProvider({
        bucket: env.S3_BUCKET,
        region: env.S3_REGION,
        endpoint: env.S3_ENDPOINT,
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      })
    : new LocalStorageProvider();
