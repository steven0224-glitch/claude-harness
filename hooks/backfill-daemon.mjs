/**
 * memory-bank 요약 백필 데몬 래퍼 (2026-08-15)
 *
 * 왜 래퍼가 필요한가:
 *   1. 러너는 `MEMORY_BANK_ENABLE_LLM=1` 을 스스로 켜지 않는다. 그 값은 Claude Code
 *      settings.json 의 env 블록에서만 오므로, 세션 밖 detached 프로세스는 못 받는다.
 *      안 켜면 summarizer.js:48 이 빈 문자열을 돌려주고 러너는 조용히 0건 작성한다.
 *   2. wscript Shell.Run 은 출력 리디렉트가 없다 — stdout 을 여기서 로그로 tee 한다.
 *
 * 모델: summarizer.js 기본값이 이미 haiku. 명시적으로 못 박아 둔다(가벼운 작업 = 가벼운 모델).
 * 실행: wscript //B //Nologo backfill-invisible.vbs
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { pathToFileURL } from 'url';

process.env.MEMORY_BANK_ENABLE_LLM = '1';
process.env.MEMORY_BANK_API_MODEL = process.env.MEMORY_BANK_API_MODEL || 'haiku';

const HOME = os.homedir();
const RUNNER = path.join(HOME, '.claude', 'hooks', 'memory-bank-summary-backfill.mjs');
const LOGDIR = path.join(HOME, '.claude', 'logs');
const LOG = path.join(LOGDIR, 'summary-backfill.log');

fs.mkdirSync(LOGDIR, { recursive: true });

// 이중 기동 방지 — 툴 타임아웃이 부모만 죽이고 자식은 남는 사례가 있다
// (lessons/2026-08-02-tool-timeout-kill-spares-pwsh-child-double-run).
const LOCK = path.join(LOGDIR, 'summary-backfill.pid');
if (fs.existsSync(LOCK)) {
  const old = parseInt(fs.readFileSync(LOCK, 'utf8').trim(), 10);
  let alive = false;
  try { process.kill(old, 0); alive = true; } catch { alive = false; }
  if (alive) {
    fs.appendFileSync(LOG, `\n[${new Date().toISOString()}] 이미 실행 중 (pid ${old}) — 기동 취소\n`);
    process.exit(0);
  }
}
fs.writeFileSync(LOCK, String(process.pid));
const clearLock = () => { try { fs.unlinkSync(LOCK); } catch {} };
process.on('exit', clearLock);

const log = fs.createWriteStream(LOG, { flags: 'a' });
const realOut = process.stdout.write.bind(process.stdout);
const tee = (chunk, ...rest) => {
  try { log.write(chunk); } catch {}
  return realOut(chunk, ...rest);
};
process.stdout.write = tee;
process.stderr.write = tee;

// 러너는 process.argv 를 직접 읽는다 — import 전에 심어야 한다.
process.argv.push('--concurrency', String(process.env.BACKFILL_CONCURRENCY || 6));

console.log(`\n===== ${new Date().toISOString()} 기동 (pid ${process.pid}, model=${process.env.MEMORY_BANK_API_MODEL}) =====`);

await import(pathToFileURL(RUNNER).href);
