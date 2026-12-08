const fs = require('fs'), vm = require('vm'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m, i = 0, bad = 0;
while ((m = re.exec(html))) {
  const attrs = m[1] || '';
  if (/\bsrc\s*=/.test(attrs)) continue;
  if (/type\s*=\s*["'](?!text\/javascript|module|application\/javascript)/i.test(attrs)) continue;
  i++;
  const code = m[2];
  const upto = html.slice(0, m.index).split('\n').length;
  try { new vm.Script(code, { filename: `inline#${i}@line${upto}` }); }
  catch (e) { bad++; console.log(`SYNTAX ERROR in inline script #${i} ~line ${upto}: ${e.message}`); }
}
console.log(`Checked ${i} inline scripts · ${bad} with syntax errors`);
process.exit(bad ? 1 : 0);
