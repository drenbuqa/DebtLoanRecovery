import { BadRequestException, Logger } from '@nestjs/common';
import { execFile } from 'child_process';

const logger = new Logger('ClamAV');

export async function scanBuffer(buffer: Buffer, filename: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const proc = execFile(
      'clamdscan',
      ['--stdin', '--no-summary', '--quiet'],
      { maxBuffer: 60 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (!error) return resolve();
        if (error.code === 1) {
          logger.warn(`Virus detected in uploaded file: ${filename}`);
          reject(new BadRequestException('Dokumenti i ngarkuar u zbulua si i infektuar dhe u bllokua.'));
        } else {
          // ClamAV daemon not available — log and allow (fail open)
          logger.error(`ClamAV scan error for ${filename}: ${stderr}`);
          resolve();
        }
      },
    );
    proc.stdin!.write(buffer);
    proc.stdin!.end();
  });
}
