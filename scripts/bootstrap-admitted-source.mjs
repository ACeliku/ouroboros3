import process from 'node:process';
import { ensureAdmittedSourceCheckout, verifyAdmittedSourceCheckout } from '../lib/admitted-source-bootstrap.mjs';

const args = process.argv.slice(2);
if (args.length !== 1 || !['--ensure', '--verify'].includes(args[0])) {
  throw new Error('usage: node scripts/bootstrap-admitted-source.mjs --ensure|--verify');
}

const result = args[0] === '--ensure'
  ? ensureAdmittedSourceCheckout(process.cwd(), { allowNetwork: true })
  : { action: 'verified_existing', ...verifyAdmittedSourceCheckout(process.cwd()) };
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
